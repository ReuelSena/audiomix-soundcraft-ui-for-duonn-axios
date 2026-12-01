import type { BridgeStatus, ClientMsg, MixerCapabilities, MixerState, ParamSpec, ParamValue, ServerMsg } from '@axm/shared';
import { FX_TYPES, SEND_DESTS } from '@axm/shared';
import { Library } from '../../../bridge/src/library.ts';
import type { Transport, TransportEvents } from './transport.ts';

const NAMES = ['KICK', 'SNARE', 'OVER DRUM', 'TONS', 'BASS', 'GUITAR', 'KEY', 'VOX 1', 'VOX 2', 'VOX 3', 'BACK 1', 'BACK 2', 'PERC', 'SAX', 'CLICK', 'PLAYBACK'];
const COLORS = ['#ef4444', '#f97316', '#eab308', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e', '#94a3b8', '#64748b'];
const FLOOR = -75;
const N = 16;

function buildCaps(): MixerCapabilities {
  const params: ParamSpec[] = [];
  for (let n = 1; n <= N; n++) {
    params.push(
      { path: `ch.${n}.fader`, kind: 'level', min: -90, max: 10, unit: 'dB', allowNegInf: true },
      { path: `ch.${n}.mute`, kind: 'bool' },
      ...(n % 2 ? [{ path: `link.${(n + 1) / 2}`, kind: 'bool' } as ParamSpec] : []),
      { path: `ch.${n}.solo`, kind: 'bool' },
      { path: `ch.${n}.pan`, kind: 'pan', min: -100, max: 100 },
      { path: `ch.${n}.gain`, kind: 'gain', min: 0, max: 63, unit: 'dB', group: 'input' },
      { path: `ch.${n}.phantom`, kind: 'bool', confirm: true, group: 'input' },
      { path: `ch.${n}.hiz`, kind: 'bool', tentative: true, group: 'input' },
      { path: `ch.${n}.phase`, kind: 'bool', group: 'input' },
      { path: `ch.${n}.delay`, kind: 'time', min: 0, max: 40, step: 0.1, unit: 'ms', tentative: true, group: 'input' },
      { path: `ch.${n}.name`, kind: 'text' },
      { path: `ch.${n}.color`, kind: 'text' },
    );
    for (const d of SEND_DESTS) {
      params.push(
        { path: `ch.${n}.send.${d}.level`, kind: 'level', min: -90, max: 10, unit: 'dB', allowNegInf: true, group: 'send' },
        { path: `ch.${n}.send.${d}.pre`, kind: 'bool', group: 'send', tentative: d.startsWith('fx') },
      );
    }
  }
  params.push(
    { path: 'main.fader', kind: 'level', min: -90, max: 10, unit: 'dB', allowNegInf: true },
    { path: 'main.mute', kind: 'bool' },
  );
  for (const x of [1, 2]) {
    params.push(
      { path: `fx.${x}.type`, kind: 'enum', options: FX_TYPES.slice() } as ParamSpec,
      { path: `fx.${x}.p1`, kind: 'ratio', min: 0, max: 255, step: 1 },
      { path: `fx.${x}.p2`, kind: 'ratio', min: 0, max: 255, step: 1 },
    );
  }
  return { model: 'Simulador local', channels: N, aux: 8, fx: 2, dca: 4, muteGroups: 4, eqBands: 4, hasGate: true, hasComp: true, scenes: 8, params };
}

function initialState(): MixerState {
  const s: MixerState = {};
  const pans = [-40, 40, -20, 20, 0, 0];
  for (let n = 1; n <= N; n++) {
    s[`ch.${n}.name`] = NAMES[n - 1];
    s[`ch.${n}.color`] = COLORS[n - 1];
    s[`ch.${n}.fader`] = n === 15 ? -Infinity : -12 + ((n * 7) % 10) - 3;
    s[`ch.${n}.mute`] = n === 14;
    s[`ch.${n}.solo`] = false;
    s[`ch.${n}.pan`] = n <= 2 ? 0 : pans[n % 6];
    s[`ch.${n}.gain`] = 18 + (n % 5) * 4;
    s[`ch.${n}.phantom`] = n === 3 || n === 4;
    s[`ch.${n}.hiz`] = n === 5;
    s[`ch.${n}.phase`] = n === 2;
    s[`ch.${n}.delay`] = 0;
    SEND_DESTS.forEach((d, i) => {
      s[`ch.${n}.send.${d}.level`] = (n + i) % 3 === 0 ? -Infinity : -20 + ((n * 3 + i * 5) % 14);
      s[`ch.${n}.send.${d}.pre`] = i < 4;
    });
  }
  s['fx.1.type'] = 'REVERB HALL'; s['fx.1.p1'] = 30; s['fx.1.p2'] = 78;
  s['fx.2.type'] = 'VOCAL ECHO1'; s['fx.2.p1'] = 30; s['fx.2.p2'] = 50;
  s['main.fader'] = 0;
  s['main.mute'] = false;
  return s;
}

/** Simulador em-navegador: ecoa 'set' como 'patch', anima meters ~20 fps e atende 'panic'. */
export class LocalSimTransport implements Transport {
  readonly kind = 'sim' as const;
  private ev: TransportEvents | null = null;
  private state = initialState();
  private lv: number[] = new Array(N).fill(FLOOR);
  private timer: ReturnType<typeof setInterval> | null = null;
  private lib = new Library();
  private status: BridgeStatus = { mixer: 'connected', driver: 'sim', writeEnabled: true, clients: 1 };

  start(ev: TransportEvents) {
    this.ev = ev;
    ev.onStatus('connected');
    setTimeout(() => { this.emit({ type: 'hello', caps: buildCaps(), state: { ...this.state }, status: this.status }); this.emit({ type: 'library', library: this.lib.view() }); }, 0);
    this.timer = setInterval(() => this.tick(), 50);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.ev = null;
  }

  private emit(m: ServerMsg) { this.ev?.onMessage(m); }

  send(msg: ClientMsg) {
    if (msg.type === 'set') {
      if (!this.status.writeEnabled) {
        this.emit({ type: 'error', code: 'read_only', message: 'Somente leitura' });
        return;
      }
      this.apply(msg.changes);
    } else if (msg.type === 'lib') {
      const loads = msg.op === 'snap.load' || msg.op === 'cue.load';
      if (loads && !this.status.writeEnabled) { this.emit({ type: 'error', code: 'read_only', message: 'Somente leitura' }); return; }
      try {
        const res = this.lib.run(msg.op, { index: msg.index, snap: msg.snap, name: msg.name, data: msg.data }, () => {
          const st: MixerState = {};
          for (const p of buildCaps().params) if (!p.confirm && p.path in this.state) st[p.path] = this.state[p.path]!;
          return st;
        });
        if (res.exported) this.emit({ type: 'export', name: res.exported.name, data: res.exported.data });
        if (res.apply) {
          const diff: MixerState = {};
          for (const [k, v] of Object.entries(res.apply)) if (this.state[k] !== v) diff[k] = v;
          if (Object.keys(diff).length) this.apply(diff);
        }
      } catch (e) {
        this.emit({ type: 'error', code: 'invalid', message: (e as Error).message });
      }
      this.emit({ type: 'library', library: this.lib.view() });
    } else if (msg.type === 'scene') {
      if (!this.status.writeEnabled) {
        this.emit({ type: 'error', code: 'read_only', message: 'Somente leitura' });
        return;
      }
      if (msg.action === 'rename') this.apply({ [`scene.${msg.index}.name`]: (msg.name ?? '').trim() || `SCENE ${msg.index}` });
      else this.apply({ 'scene.current': msg.index });
    } else if (msg.type === 'panic') {
      this.apply({ 'main.mute': true });
    } else if (msg.type === 'setWriteEnabled') {
      this.status = { ...this.status, writeEnabled: msg.enabled };
      this.emit({ type: 'status', status: this.status });
    }
  }

  private apply(changes: Record<string, ParamValue>) {
    Object.assign(this.state, changes);
    this.emit({ type: 'patch', changes, source: 'client' });
  }

  private tick() {
    const t = performance.now() / 1000;
    const levels: Record<string, number> = {};
    let sum = 0;
    for (let n = 1; n <= N; n++) {
      const i = n - 1;
      // atividade pseudo-musical: pulso + ruído; ataque rápido, queda lenta
      const beat = Math.max(0, Math.sin(t * (1.5 + (n % 4) * 0.4) + n)) ** 3;
      const target = n === 16 ? -20 + Math.sin(t) * 4 : -48 + beat * 38 + Math.random() * 6;
      const cur = this.lv[i];
      this.lv[i] = target > cur ? cur + (target - cur) * 0.6 : cur - 2.2;
      const fader = this.state[`ch.${n}.fader`] as number;
      const muted = this.state[`ch.${n}.mute`] === true;
      const post = muted ? FLOOR : Math.max(FLOOR, Math.min(6, this.lv[i] + (Number.isFinite(fader) ? fader : -200)));
      levels[`ch.${n}`] = post;
      if (!muted && post > FLOOR) sum += 10 ** (post / 10);
    }
    const mf = this.state['main.fader'] as number;
    const mm = this.state['main.mute'] === true;
    const base = sum > 0 ? 10 * Math.log10(sum) - 6 + (Number.isFinite(mf) ? mf : -200) : FLOOR;
    const m = mm ? FLOOR : Math.max(FLOOR, Math.min(6, base));
    levels['main.l'] = m;
    levels['main.r'] = mm ? FLOOR : Math.max(FLOOR, m - 1 - Math.random() * 1.5);
    this.emit({ type: 'meters', frame: { t: Date.now(), levels } });
  }
}
