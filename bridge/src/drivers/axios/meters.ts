// Meters da Axios 16E: IDs pollados e mapeamento (por hipótese) para fontes neutras.
import { hex4, meterPair } from './proto.ts';

/** IDs pedidos pelo cliente oficial a cada ~70 ms (16 IDs, cada u16 = 2 níveis int8 em dB). */
export const METER_IDS: readonly number[] = [
  0x0002, 0x0003, 0x0004, 0x0005, 0x0006, 0x0007, 0x0008, 0x0009,
  0x000e, 0x0029, 0x002a, 0x002b, 0x002c, 0x002d, 0x002e, 0x002f,
];
export const METER_ID_SET: ReadonlySet<number> = new Set(METER_IDS);
export const METER_FLOOR = -75;

const norm = (db: number): number => (db < METER_FLOOR ? METER_FLOOR : db);

/** Chaves cruas: raw.0x0002.hi / raw.0x0002.lo (byte alto / baixo). */
export function rawMeterLevels(id: number, value: number): Record<string, number> {
  const [hi, lo] = meterPair(value);
  const k = `raw.${hex4(id)}`;
  return { [`${k}.hi`]: norm(hi), [`${k}.lo`]: norm(lo) };
}

/**
 * HIPÓTESE (não confirmada na mesa real): 0x0002..0x0009, byte alto depois byte baixo,
 * = ch.1..ch.16 em ordem. Único lugar a mudar quando o mapa real for medido.
 * Recebe os níveis crus (chaves raw.*) e devolve chaves neutras ("ch.<n>").
 */
export function meterMap(raw: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < 8; i++) {
    const k = `raw.${hex4(0x0002 + i)}`;
    const hi = raw[`${k}.hi`], lo = raw[`${k}.lo`];
    if (hi !== undefined) out[`ch.${i * 2 + 1}`] = hi;
    if (lo !== undefined) out[`ch.${i * 2 + 2}`] = lo;
  }
  // DIGI (confirmado: só o DIGI modulou no VU do app e no ID 0x000e, L=byte alto, R=baixo).
  const d = 'raw.' + hex4(0x000e);
  if (raw[`${d}.hi`] !== undefined) out['digi.l'] = raw[`${d}.hi`]!;
  if (raw[`${d}.lo`] !== undefined) out['digi.r'] = raw[`${d}.lo`]!;
  // Main L/R CONFIRMADO em 0x002f (com música no Main, mesmo mutado; 0x001b e 0x0028 repetem o mesmo nível).
  const m = 'raw.' + hex4(0x002f);
  if (raw[`${m}.hi`] !== undefined) out['main.l'] = raw[`${m}.hi`]!;
  if (raw[`${m}.lo`] !== undefined) out['main.r'] = raw[`${m}.lo`]!;
  // HIPÓTESE (ordem do VU da tela: FX1 FX2 A1..A8): 0x0029..0x002d, byte alto depois baixo.
  const names = ['fx.1', 'fx.2', ...Array.from({ length: 8 }, (_, i) => `aux.${i + 1}`)];
  names.forEach((nm, i) => {
    const k = `raw.${hex4(0x0029 + (i >> 1))}.${i % 2 ? 'lo' : 'hi'}`;
    if (raw[k] !== undefined) out[nm] = raw[k]!;
  });
  return out;
}
