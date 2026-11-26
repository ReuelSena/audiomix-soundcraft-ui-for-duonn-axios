// Integração do AxiosDriver contra ferramentas/mock-axios.js.
// O mock NÃO ecoa WRITE (e avisa ao recebê-lo), então um proxy de teste fica entre
// driver e mock: repassa tudo e responde cada WRITE com o mesmo frame (eco, como a mesa real).
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket, { WebSocketServer } from 'ws';
import type { ConnectionState, MeterFrame, MixerState } from '@axm/shared';
import { AxiosDriver } from '../src/drivers/axios/driver.ts';
import { params } from '../src/drivers/axios/params.ts';
import { CMD, decode } from '../src/drivers/axios/proto.ts';

const MOCK = fileURLToPath(new URL('../../ferramentas/mock-axios.js', import.meta.url));

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const p = (s.address() as { port: number }).port;
      s.close(() => resolve(p));
    });
  });
}

async function waitFor(fn: () => boolean, timeout = 3000, step = 20): Promise<void> {
  const end = Date.now() + timeout;
  while (!fn()) {
    if (Date.now() > end) throw new Error('waitFor timeout');
    await new Promise((r) => setTimeout(r, step));
  }
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Rec {
  patches: MixerState[];
  statuses: { s: ConnectionState; err?: string }[];
  meters: MeterFrame[];
}
function recorder(): Rec & { events: Parameters<AxiosDriver['connect']>[0] } {
  const r: Rec = { patches: [], statuses: [], meters: [] };
  return {
    ...r,
    events: {
      onPatch: (c) => r.patches.push(c),
      onStatus: (s, err) => r.statuses.push({ s, err }),
      onMeters: (f) => r.meters.push(f),
    },
  };
}

let mock: ChildProcess;
let proxy: WebSocketServer;
let proxyPort = 0;
const handshakes: { host?: string; origin?: string }[] = [];
const writes: { id: number; value: number }[] = [];

function startProxy(mockPort: number): Promise<void> {
  return new Promise((resolve) => {
    proxy = new WebSocketServer({ port: proxyPort, host: '127.0.0.1', perMessageDeflate: false }, () => resolve());
    proxy.on('connection', (client, req) => {
      handshakes.push({ host: req.headers.host, origin: req.headers.origin });
      const up = new WebSocket(`ws://127.0.0.1:${mockPort}/`, {
        headers: { Host: `axios16e:${mockPort}`, Origin: 'http://axios16e' },
        perMessageDeflate: false,
      });
      const queue: Buffer[] = [];
      up.on('open', () => queue.splice(0).forEach((m) => up.send(m)));
      up.on('message', (m: Buffer) => client.readyState === WebSocket.OPEN && client.send(m));
      up.on('close', () => client.terminate());
      up.on('error', () => client.terminate());
      client.on('message', (m: Buffer) => {
        const d = decode(m, true);
        if (d.ok && d.cmd === CMD.WRITE) {
          for (const p of d.pairs ?? []) writes.push(p);
          client.send(m); // eco
          return;
        }
        if (up.readyState === WebSocket.OPEN) up.send(m);
        else queue.push(m);
      });
      client.on('close', () => up.terminate());
      client.on('error', () => up.terminate());
    });
  });
}

const d1Rec = recorder(); // conexão que o mock derruba (~6 s)
const d2Rec = recorder();
let d1: AxiosDriver;
let d2: AxiosDriver;
const logs: string[] = [];

beforeAll(async () => {
  const mockPort = await freePort();
  proxyPort = await freePort();
  mock = spawn(process.execPath, [MOCK, '--port', String(mockPort), '--intervalo', '600000'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('mock não subiu')), 5000);
    mock.stdout!.on('data', (b: Buffer) => {
      if (String(b).includes('mesa falsa em')) {
        clearTimeout(t);
        resolve();
      }
    });
  });
  await startProxy(mockPort);
  d1 = new AxiosDriver({ ip: '127.0.0.1', port: proxyPort, logger: (m) => logs.push(m) });
  await d1.connect(d1Rec.events);
  d2 = new AxiosDriver({ ip: '127.0.0.1', port: proxyPort, logger: (m) => logs.push(m) });
  await d2.connect(d2Rec.events);
}, 10000);

afterAll(async () => {
  await d1?.disconnect();
  await d2?.disconnect();
  await new Promise<void>((r) => (proxy ? proxy.close(() => r()) : r()));
  mock?.kill();
});

describe('AxiosDriver × mock-axios', () => {
  it('conecta com Host/Origin e lê o estado inicial', () => {
    expect(handshakes[0]).toEqual({ host: `axios16e:${proxyPort}`, origin: 'http://axios16e' });
    expect(d1Rec.statuses.map((s) => s.s)).toEqual(['connecting', 'connected']);
    expect(d1Rec.patches).toHaveLength(1);
    const full = d1Rec.patches[0]!;
    expect(full['ch.1.fader']).toBeCloseTo(-21.7);
    expect(full['ch.1.mute']).toBe(true); // seed 0x004a = 0 ⇒ mutado
    expect(full['ch.1.gain']).toBe(27);
    expect(full['ch.1.pan']).toBe(0);
    expect(full['ch.2.fader']).toBe(0); // 0x008a = 1200
    expect(Object.keys(full).length).toBe(params.length);
    expect(d2.snapshot()).toEqual(full);
  });

  it('set fader → WRITE → eco gera patch', async () => {
    const before = d2Rec.patches.length;
    await d2.set({ 'ch.1.fader': 0 });
    await waitFor(() => writes.some((w) => w.id === 0x004c && w.value === 1200));
    await waitFor(() => d2Rec.patches.slice(before).some((p) => p['ch.1.fader'] === 0));
    expect(d2.snapshot()['ch.1.fader']).toBe(0);
  });

  it('mudar pre do send mantém o nível (ID compartilhado)', async () => {
    await d2.set({ 'ch.1.send.aux1.level': -10 });
    await waitFor(() => d2.snapshot()['ch.1.send.aux1.level'] === -10);
    await d2.set({ 'ch.1.send.aux1.pre': true });
    await waitFor(() => writes.at(-1)?.value === (0x8000 | 1100));
    expect(writes.at(-1)).toEqual({ id: 0x004d, value: 0x8000 | 1100 });
    await waitFor(() => d2.snapshot()['ch.1.send.aux1.pre'] === true);
    expect(d2.snapshot()['ch.1.send.aux1.level']).toBe(-10);
  });

  it('caminhos no mesmo ID viram uma escrita; rajada é limitada', async () => {
    const n = writes.length;
    await d2.set({ 'ch.3.send.aux2.level': 0, 'ch.3.send.aux2.pre': true });
    await waitFor(() => writes.length > n);
    await sleep(100);
    expect(writes.slice(n)).toEqual([{ id: 0x4e + 2 * 62, value: 0x8000 | 1200 }]);

    const m = writes.length;
    const all: Promise<void>[] = [];
    for (let i = 0; i < 10; i++) all.push(d2.set({ 'ch.4.fader': -20 + i }));
    await Promise.all(all);
    await waitFor(() => writes.at(-1)?.value === 1200 - 110);
    await sleep(100);
    const burst = writes.slice(m);
    expect(burst.length).toBeLessThanOrEqual(3);
    expect(burst.at(-1)).toEqual({ id: 0x4c + 3 * 62, value: 1200 - 110 });
    await waitFor(() => d2.snapshot()['ch.4.fader'] === -11);
  });

  it('NOTIFY repetido gera um único patch', async () => {
    const before = d2Rec.patches.length;
    mock.stdin!.write(`${0x4c + 62} 1100\n`); // ch.2.fader = -10 dB, mock repete o NOTIFY 3×
    await waitFor(() => d2.snapshot()['ch.2.fader'] === -10);
    await sleep(500);
    const hits = d2Rec.patches.slice(before).filter((p) => 'ch.2.fader' in p);
    expect(hits).toEqual([{ 'ch.2.fader': -10 }]);
  });

  it('caminho desconhecido rejeita', async () => {
    await expect(d2.set({ 'ch.99.fader': 0 })).rejects.toThrow('unknown_param:ch.99.fader');
    await expect(d2.set({ 'ch.1.fader': Number.NaN })).rejects.toThrow('invalid:ch.1.fader');
  });

  it('meters só com fontes assinadas', async () => {
    await sleep(200);
    expect(d2Rec.meters).toHaveLength(0);
    d2.setMeterSources(['ch.*']);
    await waitFor(() => d2Rec.meters.length >= 3);
    const lv = d2Rec.meters.at(-1)!.levels;
    expect(lv['raw.0x0002.lo']).toBe(-75);
    expect(lv['raw.0x0002.hi']).toBeGreaterThanOrEqual(-75);
    expect(lv['raw.0x002f.hi']).toBeDefined();
    expect(lv['ch.1']).toBe(lv['raw.0x0002.hi']);
    expect(lv['ch.16']).toBe(lv['raw.0x0009.lo']);
    d2.setMeterSources([]);
    await sleep(150);
    const n = d2Rec.meters.length;
    await sleep(300);
    expect(d2Rec.meters.length).toBe(n);
  });

  it('reconecta após o mock derrubar a 1ª conexão e relê o estado', async () => {
    await waitFor(() => d1Rec.statuses.filter((s) => s.s === 'connected').length >= 2, 15000, 100);
    const seq = d1Rec.statuses.map((s) => s.s);
    expect(seq.slice(0, 5)).toEqual(['connecting', 'connected', 'error', 'connecting', 'connected']);
    const fulls = d1Rec.patches.filter((p) => Object.keys(p).length === params.length);
    expect(fulls).toHaveLength(2);
    expect(fulls[1]!['ch.1.mute']).toBe(true);
    // d2 não caiu
    expect(d2Rec.statuses.map((s) => s.s)).toEqual(['connecting', 'connected']);
    await d1.disconnect();
    await sleep(1800);
    expect(d1Rec.statuses.at(-1)!.s).toBe('disconnected');
    expect(handshakes.length).toBe(3); // sem reconexão após disconnect explícito
  }, 20000);
});
