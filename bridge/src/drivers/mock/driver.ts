// Driver simulado para desenvolvimento sem a mesa. Mesmos parâmetros do Axios + nomes/cores/main.
import type { ConnectionState, MeterFrame, MixerCapabilities, MixerState, ParamSpec, ParamValue } from '@axm/shared';
import { capabilities as axiosCaps } from '../axios/params.ts';
import type { DriverEvents, MixerDriver } from '../types.ts';

const NAMES = ['KICK', 'SNARE', 'HH', 'TOM 1', 'TOM 2', 'OVER L', 'OVER R', 'BASS', 'GUITAR 1', 'GUITAR 2', 'KEY L', 'KEY R', 'VOX 1', 'VOX 2', 'VOX 3', 'CH16'];
const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#00acc1', '#1e88e5', '#5e35b1', '#d81b60'];
const FADERS = [-6, -8, -14, -10, -10, -12, -12, -5, -9, -9, -13, -13, -3, -4, -4, -20];
const MUTED = new Set([10, 11, 16]);

export interface MockOptions { latencyMs?: number; meterFps?: number }

export class MockDriver implements MixerDriver {
  readonly name = 'mock';
  private state: MixerState = {};
  private events: DriverEvents | null = null;
  private sources: string[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;
  private phase = 0;
  private status: ConnectionState = 'disconnected';
  private readonly latency: number;
  private readonly fps: number;

  constructor(opts: MockOptions = {}) {
    this.latency = opts.latencyMs ?? 10;
    this.fps = opts.meterFps ?? 20;
    this.initState();
  }

  capabilities(): MixerCapabilities {
    const caps = axiosCaps();
    const extra: ParamSpec[] = [
      { path: 'main.fader', kind: 'level', min: -80, max: 10, step: 0.1, unit: 'dB', allowNegInf: true },
      { path: 'main.mute', kind: 'bool' },
    ];
    for (let n = 1; n <= caps.channels; n++) {
      extra.push({ path: `ch.${n}.name`, kind: 'text' }, { path: `ch.${n}.color`, kind: 'text' });
    }
    return { ...caps, model: 'Mock (Axios 16E)', params: [...caps.params, ...extra] };
  }

  snapshot(): MixerState { return { ...this.state }; }

  async connect(events: DriverEvents): Promise<void> {
    this.events = events;
    this.setStatus('connecting');
    await new Promise((r) => setTimeout(r, this.latency));
    this.setStatus('connected');
  }

  async disconnect(): Promise<void> {
    this.stopMeters();
    this.setStatus('disconnected');
    this.events = null;
  }

  async scene(): Promise<void> { /* mock: sem efeito na mesa simulada */ }

  async set(changes: Record<string, ParamValue>): Promise<void> {
    if (this.status !== 'connected') throw new Error('not_connected');
    const applied = { ...changes };
    setTimeout(() => {
      if (this.status !== 'connected') return;
      Object.assign(this.state, applied);
      this.events?.onPatch(applied);
    }, this.latency);
  }

  setMeterSources(sources: string[]): void {
    this.sources = [...sources];
    if (this.sources.length && this.status === 'connected') this.startMeters();
    else this.stopMeters();
  }

  /** Para testes: simula queda e reconexão automática. */
  simulateDrop(reconnectMs = 100): void {
    this.stopMeters();
    this.setStatus('error', 'conexão perdida (simulada)');
    setTimeout(() => {
      if (!this.events) return;
      this.setStatus('connected');
      if (this.sources.length) this.startMeters();
    }, reconnectMs);
  }

  private setStatus(s: ConnectionState, err?: string) {
    this.status = s;
    this.events?.onStatus(s, err);
  }

  private initState() {
    const st: MixerState = {};
    for (const p of axiosCaps().params) {
      if (p.kind === 'bool') st[p.path] = false;
      else if (p.kind === 'level') st[p.path] = p.path.includes('.send.') ? -80 : 0;
      else if (p.kind === 'pan') st[p.path] = 0;
      else if (p.kind === 'gain') st[p.path] = 20;
      else if (p.kind === 'time') st[p.path] = 0;
    }
    for (let n = 1; n <= 16; n++) {
      st[`ch.${n}.name`] = NAMES[n - 1];
      st[`ch.${n}.color`] = COLORS[Math.floor((n - 1) / 2) % COLORS.length];
      st[`ch.${n}.fader`] = FADERS[n - 1];
      st[`ch.${n}.mute`] = MUTED.has(n);
      st[`ch.${n}.gain`] = 15 + ((n * 7) % 25);
      st[`ch.${n}.pan`] = n <= 8 && n % 2 === 0 ? 0 : (n % 2 ? -30 : 30) * (n > 5 && n < 8 ? 2 : 1);
      if (n >= 13) st[`ch.${n}.send.aux1.level`] = -10;
    }
    st['main.fader'] = -2;
    st['main.mute'] = false;
    this.state = st;
  }

  private startMeters() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), Math.round(1000 / this.fps));
  }

  private stopMeters() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    this.phase += 1 / this.fps;
    const levels: Record<string, number> = {};
    let sum = 0;
    for (let n = 1; n <= 16; n++) {
      const muted = this.state[`ch.${n}.mute`] === true;
      const fader = Number(this.state[`ch.${n}.fader`]);
      const beat = Math.max(0, Math.sin(this.phase * (2 + (n % 5)) + n)) ** 2;
      let db = -45 + beat * 30 + (Math.random() - 0.5) * 4 + (Number.isFinite(fader) ? fader * 0.5 : -40);
      if (muted) db -= 25;
      db = Math.max(-75, Math.min(0, db));
      levels[`ch.${n}`] = Math.round(db * 10) / 10;
      if (!muted) sum += 10 ** (db / 10);
    }
    const mainMuted = this.state['main.mute'] === true;
    const base = sum > 0 ? 10 * Math.log10(sum) - 8 : -75;
    const mdb = mainMuted ? -75 : Math.max(-75, Math.min(0, base + Number(this.state['main.fader'] ?? 0) * 0.5));
    levels['main.l'] = Math.round((mdb + (Math.random() - 0.5)) * 10) / 10;
    levels['main.r'] = Math.round((mdb + (Math.random() - 0.5)) * 10) / 10;
    const frame: MeterFrame = { t: Date.now(), levels };
    this.events?.onMeters(frame);
  }
}
