import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createBridgeServer, type BridgeServer } from '../src/server.ts';
import { MockDriver } from '../src/drivers/mock/driver.ts';

let bridge: BridgeServer;
let driver: MockDriver;
let dir: string;
const sockets: TestClient[] = [];

class TestClient {
  msgs: any[] = [];
  ws: WebSocket;
  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    this.ws.on('message', (d) => this.msgs.push(JSON.parse(d.toString())));
    sockets.push(this);
  }
  open() { return new Promise<void>((r) => (this.ws.readyState === WebSocket.OPEN ? r() : this.ws.once('open', () => r()))); }
  send(m: unknown) { this.ws.send(JSON.stringify(m)); }
  async waitFor(pred: (m: any) => boolean, ms = 2000): Promise<any> {
    const t0 = Date.now();
    for (;;) {
      const m = this.msgs.find(pred);
      if (m) return m;
      if (Date.now() - t0 > ms) throw new Error('timeout; got ' + JSON.stringify(this.msgs.map((x) => x.type)));
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  of(type: string) { return this.msgs.filter((m) => m.type === type); }
}

async function client(): Promise<TestClient> {
  const c = new TestClient(bridge.port);
  await c.open();
  await c.waitFor((m) => m.type === 'hello');
  return c;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'axm-static-'));
  writeFileSync(join(dir, 'index.html'), '<html>SPA</html>');
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'a.js'), 'console.log(1)');
  driver = new MockDriver();
  bridge = await createBridgeServer({ driver, port: 0, host: '127.0.0.1', staticDir: dir });
});

afterEach(async () => {
  for (const c of sockets.splice(0)) c.ws.terminate();
  await bridge.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('websocket', () => {
  it('hello com 16 canais, estado e status', async () => {
    const c = await client();
    const hello = c.of('hello')[0];
    expect(hello.caps.channels).toBe(16);
    expect(hello.caps.model).toContain('Mock');
    expect(hello.state['ch.1.name']).toBe('KICK');
    expect(hello.state['ch.16.name']).toBe('CH16');
    expect(hello.state['ch.1.color']).toMatch(/^#[0-9a-f]{6}$/i);
    expect(hello.status).toMatchObject({ mixer: 'connected', driver: 'mock', writeEnabled: false });
  });

  it('set é recusado com read_only por padrão', async () => {
    const c = await client();
    c.send({ type: 'set', changes: { 'ch.1.fader': -10 } });
    const e = await c.waitFor((m) => m.type === 'error');
    expect(e.code).toBe('read_only');
  });

  it('set liberado gera patch para todos os clientes', async () => {
    const a = await client();
    const b = await client();
    a.send({ type: 'setWriteEnabled', enabled: true });
    await b.waitFor((m) => m.type === 'status' && m.status.writeEnabled === true);
    a.send({ type: 'set', changes: { 'ch.1.fader': -10 } });
    for (const c of [a, b]) {
      const p = await c.waitFor((m) => m.type === 'patch');
      expect(p).toMatchObject({ changes: { 'ch.1.fader': -10 }, source: 'mixer' });
    }
  });

  it('phantom exige confirmed', async () => {
    bridge.setWriteEnabled(true);
    const c = await client();
    c.send({ type: 'set', changes: { 'ch.1.phantom': true } });
    const e = await c.waitFor((m) => m.type === 'error');
    expect(e.code).toBe('invalid');
    c.send({ type: 'set', changes: { 'ch.1.phantom': true }, confirmed: true });
    const p = await c.waitFor((m) => m.type === 'patch');
    expect(p.changes['ch.1.phantom']).toBe(true);
  });

  it('caminho desconhecido e valor inválido', async () => {
    bridge.setWriteEnabled(true);
    const c = await client();
    c.send({ type: 'set', changes: { 'ch.99.fader': -3 } });
    expect((await c.waitFor((m) => m.type === 'error')).code).toBe('unknown_param');
    c.msgs.length = 0;
    c.send({ type: 'set', changes: { 'ch.1.fader': 'alto' } });
    expect((await c.waitFor((m) => m.type === 'error')).code).toBe('invalid');
    c.msgs.length = 0;
    c.send({ type: 'set', changes: { 'ch.1.fader': 50 } });
    expect((await c.waitFor((m) => m.type === 'error')).code).toBe('invalid');
  });

  it('panic funciona em somente-leitura', async () => {
    const c = await client();
    c.send({ type: 'panic' });
    const p = await c.waitFor((m) => m.type === 'patch');
    expect(p.changes['main.mute']).toBe(true);
  });

  it('null vira -Infinity no driver e -Infinity vai como null aos clientes', async () => {
    bridge.setWriteEnabled(true);
    const received: any[] = [];
    const orig = driver.set.bind(driver);
    driver.set = (ch) => { received.push(ch); return orig(ch); };
    const c = await client();
    c.send({ type: 'set', changes: { 'ch.1.fader': null } });
    const p = await c.waitFor((m) => m.type === 'patch');
    expect(received[0]['ch.1.fader']).toBe(-Infinity);
    expect(p.changes['ch.1.fader']).toBeNull();
  });

  it('cenas: somente-leitura recusa; chamar/salvar exigem confirmed; rename guarda nome na ponte', async () => {
    const c = await client();
    c.send({ type: 'scene', action: 'recall', index: 1, confirmed: true });
    expect((await c.waitFor((m) => m.type === 'error')).code).toBe('read_only');
    bridge.setWriteEnabled(true);
    c.send({ type: 'scene', action: 'recall', index: 1 });
    expect((await c.waitFor((m) => m.type === 'error' && m.code === 'invalid')).message).toContain('confirmação');
    c.send({ type: 'scene', action: 'recall', index: 99, confirmed: true });
    await c.waitFor((m) => m.type === 'error' && m.message === 'cena inválida');
    c.send({ type: 'scene', action: 'rename', index: 3, name: ' Show Bar ' });
    const p = await c.waitFor((m) => m.type === 'patch' && m.changes['scene.3.name'] !== undefined);
    expect(p.changes['scene.3.name']).toBe('Show Bar');
    c.send({ type: 'scene', action: 'recall', index: 3, confirmed: true });
    const q = await c.waitFor((m) => m.type === 'patch' && m.changes['scene.current'] === 3);
    expect(q.changes['scene.current']).toBe(3);
  });

  it('biblioteca: salva snapshot, altera, carrega e a ponte escreve só a diferença; 48V fica fora', async () => {
    const c = await client();
    expect(c.of('library')[0].library.shows[0].name).toBe('SHOW A');
    c.send({ type: 'lib', op: 'snap.save', index: 0 });
    expect((await c.waitFor((m) => m.type === 'error')).message).toContain('confirmação');
    c.send({ type: 'lib', op: 'snap.save', index: 0, confirmed: true });
    await c.waitFor((m) => m.type === 'library' && m.library.snapshot === 0);
    bridge.setWriteEnabled(true);
    const orig = driver.snapshot()['ch.1.fader'];
    await driver.set({ 'ch.1.fader': -33 });
    await sleep(150);
    const received: Record<string, unknown>[] = [];
    const o = driver.set.bind(driver);
    driver.set = (ch) => { received.push(ch); return o(ch); };
    c.send({ type: 'lib', op: 'snap.load', index: 0, confirmed: true });
    await c.waitFor((m) => m.type === 'library' && m.library.snapshot === 0 && received.length > 0);
    expect(received[0]).toEqual({ 'ch.1.fader': orig });
    expect(Object.keys(received[0]!).some((k) => k.endsWith('.phantom'))).toBe(false);
  });

  it('meters só após subscribeMeters e filtrados', async () => {
    const c = await client();
    await sleep(200);
    expect(c.of('meters')).toHaveLength(0);
    c.send({ type: 'subscribeMeters', sources: ['main.*', 'ch.2'] });
    const m = await c.waitFor((x) => x.type === 'meters');
    expect(Object.keys(m.frame.levels).sort()).toEqual(['ch.2', 'main.l', 'main.r']);
    c.msgs.length = 0;
    c.send({ type: 'subscribeMeters', sources: ['ch.*'] });
    const m2 = await c.waitFor((x) => x.type === 'meters' && 'ch.1' in x.frame.levels);
    expect(Object.keys(m2.frame.levels)).toHaveLength(16);
    expect('main.l' in m2.frame.levels).toBe(false);
    c.send({ type: 'subscribeMeters', sources: [] });
    await sleep(150);
    c.msgs.length = 0;
    await sleep(200);
    expect(c.of('meters')).toHaveLength(0);
  });

  it('status muda com a quantidade de clientes', async () => {
    const a = await client();
    const b = await client();
    await a.waitFor((m) => m.type === 'status' && m.status.clients === 2);
    b.ws.close();
    await a.waitFor((m) => m.type === 'status' && m.status.clients === 1);
  });

  it('rate limit', async () => {
    const c = await client();
    for (let i = 0; i < 260; i++) c.send({ type: 'subscribeMeters', sources: [] });
    const e = await c.waitFor((m) => m.type === 'error' && m.code === 'rate_limited');
    expect(e.code).toBe('rate_limited');
  });
});

describe('http', () => {
  it('serve index, assets, SPA fallback e 404', async () => {
    const base = `http://127.0.0.1:${bridge.port}`;
    const root = await fetch(base + '/');
    expect(root.status).toBe(200);
    expect(root.headers.get('content-type')).toContain('text/html');
    expect(await root.text()).toContain('SPA');
    const js = await fetch(base + '/assets/a.js');
    expect(js.headers.get('content-type')).toContain('javascript');
    expect(await (await fetch(base + '/mixer/ch/3')).text()).toContain('SPA');
    expect((await fetch(base + '/missing.png')).status).toBe(404);
    expect((await fetch(base + '/..%2f..%2fpackage.json')).status).not.toBe(200);
  });

  it('/api/status', async () => {
    const s = await (await fetch(`http://127.0.0.1:${bridge.port}/api/status`)).json();
    expect(s).toMatchObject({ mixer: 'connected', driver: 'mock', writeEnabled: false });
  });
});
