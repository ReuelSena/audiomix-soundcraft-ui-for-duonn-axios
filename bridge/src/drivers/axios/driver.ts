// Driver real da Duonn Axios 16E (WebSocket binário, ver contexto/06-protocolo-binario.md).
// Uma única conexão com a mesa: heartbeat, leitura inicial completa, escrita com eco,
// NOTIFY deduplicado, polling de meters e reconexão automática com backoff.
import { lookup } from 'node:dns/promises';
import WebSocket from 'ws';
import type { ConnectionState, MixerCapabilities, MixerState, ParamValue } from '@axm/shared';
import type { DriverEvents, MixerDriver } from '../types.ts';
import { CMD, HEARTBEAT, NAME_COUNT, decode, decodeName, hex4, nameReq, namePath, namePathToIdx, nameWrite, read, sceneRecall, sceneRename, sceneSave, write, type IdValue } from './proto.ts';
import { byId, byPath, capabilities, params } from './params.ts';
import { METER_IDS, METER_ID_SET, meterMap, rawMeterLevels } from './meters.ts';

export interface AxiosDriverOptions {
  /** Nome da mesa (vai no Host/Origin e é tentado no DNS). Padrão 'axios16e'. */
  host?: string;
  /** IP fixo (pula o DNS). Sem ele: DNS(host) → fallback 172.14.52.1. */
  ip?: string;
  port?: number;
  heartbeatMs?: number;
  logger?: (msg: string) => void;
}

export const FALLBACK_IP = '172.14.52.1';
const READ_BATCH = 30;            // ≤30 IDs por frame (LEN cabe em 1 byte)
const READ_TIMEOUT_MS = 500;      // + 1 nova tentativa
const WRITE_MIN_INTERVAL_MS = 20; // por ID
const NOTIFY_DEDUPE_MS = 1500;
const METER_POLL_MS = 70;
const METER_STALE_MS = 300;       // re-pede meters se a resposta não veio
const BACKOFF_START_MS = 1500;
const BACKOFF_MAX_MS = 10000;
const CLOSE_GRACE_MS = 1000;

interface ReadReq {
  ids: number[];
  tries: number;
  timer?: NodeJS.Timeout;
  resolve(p: IdValue[]): void;
  reject(e: Error): void;
}
interface Waiter {
  resolve(): void;
  reject(e: Error): void;
}

const same = (a: ParamValue | undefined, b: ParamValue): boolean => Object.is(a, b);
const ALL_IDS: number[] = [...new Set(params.map((e) => e.id))].sort((a, b) => a - b);

export class AxiosDriver implements MixerDriver {
  readonly name = 'axios';

  private readonly host: string;
  private readonly ip?: string;
  private readonly port: number;
  private readonly hbMs: number;
  private readonly log: (msg: string) => void;

  private events?: DriverEvents;
  private ws: WebSocket | null = null;
  private stopped = true;
  /** Conectado e com leitura inicial concluída. */
  private online = false;
  private firstAttemptDone?: () => void;
  private backoff = BACKOFF_START_MS;
  private lastStatus?: ConnectionState;

  /** Cache cru (otimista: inclui escritas já enviadas/pendentes). */
  private readonly raw = new Map<number, number>();
  /** Estado neutro confirmado pela mesa. */
  private state: MixerState = {};
  private rx: Buffer = Buffer.alloc(0);
  private lastRx = 0;

  private readQueue: ReadReq[] = [];
  private inflight: ReadReq | null = null;

  private readonly pending = new Map<number, number>();
  private readonly lastWrite = new Map<number, number>();
  private readonly writeTimers = new Map<number, NodeJS.Timeout>();
  private readonly waiters = new Map<number, Waiter[]>();

  private readonly notifySeen = new Map<number, { value: number; t: number }>();
  private readonly unknownLogged = new Set<string>();

  private meterSources: string[] = [];
  private meterInFlightAt = 0;

  private hbTimer?: NodeJS.Timeout;
  private meterTimer?: NodeJS.Timeout;
  private reconnectTimer?: NodeJS.Timeout;

  constructor(opts: AxiosDriverOptions = {}) {
    this.host = opts.host ?? 'axios16e';
    this.ip = opts.ip;
    this.port = opts.port ?? 8088;
    this.hbMs = opts.heartbeatMs ?? 300;
    this.log = opts.logger ?? (() => {});
  }

  capabilities(): MixerCapabilities {
    return capabilities();
  }

  snapshot(): MixerState {
    return { ...this.state };
  }

  /**
   * Inicia a conexão (e as reconexões automáticas). Resolve quando a 1ª tentativa termina —
   * conectada ou não; nunca rejeita: falhas vão para onStatus e a reconexão continua em segundo plano.
   */
  connect(events: DriverEvents): Promise<void> {
    this.events = events;
    if (!this.stopped) return Promise.resolve();
    this.stopped = false;
    this.backoff = BACKOFF_START_MS;
    return new Promise<void>((resolve) => {
      this.firstAttemptDone = resolve;
      void this.open();
    });
  }

  async disconnect(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = undefined;
    const ws = this.ws;
    if (ws) {
      await new Promise<void>((resolve) => {
        const t = setTimeout(() => {
          ws.terminate();
          resolve();
        }, CLOSE_GRACE_MS);
        ws.once('close', () => {
          clearTimeout(t);
          resolve();
        });
        try {
          ws.close();
        } catch {
          ws.terminate();
        }
      });
      this.teardown(ws);
    }
    this.doneFirstAttempt();
    this.status('disconnected');
  }

  set(changes: Record<string, ParamValue>): Promise<void> {
    const next = new Map<number, number>();
    const names: [number, string][] = [];
    for (const [path, value] of Object.entries(changes)) {
      const ni = namePathToIdx(path);
      if (ni !== null) {
        names.push([ni, String(value)]);
        continue;
      }
      const e = byPath.get(path);
      if (!e) return Promise.reject(new Error(`unknown_param:${path}`));
      if (
        (typeof value === 'number' && Number.isNaN(value)) ||
        (typeof value === 'string' && e.spec.kind !== 'text' && e.spec.kind !== 'bool' && e.spec.kind !== 'enum' && Number.isNaN(Number(value)))
      ) {
        return Promise.reject(new Error(`invalid:${path}`));
      }
      const cur = next.get(e.id) ?? this.raw.get(e.id) ?? 0;
      const r = e.toRaw(value, cur);
      if (!Number.isInteger(r) || r < 0 || r > 0xffff) return Promise.reject(new Error(`invalid:${path}`));
      next.set(e.id, r); // coalesce: vários caminhos no mesmo ID → 1 escrita
      for (const x of e.alsoWrite ?? []) next.set(x, r);
    }
    if (!this.online) return Promise.reject(new Error('not_connected'));
    for (const [idx, text] of names) this.sendRaw(nameWrite(idx, text));
    const all: Promise<void>[] = [];
    for (const [id, r] of next) {
      this.raw.set(id, r); // otimista; o eco/NOTIFY confirma o estado neutro
      all.push(this.queueWrite(id, r));
    }
    return Promise.all(all).then(() => undefined);
  }

  async scene(action: 'recall' | 'save' | 'rename', index: number, name?: string): Promise<void> {
    if (!this.online) throw new Error('not_connected');
    if (action === 'recall') this.sendRaw(sceneRecall(index));
    else if (action === 'save') this.sendRaw(sceneSave(index));
    else this.sendRaw(sceneRename(index, name ?? ''));
    if (action === 'recall') setTimeout(() => void this.resync(), 700); // a cena muda a mesa inteira; sem NOTIFY garantido
  }

  /** Relê todos os IDs; applyPairs emite patch só do que mudou. */
  private async resync(): Promise<void> {
    try {
      for (let i = 0; i < ALL_IDS.length; i += READ_BATCH) await this.request(ALL_IDS.slice(i, i + READ_BATCH));
    } catch (e) {
      this.log(`axios: resync após cena falhou: ${(e as Error).message}`);
    }
  }

  setMeterSources(sources: string[]): void {
    this.meterSources = [...sources];
    this.updateMeterPolling();
  }

  // ---------------- conexão ----------------

  private async resolveIp(): Promise<string> {
    if (this.ip) return this.ip;
    try {
      return (await lookup(this.host, { family: 4 })).address;
    } catch {
      return FALLBACK_IP;
    }
  }

  private async open(): Promise<void> {
    if (this.stopped) return;
    this.status('connecting');
    const ip = await this.resolveIp();
    if (this.stopped) return;
    const url = `ws://${ip}:${this.port}/`;
    this.log(`axios: conectando ${url} (Host ${this.host}:${this.port})`);
    let lastError: string | undefined;
    const ws = new WebSocket(url, {
      headers: { Host: `${this.host}:${this.port}`, Origin: `http://${this.host}` },
      perMessageDeflate: false,
      handshakeTimeout: 4000,
    });
    ws.binaryType = 'nodebuffer';
    this.ws = ws;
    this.rx = Buffer.alloc(0);
    ws.on('open', () => void this.onOpen(ws));
    ws.on('message', (d: Buffer, isBinary: boolean) => {
      if (ws !== this.ws) return;
      if (!isBinary) {
        this.log(`axios: mensagem de texto ignorada: ${String(d).slice(0, 80)}`);
        return;
      }
      this.onData(d);
    });
    ws.on('error', (e: Error) => {
      lastError = e.message;
      this.log(`axios: erro ws: ${e.message}`);
    });
    ws.on('close', () => this.onClose(ws, lastError));
  }

  private async onOpen(ws: WebSocket): Promise<void> {
    if (ws !== this.ws) return;
    this.lastRx = Date.now();
    this.sendRaw(HEARTBEAT);
    this.hbTimer = setInterval(() => this.tick(), this.hbMs);
    try {
      await this.initialRead();
    } catch (e) {
      this.log(`axios: leitura inicial falhou: ${(e as Error).message}`);
      if (ws === this.ws) ws.terminate();
      return;
    }
    if (ws !== this.ws || this.stopped) return;
    this.online = true;
    this.backoff = BACKOFF_START_MS;
    this.emitPatch({ ...this.state });
    this.status('connected');
    this.doneFirstAttempt();
    this.updateMeterPolling();
    void this.fetchNames(ws);
  }

  /** Pede os nomes (cmd 0x2e), espaçados como o app oficial; falha aqui não derruba a conexão. */
  private async fetchNames(ws: WebSocket): Promise<void> {
    for (let i = 0; i < NAME_COUNT; i++) {
      if (ws !== this.ws || this.stopped) return;
      this.sendRaw(nameReq(i));
      await new Promise((r) => setTimeout(r, 30));
    }
  }

  private onName(raw: Buffer): void {
    const n = decodeName(raw);
    const path = n && namePath(n.idx);
    if (!n || !path) return;
    if (this.state[path] === n.text) return;
    this.state[path] = n.text;
    this.emitPatch({ [path]: n.text });
  }

  private tick(): void {
    this.sendRaw(HEARTBEAT);
    const idle = Date.now() - this.lastRx;
    if (idle > Math.max(3000, this.hbMs * 10)) {
      this.log(`axios: mesa muda há ${idle} ms — derrubando a conexão`);
      this.ws?.terminate();
    }
  }

  /** Limpa timers/pendências de um socket encerrado. */
  private teardown(ws: WebSocket): void {
    if (ws !== this.ws) return;
    this.ws = null;
    this.online = false;
    clearInterval(this.hbTimer);
    clearInterval(this.meterTimer);
    this.hbTimer = this.meterTimer = undefined;
    this.meterInFlightAt = 0;
    const err = new Error('not_connected');
    const reqs = [...(this.inflight ? [this.inflight] : []), ...this.readQueue];
    this.inflight = null;
    this.readQueue = [];
    for (const r of reqs) {
      clearTimeout(r.timer);
      r.reject(err);
    }
    for (const t of this.writeTimers.values()) clearTimeout(t);
    this.writeTimers.clear();
    this.pending.clear();
    for (const list of this.waiters.values()) list.forEach((w) => w.reject(err));
    this.waiters.clear();
  }

  private onClose(ws: WebSocket, err?: string): void {
    if (ws !== this.ws) return;
    const wasOnline = this.online;
    this.teardown(ws);
    if (this.stopped) return;
    const msg = err ?? (wasOnline ? 'connection_lost' : 'connection_closed');
    this.log(`axios: conexão encerrada (${msg}); reconectando em ${this.backoff} ms`);
    this.status('error', msg);
    this.doneFirstAttempt();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.open();
    }, this.backoff);
    this.backoff = Math.min(BACKOFF_MAX_MS, Math.round(this.backoff * 1.5));
  }

  private sendRaw(frame: Buffer): boolean {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(frame, { binary: true });
    return true;
  }

  // ---------------- leitura ----------------

  private async initialRead(): Promise<void> {
    for (let i = 0; i < ALL_IDS.length; i += READ_BATCH) {
      await this.request(ALL_IDS.slice(i, i + READ_BATCH));
    }
    // IDs que a mesa não devolveu ficam com o default cru 0.
    for (const e of params) if (!(e.path in this.state)) this.state[e.path] = e.toNeutral(this.raw.get(e.id) ?? 0);
  }

  private request(ids: number[]): Promise<IdValue[]> {
    return new Promise((resolve, reject) => {
      this.readQueue.push({ ids, tries: 0, resolve, reject });
      this.pump();
    });
  }

  private pump(): void {
    if (this.inflight || this.readQueue.length === 0) return;
    const req = (this.inflight = this.readQueue.shift()!);
    const send = () => {
      this.sendRaw(read(req.ids));
      req.timer = setTimeout(() => {
        if (this.inflight !== req) return;
        if (req.tries < 1) {
          req.tries++;
          this.log(`axios: READ sem resposta (${hex4(req.ids[0]!)}…), repetindo`);
          send();
        } else {
          this.inflight = null;
          req.reject(new Error(`read_timeout:${hex4(req.ids[0]!)}`));
          this.pump();
        }
      }, READ_TIMEOUT_MS);
    };
    send();
  }

  // ---------------- recepção ----------------

  private onData(d: Buffer): void {
    this.lastRx = Date.now();
    this.rx = this.rx.length ? Buffer.concat([this.rx, d]) : d;
    // Um frame por mensagem é o normal, mas suporta vários concatenados/partidos.
    while (this.rx.length > 0) {
      if (this.rx[0] !== 0x80) {
        const i = this.rx.indexOf(0x80);
        this.log(`axios: ${i < 0 ? this.rx.length : i} byte(s) fora de frame descartados`);
        this.rx = i < 0 ? Buffer.alloc(0) : this.rx.subarray(i);
        continue;
      }
      if (this.rx.length < 2) break;
      const total = this.rx[1]! + 2;
      if (this.rx.length < total) break;
      const frame = this.rx.subarray(0, total);
      const dec = decode(frame);
      if (!dec.ok) {
        this.log(`axios: frame inválido (CRC/len) ${frame.toString('hex')}`);
        this.rx = this.rx.subarray(1); // ressincroniza
        continue;
      }
      this.rx = this.rx.subarray(total);
      try {
        this.handleFrame(dec.cmd, dec.pairs ?? [], dec.raw);
      } catch (e) {
        this.log(`axios: erro tratando frame ${frame.toString('hex')}: ${(e as Error).message}`);
      }
    }
    if (this.rx.length === 0) this.rx = Buffer.alloc(0);
  }

  private handleFrame(cmd: number, pairs: IdValue[], raw: Buffer = Buffer.alloc(0)): void {
    switch (cmd) {
      case CMD.READ:
        return this.onReadReply(pairs);
      case CMD.WRITE: // eco da nossa escrita
        return this.applyPairs(pairs);
      case CMD.NOTIFY:
        return this.applyPairs(this.dedupeNotify(pairs));
      case CMD.TICK:
      case CMD.NAME_WRITE: // eco da nossa escrita ou push de outro cliente
        return this.onName(raw);
      case CMD.STATUS:
        return; // conhecidos, sem uso por enquanto
      default:
        this.logOnce(`cmd:${cmd}`, `axios: CMD desconhecido 0x${cmd.toString(16).padStart(2, '0')}`);
    }
  }

  private onReadReply(pairs: IdValue[]): void {
    if (pairs.length === 0) return;
    const req = this.inflight;
    if (req && pairs.length === req.ids.length && pairs.every((p, i) => p.id === req.ids[i])) {
      clearTimeout(req.timer);
      this.inflight = null;
      this.applyPairs(pairs);
      req.resolve(pairs);
      this.pump();
      return;
    }
    if (pairs.length === 1 && pairs[0]!.id === 0x0001) return; // heartbeat
    if (pairs.every((p) => METER_ID_SET.has(p.id))) return this.onMeterReply(pairs);
    this.applyPairs(pairs); // resposta atrasada/avulsa: ainda é informação válida
  }

  private dedupeNotify(pairs: IdValue[]): IdValue[] {
    const now = Date.now();
    return pairs.filter(({ id, value }) => {
      const prev = this.notifySeen.get(id);
      if (prev && prev.value === value && now - prev.t < NOTIFY_DEDUPE_MS) {
        prev.t = now; // janela deslizante: a mesa repete ~5×
        return false;
      }
      this.notifySeen.set(id, { value, t: now });
      return true;
    });
  }

  private applyPairs(pairs: IdValue[]): void {
    const changes: MixerState = {};
    let n = 0;
    for (const { id, value } of pairs) {
      const entries = byId.get(id);
      if (!entries) {
        if (id !== 0x0001 && !METER_ID_SET.has(id)) this.logOnce(`id:${id}`, `axios: ID não mapeado ${hex4(id)} = ${value}`);
        continue;
      }
      // Escrita pendente mais nova vence o eco antigo no cache cru.
      if (!this.pending.has(id)) this.raw.set(id, value);
      for (const e of entries) {
        const v = e.toNeutral(value);
        if (!same(this.state[e.path], v)) {
          this.state[e.path] = v;
          changes[e.path] = v;
          n++;
        }
      }
    }
    if (n > 0 && this.online) this.emitPatch(changes);
  }

  // ---------------- escrita ----------------

  private queueWrite(id: number, r: number): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const list = this.waiters.get(id) ?? [];
      list.push({ resolve, reject });
      this.waiters.set(id, list);
      this.pending.set(id, r); // só o último valor pendente é enviado
      if (this.writeTimers.has(id)) return;
      const wait = (this.lastWrite.get(id) ?? 0) + WRITE_MIN_INTERVAL_MS - Date.now();
      if (wait <= 0) this.flushWrite(id);
      else this.writeTimers.set(id, setTimeout(() => this.flushWrite(id), wait));
    });
  }

  private flushWrite(id: number): void {
    this.writeTimers.delete(id);
    const v = this.pending.get(id);
    const list = this.waiters.get(id) ?? [];
    this.pending.delete(id);
    this.waiters.delete(id);
    if (v === undefined) return;
    if (!this.sendRaw(write(id, v))) {
      list.forEach((w) => w.reject(new Error('not_connected')));
      return;
    }
    this.lastWrite.set(id, Date.now());
    list.forEach((w) => w.resolve());
  }

  // ---------------- meters ----------------

  private updateMeterPolling(): void {
    const want = this.online && this.meterSources.length > 0;
    if (want && !this.meterTimer) {
      this.meterTimer = setInterval(() => this.pollMeters(), METER_POLL_MS);
    } else if (!want && this.meterTimer) {
      clearInterval(this.meterTimer);
      this.meterTimer = undefined;
      this.meterInFlightAt = 0;
    }
  }

  private pollMeters(): void {
    const now = Date.now();
    if (this.meterInFlightAt && now - this.meterInFlightAt < METER_STALE_MS) return;
    if (this.sendRaw(read([...METER_IDS]))) this.meterInFlightAt = now;
  }

  private onMeterReply(pairs: IdValue[]): void {
    this.meterInFlightAt = 0;
    if (!this.meterTimer) return;
    const raw: Record<string, number> = {};
    for (const { id, value } of pairs) Object.assign(raw, rawMeterLevels(id, value));
    try {
      this.events?.onMeters({ t: Date.now(), levels: { ...raw, ...meterMap(raw) } });
    } catch (e) {
      this.log(`axios: onMeters lançou: ${(e as Error).message}`);
    }
  }

  // ---------------- util ----------------

  private emitPatch(changes: MixerState): void {
    try {
      this.events?.onPatch(changes);
    } catch (e) {
      this.log(`axios: onPatch lançou: ${(e as Error).message}`);
    }
  }

  private status(s: ConnectionState, error?: string): void {
    if (s === this.lastStatus && !error) return;
    this.lastStatus = s;
    try {
      this.events?.onStatus(s, error);
    } catch (e) {
      this.log(`axios: onStatus lançou: ${(e as Error).message}`);
    }
  }

  private doneFirstAttempt(): void {
    const f = this.firstAttemptDone;
    this.firstAttemptDone = undefined;
    f?.();
  }

  private logOnce(key: string, msg: string): void {
    if (this.unknownLogged.has(key)) return;
    this.unknownLogged.add(key);
    this.log(msg);
  }
}
