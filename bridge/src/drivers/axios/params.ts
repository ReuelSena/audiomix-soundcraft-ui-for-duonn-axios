// Tabela de parâmetros confirmados: caminho neutro ⇄ ID Axios, com conversores.
import type { MixerCapabilities, ParamSpec, ParamValue } from '@axm/shared';
import { CH_BASE, CH_STRIDE, dbToFader, faderToDb, sendDecode, sendEncode } from './proto.ts';

export interface ParamEntry {
  path: string;
  id: number;
  spec: ParamSpec;
  /** Mapeamento por hipótese, ainda não confirmado na mesa. */
  tentative?: boolean;
  toNeutral(raw: number): ParamValue;
  /** currentRaw = valor cru atual do ID (necessário p/ sends, que compartilham o ID). */
  toRaw(value: ParamValue, currentRaw?: number): number;
}

const NCH = 16;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const num = (v: ParamValue): number => (typeof v === 'number' ? v : Number(v));

/** dB → raw de fader: clamp -80..+10; abaixo de -79.9 = -∞ (0). */
export function levelToRaw(db: number): number {
  if (Number.isNaN(db) || db < -79.9) return 0;
  return dbToFader(Math.min(10, db));
}

const entries: ParamEntry[] = [];
const add = (e: ParamEntry) => entries.push(e);

const levelSpec = (path: string): ParamSpec => ({
  path, kind: 'level', min: -80, max: 10, step: 0.1, unit: 'dB', allowNegInf: true,
});
const boolSpec = (path: string, extra: Partial<ParamSpec> = {}): ParamSpec => ({ path, kind: 'bool', ...extra });

const SEND_DESTS_ID: [string, number, boolean][] = [
  ['aux1', 0x4d, false],
  ...[2, 3, 4, 5, 6, 7, 8].map((n, i): [string, number, boolean] => [`aux${n}`, 0x4e + i, true]),
  ['fx1', 0x55, true],
  ['fx2', 0x56, true],
];

for (let n = 1; n <= NCH; n++) {
  const off = (n - 1) * CH_STRIDE;
  const p = (s: string) => `ch.${n}.${s}`;

  add({
    path: p('fader'), id: CH_BASE.fader + off, spec: levelSpec(p('fader')),
    toNeutral: (r) => faderToDb(r), toRaw: (v) => levelToRaw(num(v)),
  });
  add({
    path: p('mute'), id: CH_BASE.mute + off, spec: boolSpec(p('mute')),
    toNeutral: (r) => r === 0, toRaw: (v) => (v ? 0 : 1),
  });
  add({
    path: p('pan'), id: CH_BASE.pan + off,
    spec: { path: p('pan'), kind: 'pan', min: -100, max: 100, step: 1, unit: '' },
    toNeutral: (r) => r - 100, toRaw: (v) => clamp(Math.round(num(v)), -100, 100) + 100,
  });
  add({
    path: p('gain'), id: CH_BASE.gain + off,
    spec: { path: p('gain'), kind: 'gain', min: 0, max: 63, step: 1, unit: 'dB' },
    toNeutral: (r) => r, toRaw: (v) => clamp(Math.round(num(v)), 0, 63),
  });
  add({
    path: p('phantom'), id: CH_BASE.phantom + off, spec: boolSpec(p('phantom'), { confirm: true }),
    toNeutral: (r) => r !== 0, toRaw: (v) => (v ? 1 : 0),
  });
  add({
    path: p('hiz'), id: CH_BASE.hiz + off, spec: boolSpec(p('hiz')),
    toNeutral: (r) => r === 1, toRaw: (v) => (v ? 1 : 0),
  });
  add({
    path: p('phase'), id: CH_BASE.phase + off, spec: boolSpec(p('phase')),
    toNeutral: (r) => r === 0, toRaw: (v) => (v ? 0 : 1), // true = invertido
  });
  add({
    path: p('delay'), id: CH_BASE.delay + off,
    spec: { path: p('delay'), kind: 'time', min: 0, max: 40, step: 0.1, unit: 'ms' },
    toNeutral: (r) => r / 10, toRaw: (v) => clamp(Math.round(num(v) * 10), 0, 400),
  });

  for (const [dest, base, tentative] of SEND_DESTS_ID) {
    const id = base + off;
    const lp = `ch.${n}.send.${dest}.level`;
    const pp = `ch.${n}.send.${dest}.pre`;
    const t = tentative ? { tentative: true as const } : {};
    add({
      path: lp, id, spec: levelSpec(lp), ...t,
      toNeutral: (r) => faderToDb(sendDecode(r).level),
      toRaw: (v, cur = 0) => sendEncode(sendDecode(cur).pre, levelToRaw(num(v))),
    });
    add({
      path: pp, id, spec: boolSpec(pp), ...t,
      toNeutral: (r) => sendDecode(r).pre,
      toRaw: (v, cur = 0) => sendEncode(!!v, sendDecode(cur).level),
    });
  }
}

export const params: readonly ParamEntry[] = entries;
export const byPath: Map<string, ParamEntry> = new Map(entries.map((e) => [e.path, e]));
export const byId: Map<number, ParamEntry[]> = new Map();
for (const e of entries) {
  const l = byId.get(e.id);
  if (l) l.push(e);
  else byId.set(e.id, [e]);
}

export function capabilities(): MixerCapabilities {
  return {
    model: 'Duonn Axios 16E',
    channels: 16, aux: 8, fx: 2, dca: 4, muteGroups: 4, eqBands: 0,
    hasGate: false, hasComp: false, scenes: 0,
    params: entries.map((e) => e.spec),
  };
}
