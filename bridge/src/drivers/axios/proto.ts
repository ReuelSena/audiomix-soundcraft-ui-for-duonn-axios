// Protocolo binário da Duonn Axios 16E (WebSocket ws://axios16e:8088/)
// Frame: 0x80 | LEN | CMD | payload... | CRC16-MODBUS (big-endian)
// Ver contexto/06-protocolo-binario.md

export const CMD = {
  READ: 0x06,
  WRITE: 0x03,
  NOTIFY: 0x25,
  TICK: 0x2e,
  NAME_WRITE: 0x2f,
  SCENE_RECALL: 0x01,
  SCENE_RENAME: 0x10,
  SCENE_SAVE: 0x11,
  STATUS: 0x71,
} as const;

export function crc16modbus(buf: Uint8Array, end: number = buf.length): number {
  let c = 0xffff;
  for (let i = 0; i < end; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
  }
  return c;
}

export function encode(cmd: number, payload: ArrayLike<number> = []): Buffer {
  const p = Buffer.from(Array.from(payload));
  const f = Buffer.alloc(3 + p.length + 2);
  f[0] = 0x80;
  f[1] = 1 + p.length + 2;
  f[2] = cmd;
  p.copy(f, 3);
  const c = crc16modbus(f, f.length - 2);
  f[f.length - 2] = c >> 8;
  f[f.length - 1] = c & 0xff;
  return f;
}

const u16 = (v: number): number[] => [(v >> 8) & 0xff, v & 0xff];
export const read = (ids: number[]): Buffer => encode(CMD.READ, ids.flatMap(u16));
export const write = (id: number, value: number): Buffer => encode(CMD.WRITE, [...u16(id), ...u16(value)]);
export const HEARTBEAT: Buffer = read([0x0001]);

export interface IdValue {
  id: number;
  value: number;
}
export interface DecodedFrame {
  cmd: number;
  ok: boolean;
  len: number;
  raw: Buffer;
  /** READ cliente→mesa */
  ids?: number[];
  /** READ mesa→cliente, WRITE, NOTIFY */
  pairs?: IdValue[];
}

export function decode(frame: Uint8Array, fromClient = false): DecodedFrame {
  const f = Buffer.from(frame);
  const ok =
    f.length >= 5 && f[0] === 0x80 && f[1] === f.length - 2 && crc16modbus(f, f.length - 2) === f.readUInt16BE(f.length - 2);
  const cmd = f[2] ?? 0;
  const p = f.subarray(3, Math.max(3, f.length - 2));
  const out: DecodedFrame = { cmd, ok, len: f.length, raw: p };
  if (cmd === CMD.READ && fromClient) {
    out.ids = Array.from({ length: p.length >> 1 }, (_, i) => p.readUInt16BE(i * 2));
  } else if (cmd === CMD.READ || cmd === CMD.WRITE || cmd === CMD.NOTIFY) {
    out.pairs = Array.from({ length: p.length >> 2 }, (_, i) => ({
      id: p.readUInt16BE(i * 4),
      value: p.readUInt16BE(i * 4 + 2),
    }));
  }
  return out;
}

/** Meters: cada u16 carrega 2 níveis int8 em dB (0xb5 = -75 = piso). */
export const meterPair = (v: number): [number, number] => [((v >> 8) << 24) >> 24, ((v & 0xff) << 24) >> 24];

export const hex4 = (n: number): string => '0x' + n.toString(16).padStart(4, '0');

// ID(canal n [1..16], parâmetro) = BASE[param] + (n-1) * 62
export const CH_STRIDE = 62;
export const CH_BASE = {
  hiz: 0x40,
  phantom: 0x41,
  gain: 0x48,
  phase: 0x49,
  mute: 0x4a,
  pan: 0x4b,
  fader: 0x4c,
  send_aux1: 0x4d, // aux8 = 0x54; fx1/fx2 = 0x59/0x5a ; main L/R = 0x55/0x56 (confirmado)
  delay: 0x5c,
} as const;
export type ChParam = keyof typeof CH_BASE;

export const chId = (ch: number, param: ChParam): number => CH_BASE[param] + (ch - 1) * CH_STRIDE;
export const faderToDb = (v: number): number => (v === 0 ? -Infinity : (v - 1200) / 10);
export const dbToFader = (db: number): number => (db === -Infinity ? 0 : Math.round(1200 + db * 10));
/** Send: bit15 = PRE, bits 0..14 = nível (escala do fader). */
export const sendDecode = (v: number): { pre: boolean; level: number } => ({ pre: !!(v & 0x8000), level: v & 0x7fff });
export const sendEncode = (pre: boolean, level: number): number => (pre ? 0x8000 : 0) | (level & 0x7fff);

// ---- Nomes (cmd 0x2e): cliente `2e <idx>` → mesa `2e <idx> <texto latin-1>` (sem texto = vazio) ----
export const NAME_COUNT = 60;
export const nameReq = (idx: number): Buffer => encode(CMD.TICK, [idx]);
export function decodeName(payload: Uint8Array): { idx: number; text: string } | null {
  if (payload.length < 1) return null;
  return { idx: payload[0]!, text: Buffer.from(payload.subarray(1)).toString('latin1') };
}
/** idx 0–15 = CH1–16; idx 28–35 = AUX1–8 (AUX2 = 29 confirmado no HAR; o resto é hipótese). */
export function namePath(idx: number): string | null {
  if (idx >= 0 && idx <= 15) return `ch.${idx + 1}.name`;
  if (idx >= 28 && idx <= 35) return `aux.${idx - 27}.name`;
  return null;
}

/** Escrita de nome (cmd 0x2f, capturado no app web): `2f <idx> <texto latin-1>`; a mesa ecoa o frame. */
export const NAME_MAX = 16; // limite real não medido; app oficial usou 14 caracteres
export const nameWrite = (idx: number, text: string): Buffer =>
  encode(CMD.NAME_WRITE, [idx, ...Buffer.from(text.slice(0, NAME_MAX), 'latin1')]);
export function namePathToIdx(path: string): number | null {
  const m = /^(ch|aux)\.(\d+)\.name$/.exec(path);
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === 'ch') return n >= 1 && n <= 16 ? n - 1 : null;
  return n >= 1 && n <= 8 ? n + 27 : null;
}

// ---- Cenas (capturado no app web; a mesa ecoa o frame) ----
export const sceneRecall = (n: number): Buffer => encode(CMD.SCENE_RECALL, [n]);
export const sceneSave = (n: number): Buffer => encode(CMD.SCENE_SAVE, [n]);
export const sceneRename = (n: number, name: string): Buffer => encode(CMD.SCENE_RENAME, [n, ...Buffer.from(name.slice(0, 16), 'latin1')]);
