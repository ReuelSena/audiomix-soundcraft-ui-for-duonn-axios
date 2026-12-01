// Tabela de parâmetros confirmados: caminho neutro ⇄ ID Axios, com conversores.
import { CH_COLORS, SCENE_COUNT, type MixerCapabilities, type ParamSpec, type ParamValue } from '@axm/shared';
import { CH_BASE, CH_STRIDE, dbToFader, faderToDb, sendDecode, sendEncode } from './proto.ts';

export interface ParamEntry {
  path: string;
  id: number;
  spec: ParamSpec;
  /** Mapeamento por hipótese, ainda não confirmado na mesa. */
  tentative?: boolean;
  /** IDs extras gravados junto com o principal (ex.: solo = 0x57+0x58, Main L+R). */
  alsoWrite?: number[];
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

const withGroup = (s: ParamSpec, group: string): ParamSpec => ({ ...s, group });
const hz10 = (r: number) => (r & 0x7fff) / 10; // décimos de Hz (bit15 = modo)
const toHz10 = (hz: number) => 0x8000 | clamp(Math.round(hz * 10), 0, 0x7fff);
const t = (b: boolean) => (b ? { tentative: true as const } : {});

/** Enum: código cru ⇄ rótulo. Código desconhecido vira "#código". */
function addEnum(path: string, id: number, codes: [string, number][], group: string, tentative = false) {
  add({
    path, id, ...t(tentative),
    spec: withGroup({ path, kind: 'enum', options: codes.map((c) => c[0]) }, group),
    toNeutral: (r) => codes.find((c) => c[1] === r)?.[0] ?? `#${r}`,
    toRaw: (v) => codes.find((c) => c[0] === v)?.[1] ?? Number(String(v).replace('#', '')),
  });
}
function addBool(
  path: string, id: number, on: (r: number) => boolean, toRaw: (b: boolean, cur: number) => number,
  group: string, tentative = false, extra: Partial<ParamEntry> = {},
) {
  add({
    path, id, ...t(tentative), ...extra,
    spec: withGroup(boolSpec(path), group), toNeutral: on, toRaw: (v, cur = 0) => toRaw(!!v, cur),
  });
}
function addLevel(path: string, id: number, group: string, tentative = false, extra: Partial<ParamEntry> = {}, maxDb = 10) {
  add({
    path, id, ...t(tentative), ...extra,
    spec: withGroup({ ...levelSpec(path), max: maxDb }, group), toNeutral: (r) => faderToDb(r), toRaw: (v) => levelToRaw(Math.min(maxDb, num(v))),
  });
}
/** Escala linear: neutro = (raw − off)/div. */
function addLinear(path: string, id: number, spec: Omit<ParamSpec, 'path'>, group: string, div: number, off = 0, tentative = false) {
  add({
    path, id, ...t(tentative),
    spec: withGroup({ path, ...spec }, group),
    toNeutral: (r) => (r - off) / div,
    toRaw: (v) => clamp(Math.round(num(v) * div + off), 0, 0xffff),
  });
}
/** Bit do canal n numa máscara (bit0 = CH1). */
const maskBool = (path: string, id: number, n: number, tentative: boolean) =>
  addBool(path, id, (r) => (r & (1 << (n - 1))) !== 0, (b, cur) => (b ? cur | (1 << (n - 1)) : cur & ~(1 << (n - 1))), 'assign', tentative);

const HP_CODES: [string, number][] = [['BW12', 10], ['BW24', 20], ['BESSEL24', 22], ['LR24', 24]];
const LP_CODES: [string, number][] = [['BW12', 9], ['BW24', 21], ['BESSEL24', 23], ['LR24', 25]];
const FX_TYPES = ['REVERB HALL', 'REVERB ROOM', 'REVERB PLATE', 'REVERB VOCAL1', 'REVERB VOCAL2', 'VOCAL ECHO1',
  'VOCAL ECHO2', 'DELAY1', 'DELAY2', 'MOD.DELAY', 'REVERB GATE', 'PITCH CHANGE', 'CHORUS', 'PHASER', 'FLANGE', 'TREMOLO'];

const SEND_DESTS_ID: [string, number, boolean][] = [
  ['aux1', 0x4d, false],
  ...[2, 3, 4, 5, 6, 7, 8].map((n, i): [string, number, boolean] => [`aux${n}`, 0x4e + i, true]),
  ['fx1', 0x59, true],
  ['fx2', 0x5a, true],
];

/** Paleta de cores de canal da Axios: índice cru 1..12 (ordem de leitura do seletor); 0 = sem cor (CLR). */
export { CH_COLORS };
const hexRgb = (h: string): [number, number, number] => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) as [number, number, number];
export function colorToRaw(v: ParamValue): number {
  if (typeof v === 'number') return clamp(Math.round(v), 0, 12);
  const s = String(v).toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(s) || s === CH_COLORS[0]) return 0;
  const [r, g, b] = hexRgb(s);
  let best = 1, bd = Infinity;
  for (let k = 1; k < CH_COLORS.length; k++) {
    const [r2, g2, b2] = hexRgb(CH_COLORS[k]!);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bd) { bd = d; best = k; }
  }
  return best;
}
const COLOR_BASE = 0x0c96; // + (n−1), stride 1 (capturado no app web)

for (let n = 1; n <= NCH; n++) {
  add({
    path: `ch.${n}.color`, id: COLOR_BASE + (n - 1), spec: { path: `ch.${n}.color`, kind: 'text', group: 'channel' },
    toNeutral: (r) => CH_COLORS[r] ?? CH_COLORS[0]!, toRaw: colorToRaw,
  });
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

  // ---- Solo (par 0x57/0x58: 1200 = ligado, 0 = desligado) ----
  addBool(p('solo'), 0x57 + off, (r) => r !== 0, (b) => (b ? 1200 : 0), 'input', true, { alsoWrite: [0x58 + off] });

  // ---- Send ao Main L/R (só nível; PRE não confirmado) ----
  addLevel(p('send.mainl.level'), 0x55 + off, 'send', true);
  addLevel(p('send.mainr.level'), 0x56 + off, 'send', true);

  // ---- Gate (0x42..0x47) ----
  const g = (s: string) => p(`gate.${s}`);
  addBool(g('on'), 0x42 + off, (r) => r === 1, (b) => (b ? 1 : 0), 'gate');
  add({
    path: g('threshold'), id: 0x43 + off,
    spec: withGroup({ path: g('threshold'), kind: 'level', min: -80, max: 0, step: 1, unit: 'dB' }, 'gate'),
    toNeutral: (r) => -r, toRaw: (v) => clamp(Math.round(-num(v)), 0, 80),
  });
  addLinear(g('attack'), 0x45 + off, { kind: 'time', min: 0, max: 1000, step: 1, unit: 'ms' }, 'gate', 1);
  addLinear(g('decay'), 0x46 + off, { kind: 'ratio', min: 1, max: 64, step: 1, unit: '' }, 'gate', 1, 0, true); // multiplicador "xN"
  addLinear(g('hold'), 0x47 + off, { kind: 'time', min: 0, max: 2000, step: 1, unit: 'ms' }, 'gate', 1);

  // ---- Comp (0x5d..0x63) ----
  const c = (s: string) => p(`comp.${s}`);
  addBool(c('on'), 0x5d + off, (r) => r === 1, (b) => (b ? 1 : 0), 'comp');
  addLinear(c('ratio'), 0x5e + off, { kind: 'ratio', min: 1, max: 100, step: 0.1, unit: ':1' }, 'comp', 100);
  addLinear(c('attack'), 0x5f + off, { kind: 'time', min: 0.1, max: 3000, step: 0.1, unit: 'ms' }, 'comp', 10);
  addLinear(c('release'), 0x60 + off, { kind: 'time', min: 1, max: 5000, step: 1, unit: 'ms' }, 'comp', 10);
  add({
    path: c('threshold'), id: 0x61 + off,
    spec: withGroup({ path: c('threshold'), kind: 'level', min: -80, max: 0, step: 0.1, unit: 'dB' }, 'comp'),
    toNeutral: (r) => -((r & 0x7fff) / 10),
    toRaw: (v) => { const x = clamp(Math.round(-num(v) * 10), 0, 0x7fff); return x === 0 ? 0 : 0x8000 | x; },
  });
  addLinear(c('gain'), 0x63 + off, { kind: 'gain', min: 0, max: 30, step: 0.1, unit: 'dB' }, 'comp', 10, 1200);

  // ---- EQ (0x64..0x79) ----
  addBool(p('eq.on'), 0x64 + off, (r) => r === 1, (b) => (b ? 1 : 0), 'eq'); // 0 = BYPASS
  const e = (s: string) => p(`eq.${s}`);
  addEnum(e('hp.type'), 0x66 + off, HP_CODES, 'eq');
  add({
    path: e('hp.freq'), id: 0x67 + off,
    spec: withGroup({ path: e('hp.freq'), kind: 'freq', min: 19.6, max: 600, step: 0.1, unit: 'Hz' }, 'eq'),
    toNeutral: hz10, toRaw: (v) => toHz10(num(v)),
  });
  addEnum(e('lp.type'), 0x68 + off, LP_CODES, 'eq');
  addLinear(e('lp.freq'), 0x69 + off, { kind: 'freq', min: 1000, max: 20600, step: 10, unit: 'Hz' }, 'eq', 1);
  const bands: [string, number][] = [['low', 0x6a], ['lmid', 0x6e], ['hmid', 0x72], ['high', 0x76]];
  for (const [b, base] of bands) {
    if (b === 'low') {
      add({
        path: e('low.freq'), id: base + 1 + off,
        spec: withGroup({ path: e('low.freq'), kind: 'freq', min: 20, max: 20000, step: 0.1, unit: 'Hz' }, 'eq'),
        toNeutral: hz10, toRaw: (v) => toHz10(num(v)),
      });
    } else {
      addLinear(e(`${b}.freq`), base + 1 + off, { kind: 'freq', min: 20, max: 20000, step: 1, unit: 'Hz' }, 'eq', 1);
    }
    addLinear(e(`${b}.gain`), base + 2 + off, { kind: 'gain', min: -15, max: 15, step: 0.1, unit: 'dB' }, 'eq', 10, 500);
    addLinear(e(`${b}.q`), base + 3 + off, { kind: 'q', min: 0.1, max: 10, step: 0.01, unit: '' }, 'eq', 100);
  }

  // ---- Atribuição a DCA / mute groups (máscara; só CH1→DCA1-2/MG1-2 confirmado) ----
  for (let k = 1; k <= 4; k++) {
    maskBool(p(`dca.${k}`), 0x0bcf + 9 * (k - 1), n, n > 2 || k > 2);
    maskBool(p(`mgrp.${k}`), 0x0bf2 + 5 * (k - 1), n, n > 2 || k > 2);
  }

  for (const [dest, base, tentative] of SEND_DESTS_ID) {
    const id = base + off;
    const lp = `ch.${n}.send.${dest}.level`;
    // Send da mesa vai só até 0 dB (confirmado na tela oficial).
    const sendSpec: ParamSpec = { ...levelSpec(lp), max: 0 };
    const pp = `ch.${n}.send.${dest}.pre`;
    const t = tentative ? { tentative: true as const } : {};
    add({
      path: lp, id, spec: sendSpec, ...t,
      toNeutral: (r) => faderToDb(sendDecode(r).level),
      toRaw: (v, cur = 0) => sendEncode(sendDecode(cur).pre, levelToRaw(Math.min(0, num(v)))),
    });
    add({
      path: pp, id, spec: boolSpec(pp), ...t,
      toNeutral: (r) => sendDecode(r).pre,
      toRaw: (v, cur = 0) => sendEncode(!!v, sendDecode(cur).level),
    });
  }
}

// ---- AUX masters (stride 109): fader, mute = fader+2 ----
for (let a = 1; a <= 8; a++) {
  const f = 0x68c + (a - 1) * 109;
  addLevel(`aux.${a}.fader`, f, 'aux', a > 2, {}, 0); // master vai só até 0 dB (tela oficial)
  addBool(`aux.${a}.mute`, f + 2, (r) => r === 0, (b) => (b ? 0 : 1), 'aux', a > 2);
}

// ---- Main: L=0x9f4, R=0xa61 (+109); main.fader/mute = L e gravam também R ----
addLevel('main.l.fader', 0x9f4, 'main');
addLevel('main.r.fader', 0xa61, 'main');
addLevel('main.fader', 0x9f4, 'main', false, { alsoWrite: [0xa61] });
addBool('main.l.mute', 0x9f6, (r) => r === 0, (b) => (b ? 0 : 1), 'main');
addBool('main.r.mute', 0xa63, (r) => r === 0, (b) => (b ? 0 : 1), 'main');
addBool('main.mute', 0x9f6, (r) => r === 0, (b) => (b ? 0 : 1), 'main', false, { alsoWrite: [0xa63] });
// Link de canais (CH1&2, CH3&4…): máscara de pares em 0xbef, bit k-1 = par k (confirmado k=1,2). Pan (0/200) o cliente ajusta.
for (let k = 1; k <= 8; k++) {
  addBool(`link.${k}`, 0xbef, (r) => (r & (1 << (k - 1))) !== 0, (b, cur) => (b ? cur | (1 << (k - 1)) : cur & ~(1 << (k - 1))), 'input', k > 2);
}
addBool('main.link', 0xbf0, (r) => r !== 0, (b) => (b ? 16 : 0), 'main');

// ---- DCA (stride 9): ON = fader−1 (sem mute próprio; mute = !on) ----
for (let d = 1; d <= 4; d++) {
  const f = 0xbcc + 9 * (d - 1);
  addLevel(`dca.${d}.fader`, f, 'dca', d > 2);
  addBool(`dca.${d}.on`, f - 1, (r) => r === 1, (b) => (b ? 1 : 0), 'dca', d > 2);
  addBool(`dca.${d}.mute`, f - 1, (r) => r !== 1, (b) => (b ? 0 : 1), 'dca', d > 2);
}

// ---- Mute groups (stride 5): estado 0xbf1 (1 = mutado) ----
for (let m = 1; m <= 4; m++) {
  addBool(`mgrp.${m}.mute`, 0xbf1 + 5 * (m - 1), (r) => r !== 0, (b) => (b ? 1 : 0), 'mgrp', m > 2);
}

// ---- FX (stride 45): retorno fader / mute (fader+1) / tipo ----
for (let x = 1; x <= 2; x++) {
  const f = 0xb53 + 45 * (x - 1);
  addLevel(`fx.${x}.fader`, f, 'fx', x === 2, {}, 0);
  addBool(`fx.${x}.mute`, f + 1, (r) => r === 0, (b) => (b ? 0 : 1), 'fx', x === 2);
  addEnum(`fx.${x}.type`, 0xb7b + 45 * (x - 1), FX_TYPES.map((n, i): [string, number] => [n, i + 1]), 'fx', x === 2);
  // Dois parâmetros por efeito (0xb7c/0xb7d + stride); o significado/escala depende do tipo: ver FX_PARAMS em shared.
  for (const k of [1, 2]) {
    addLinear(`fx.${x}.p${k}`, 0xb7b + 45 * (x - 1) + k, { kind: 'ratio', min: 0, max: 255, step: 1, unit: '' }, 'fx', 1, 0, true);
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
    channels: 16, aux: 8, fx: 2, dca: 4, muteGroups: 4, eqBands: 4,
    hasGate: true, hasComp: true, scenes: SCENE_COUNT,
    // Nomes não são registradores (cmd 2e/2f): specs virtuais, tratados em AxiosDriver.set().
    params: [
      ...entries.map((e) => e.spec),
      ...Array.from({ length: NCH }, (_, i): ParamSpec => ({ path: `ch.${i + 1}.name`, kind: 'text', group: 'channel' })),
      ...Array.from({ length: 8 }, (_, i): ParamSpec => ({ path: `aux.${i + 1}.name`, kind: 'text', group: 'aux' })),
    ],
  };
}
