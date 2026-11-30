// Servidor da ponte: HTTP estático + /api/status + WebSocket JSON em /ws.
import { createServer, type Server, type ServerResponse } from 'node:http';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { SCENE_COUNT, SCENE_NAME_MAX, decodeChanges, encodeChanges, sceneDefaultName, sceneNamePath } from '@axm/shared';
import type { BridgeStatus, ClientMsg, ConnectionState, MixerState, ParamSpec, ParamValue, ServerMsg } from '@axm/shared';
import type { MixerDriver } from './drivers/types.ts';
import { Library } from './library.ts';

export interface BridgeOptions {
  driver: MixerDriver;
  port: number;
  host?: string;
  staticDir?: string;
  writeEnabled?: boolean;
  /** Arquivo JSON da biblioteca de shows/snapshots/cues. */
  libraryFile?: string;
  /** Arquivo JSON onde a ponte guarda nomes de cenas e a cena atual (a mesa não permite ler). */
  scenesFile?: string;
}

export interface BridgeServer {
  port: number;
  server: Server;
  status(): BridgeStatus;
  setWriteEnabled(enabled: boolean): void;
  close(): Promise<void>;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json',
};

const METER_MIN_INTERVAL_MS = 45;      // ate ~20 fps por cliente
const METER_MAX_BUFFERED = 256 * 1024; // descarta frames se o cliente estiver atrasado
const RATE_LIMIT_PER_SEC = 200;

interface Client {
  ws: WebSocket;
  sources: string[];
  lastMeter: number;
  winStart: number;
  winCount: number;
}

export function matchSource(sources: string[], key: string): boolean {
  for (const s of sources) {
    if (s === '*' || s === key) return true;
    if (s.endsWith('*') && key.startsWith(s.slice(0, -1))) return true;
  }
  return false;
}

function validate(spec: ParamSpec, v: ParamValue): string | null {
  if (spec.readOnly) return 'parâmetro somente leitura';
  switch (spec.kind) {
    case 'bool': return typeof v === 'boolean' ? null : 'esperado booleano';
    case 'text': return typeof v === 'string' ? null : 'esperado texto';
    case 'enum': return typeof v === 'string' && (spec.options ?? []).includes(v) ? null : 'opção inválida';
    default:
      if (typeof v !== 'number' || Number.isNaN(v)) return 'esperado número';
      if (v === -Infinity) return spec.allowNegInf ? null : 'não aceita -∞';
      if (!Number.isFinite(v)) return 'número inválido';
      if (spec.min !== undefined && v < spec.min) return `abaixo do mínimo (${spec.min})`;
      if (spec.max !== undefined && v > spec.max) return `acima do máximo (${spec.max})`;
      return null;
  }
}

interface SceneStore { current: number; names: Record<string, string> }

export async function createBridgeServer(opts: BridgeOptions): Promise<BridgeServer> {
  const { driver } = opts;
  // Cenas: a mesa só aceita comandos (chamar/salvar/renomear); nomes e "cena atual" ficam aqui, persistidos em arquivo.
  const scenes: SceneStore = { current: 0, names: {} };
  if (opts.scenesFile) {
    try { Object.assign(scenes, JSON.parse(await readFile(opts.scenesFile, 'utf8'))); } catch { /* primeira execução */ }
  }
  // Biblioteca Shows → Snapshots → Cues (software; escreve só as diferenças na mesa ao carregar).
  let library = new Library();
  if (opts.libraryFile) {
    try { library = Library.fromJSON(JSON.parse(await readFile(opts.libraryFile, 'utf8'))); } catch { /* primeira execução */ }
  }
  const persistLibrary = () => { if (opts.libraryFile) void writeFile(opts.libraryFile, JSON.stringify(library.toJSON())).catch(() => {}); };
  /** Estado restaurável: só parâmetros conhecidos, sem os que exigem confirmação (48V). */
  const capture = (): MixerState => {
    const st: MixerState = {};
    for (const [k, v] of Object.entries(driver.snapshot())) {
      const sp = specs.get(k);
      if (sp && !sp.confirm) st[k] = v;
    }
    return st;
  };
  const persistScenes = () => { if (opts.scenesFile) void writeFile(opts.scenesFile, JSON.stringify(scenes, null, 2)).catch(() => {}); };
  const sceneState = (): MixerState => {
    const st: MixerState = { 'scene.current': scenes.current };
    for (const [n, name] of Object.entries(scenes.names)) st[sceneNamePath(Number(n))] = name;
    return st;
  };
  const caps = driver.capabilities();
  const specs = new Map(caps.params.map((p) => [p.path, p]));
  const staticDir = resolve(opts.staticDir ?? fileURLToPath(new URL('../../app/dist', import.meta.url)));
  let writeEnabled = opts.writeEnabled ?? false;
  let mixer: ConnectionState = 'disconnected';
  let lastError: string | undefined;
  const clients = new Set<Client>();

  const status = (): BridgeStatus => ({
    mixer, driver: driver.name, writeEnabled, clients: clients.size, ...(lastError ? { lastError } : {}),
  });
  const send = (c: Client, msg: ServerMsg) => { if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify(msg)); };
  const broadcast = (msg: ServerMsg) => {
    const s = JSON.stringify(msg);
    for (const c of clients) if (c.ws.readyState === WebSocket.OPEN) c.ws.send(s);
  };
  const broadcastStatus = () => broadcast({ type: 'status', status: status() });

  const pushMeterSources = () => {
    const union = new Set<string>();
    for (const c of clients) for (const s of c.sources) union.add(s);
    driver.setMeterSources([...union]);
  };

  // ---------- HTTP ----------
  const http = createServer((req, res) => {
    void handleHttp(req.url ?? '/', req.method ?? 'GET', res);
  });

  async function handleHttp(rawUrl: string, method: string, res: ServerResponse) {
    try {
      const url = new URL(rawUrl, 'http://x');
      if (url.pathname === '/api/status') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
        res.end(JSON.stringify(status()));
        return;
      }
      if (method !== 'GET' && method !== 'HEAD') { res.writeHead(405).end(); return; }
      let rel: string;
      try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
      const target = normalize(join(staticDir, rel));
      let file: string | null = null;
      if (target === staticDir || target.startsWith(staticDir + sep)) {
        const st = await stat(target).catch(() => null);
        if (st?.isFile()) file = target;
        else if (st?.isDirectory()) {
          const idx = join(target, 'index.html');
          if ((await stat(idx).catch(() => null))?.isFile()) file = idx;
        }
      }
      if (!file && !extname(rel)) file = join(staticDir, 'index.html'); // fallback SPA
      const body = file ? await readFile(file).catch(() => null) : null;
      if (!file || !body) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found'); return; }
      res.writeHead(200, {
        'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
        'content-length': body.length,
      });
      res.end(method === 'HEAD' ? undefined : body);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  }

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ server: http, path: '/ws' });

  type ErrCode = Extract<ServerMsg, { type: 'error' }>['code'];
  const err = (c: Client, code: ErrCode, message: string, path?: string) =>
    send(c, { type: 'error', code, message, ...(path ? { path } : {}) });
  const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

  async function onSet(c: Client, changes: Record<string, ParamValue>, confirmed?: boolean) {
    if (!writeEnabled) return err(c, 'read_only', 'modo somente-leitura');
    if (mixer !== 'connected') return err(c, 'not_connected', 'mesa desconectada');
    if (!changes || typeof changes !== 'object') return err(c, 'invalid', 'changes inválido');
    for (const [path, v] of Object.entries(changes)) {
      const spec = specs.get(path);
      if (!spec) return err(c, 'unknown_param', `parâmetro desconhecido: ${path}`, path);
      const bad = validate(spec, v);
      if (bad) return err(c, 'invalid', `${path}: ${bad}`, path);
      if (spec.confirm && confirmed !== true) return err(c, 'invalid', `${path} exige confirmação (confirmed: true)`, path);
    }
    try {
      await driver.set(changes);
    } catch (e) {
      const m = errMsg(e);
      if (m.startsWith('unknown_param')) err(c, 'unknown_param', m);
      else if (m.startsWith('not_connected')) err(c, 'not_connected', m);
      else err(c, 'invalid', m);
    }
  }

  async function onScene(c: Client, msg: Extract<ClientMsg, { type: 'scene' }>) {
    if (!driver.scene) return err(c, 'unsupported', 'esta mesa não suporta cenas');
    if (!writeEnabled) return err(c, 'read_only', 'modo somente-leitura');
    if (mixer !== 'connected') return err(c, 'not_connected', 'mesa desconectada');
    const n = msg.index;
    if (!Number.isInteger(n) || n < 1 || n > SCENE_COUNT) return err(c, 'invalid', 'cena inválida');
    if (!['recall', 'save', 'rename'].includes(msg.action)) return err(c, 'invalid', 'ação de cena inválida');
    if (msg.action !== 'rename' && msg.confirmed !== true) return err(c, 'invalid', 'cena exige confirmação (confirmed: true)');
    let name: string | undefined;
    if (msg.action === 'rename') {
      if (typeof msg.name !== 'string') return err(c, 'invalid', 'nome inválido');
      name = msg.name.trim().slice(0, SCENE_NAME_MAX);
    }
    try {
      await driver.scene(msg.action, n, name);
    } catch (e) {
      return err(c, 'invalid', errMsg(e));
    }
    const changes: MixerState = {};
    if (msg.action === 'recall') { scenes.current = n; changes['scene.current'] = n; }
    if (msg.action === 'save') { scenes.current = n; changes['scene.current'] = n; }
    if (msg.action === 'rename') { if (name) scenes.names[n] = name; else delete scenes.names[n]; changes[sceneNamePath(n)] = name || sceneDefaultName(n); }
    persistScenes();
    broadcast({ type: 'patch', changes, source: 'client' });
  }

  async function onLib(c: Client, msg: Extract<ClientMsg, { type: 'lib' }>) {
    const loads = msg.op === 'snap.load' || msg.op === 'cue.load';
    if (loads) {
      if (!writeEnabled) return err(c, 'read_only', 'modo somente-leitura');
      if (mixer !== 'connected') return err(c, 'not_connected', 'mesa desconectada');
    }
    if ((loads || msg.op === 'snap.save' || msg.op === 'cue.save' || msg.op === 'snap.delete' || msg.op === 'show.delete') && msg.confirmed !== true) {
      return err(c, 'invalid', 'operação exige confirmação (confirmed: true)');
    }
    if ((msg.op === 'snap.save' || msg.op === 'cue.save') && mixer !== 'connected') return err(c, 'not_connected', 'mesa desconectada');
    let res;
    try {
      res = library.run(msg.op, { index: msg.index, snap: msg.snap, name: msg.name, data: msg.data }, capture);
    } catch (e) {
      return err(c, 'invalid', errMsg(e));
    }
    if (res.exported) send(c, { type: 'export', name: res.exported.name, data: res.exported.data });
    if (res.apply) {
      const now = driver.snapshot();
      const diff: Record<string, ParamValue> = {};
      for (const [k, v] of Object.entries(res.apply)) if (specs.has(k) && !specs.get(k)!.confirm && now[k] !== v) diff[k] = v;
      try {
        if (Object.keys(diff).length) await driver.set(diff);
      } catch (e) {
        err(c, 'invalid', errMsg(e));
      }
    }
    persistLibrary();
    broadcast({ type: 'library', library: library.view() });
  }

  async function onMessage(c: Client, msg: ClientMsg) {
    switch (msg.type) {
      case 'set':
        if (!msg.changes || typeof msg.changes !== 'object' || Array.isArray(msg.changes)) return err(c, 'invalid', 'changes inválido');
        return onSet(c, decodeChanges(msg.changes as Record<string, number | boolean | string | null>), msg.confirmed);
      case 'subscribeMeters':
        c.sources = Array.isArray(msg.sources) ? msg.sources.filter((s) => typeof s === 'string') : [];
        return pushMeterSources();
      case 'setWriteEnabled':
        writeEnabled = !!msg.enabled;
        return broadcastStatus();
      case 'panic':
        if (mixer !== 'connected') return err(c, 'not_connected', 'mesa desconectada');
        return driver.set({ 'main.mute': true }).catch((e) => err(c, 'invalid', errMsg(e)));
      case 'scene':
        return onScene(c, msg);
      case 'lib':
        return onLib(c, msg);
      default:
        return err(c, 'invalid', 'mensagem desconhecida');
    }
  }

  wss.on('connection', (ws) => {
    const c: Client = { ws, sources: [], lastMeter: 0, winStart: Date.now(), winCount: 0 };
    clients.add(c);
    send(c, { type: 'hello', caps, state: encodeChanges({ ...driver.snapshot(), ...sceneState() }) as MixerState, status: status() });
    send(c, { type: 'library', library: library.view() });
    broadcastStatus();
    ws.on('message', (data) => {
      const now = Date.now();
      if (now - c.winStart >= 1000) { c.winStart = now; c.winCount = 0; }
      if (++c.winCount > RATE_LIMIT_PER_SEC) return err(c, 'rate_limited', 'muitas mensagens por segundo');
      let msg: ClientMsg;
      try { msg = JSON.parse(data.toString()); } catch { return err(c, 'invalid', 'JSON inválido'); }
      if (!msg || typeof msg !== 'object') return err(c, 'invalid', 'mensagem inválida');
      onMessage(c, msg).catch((e) => err(c, 'invalid', errMsg(e)));
    });
    ws.on('close', () => {
      clients.delete(c);
      pushMeterSources();
      broadcastStatus();
    });
    ws.on('error', () => { /* tratado no close */ });
  });

  // ---------- Driver ----------
  const connecting = driver.connect({
    onPatch: (changes) => broadcast({ type: 'patch', changes: encodeChanges(changes) as MixerState, source: 'mixer' }),
    onMeters: (frame) => {
      const now = Date.now();
      for (const c of clients) {
        if (!c.sources.length || c.ws.readyState !== WebSocket.OPEN) continue;
        if (now - c.lastMeter < METER_MIN_INTERVAL_MS) continue;
        if (c.ws.bufferedAmount > METER_MAX_BUFFERED) continue;
        const levels: Record<string, number> = {};
        let any = false;
        for (const [k, v] of Object.entries(frame.levels)) {
          if (matchSource(c.sources, k)) { levels[k] = v; any = true; }
        }
        if (!any) continue;
        c.lastMeter = now;
        send(c, { type: 'meters', frame: { t: frame.t, levels } });
      }
    },
    onStatus: (state, error) => {
      mixer = state;
      lastError = state === 'connected' ? undefined : error ?? lastError;
      broadcastStatus();
      if (state === 'connected') pushMeterSources();
    },
  }).catch((e) => {
    mixer = 'error';
    lastError = errMsg(e);
    broadcastStatus();
  });

  await new Promise<void>((ok, fail) => {
    http.once('error', fail);
    http.listen(opts.port, opts.host ?? '0.0.0.0', () => ok());
  });
  const addr = http.address();
  const port = typeof addr === 'object' && addr ? addr.port : opts.port;
  await connecting;

  return {
    port,
    server: http,
    status,
    setWriteEnabled(enabled) { writeEnabled = enabled; broadcastStatus(); },
    async close() {
      for (const c of clients) c.ws.terminate();
      await new Promise<void>((r) => wss.close(() => r()));
      await new Promise<void>((r) => { http.close(() => r()); http.closeAllConnections(); });
      await driver.disconnect();
    },
  };
}
