// axios-proto.js — protocolo binário da Duonn Axios 16E (WebSocket ws://axios16e:8088/)
// Frame: 0x80 | LEN | CMD | payload... | CRC16-MODBUS (big-endian: hi, lo)
//   LEN = nº de bytes após o byte LEN (CMD + payload + 2 de CRC)
//   CRC calculado sobre o frame inteiro desde 0x80 até o fim do payload.
// Ver contexto/06-protocolo-binario.md

const CMD = {
  READ: 0x06,      // cliente: lista de IDs (u16)  | mesa: pares ID(u16)+valor(u16)
  WRITE: 0x03,     // ID(u16) + valor(u16); a mesa ecoa o mesmo frame
  NOTIFY: 0x25,    // mesa -> outros clientes: ID(u16) + valor(u16) mudou
  TICK: 0x2e,      // 1 byte contador (heartbeat/sync)
  STATUS: 0x71,    // 13 bytes de status
};

function crc16modbus(buf, end = buf.length) {
  let c = 0xffff;
  for (let i = 0; i < end; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xa001 : c >>> 1;
  }
  return c;
}

function encode(cmd, payload = []) {
  const p = Buffer.from(payload);
  const f = Buffer.alloc(3 + p.length + 2);
  f[0] = 0x80; f[1] = 1 + p.length + 2; f[2] = cmd; p.copy(f, 3);
  const c = crc16modbus(f, f.length - 2);
  f[f.length - 2] = c >> 8; f[f.length - 1] = c & 0xff;
  return f;
}

const u16 = (v) => [(v >> 8) & 0xff, v & 0xff];
const read = (ids) => encode(CMD.READ, ids.flatMap(u16));
const write = (id, value) => encode(CMD.WRITE, [...u16(id), ...u16(value)]);
const HEARTBEAT = read([0x0001]); // o cliente oficial envia isso continuamente

// Decodifica um frame. Retorna {cmd, ok, pairs?/ids?/raw}
function decode(f, fromClient = false) {
  f = Buffer.from(f);
  const ok = f.length >= 5 && f[0] === 0x80 && f[1] === f.length - 2 &&
    crc16modbus(f, f.length - 2) === f.readUInt16BE(f.length - 2);
  const cmd = f[2], p = f.subarray(3, f.length - 2);
  const out = { cmd, ok, len: f.length, raw: p };
  if (cmd === CMD.READ && fromClient) out.ids = [...Array(p.length >> 1)].map((_, i) => p.readUInt16BE(i * 2));
  else if (cmd === CMD.READ || cmd === CMD.WRITE || cmd === CMD.NOTIFY)
    out.pairs = [...Array(p.length >> 2)].map((_, i) => ({ id: p.readUInt16BE(i * 4), value: p.readUInt16BE(i * 4 + 2) }));
  return out;
}

// Meters: cada valor u16 carrega 2 níveis int8 em dB (0xb5 = -75 = piso)
const meterPair = (v) => [((v >> 8) << 24) >> 24, ((v & 0xff) << 24) >> 24];

const hex4 = (n) => '0x' + n.toString(16).padStart(4, '0');
module.exports = { CMD, crc16modbus, encode, decode, read, write, HEARTBEAT, meterPair, hex4 };

// ---- Mapa de IDs por canal (confirmado em CH1 e CH2; stride = 62 IDs por canal) ----
// ID(canal n [1..16], parâmetro) = BASE[param] + (n-1) * 62
const CH_STRIDE = 62;
const CH_BASE = {
  gain: 0x48,      // dB direto (27 = 27 dB)
  hiz: 0x40,       // 0/1 (clique deu 1; provável 1 = ligado)
  phantom: 0x41,   // 48V 0/1
  phase: 0x49,     // 0 = invertido ("-"), 1 = normal ("+")  (confirmado pelo usuário)
  mute: 0x4a,      // 0 = MUTADO, 1 = ativo
  pan: 0x4b,       // 0..200 (esq..dir)
  fader: 0x4c,     // 1200 + 10*dB (0 = -inf, 1300 = +10 dB)
  send_aux1: 0x4d, // ..aux8 = 0x54 ; fx1/fx2 = 0x59/0x5a ; main L/R = 0x55/0x56 (confirmado)
  delay: 0x5c,     // 0..400 (fim de curso = 400; unidade provável 0,1 ms => 40,0 ms; confirmar)
};
const chId = (ch, param) => CH_BASE[param] + (ch - 1) * CH_STRIDE;
const faderToDb = (v) => (v === 0 ? -Infinity : (v - 1200) / 10);
const dbToFader = (db) => (db === -Infinity ? 0 : Math.round(1200 + db * 10));
// Send: bit15 = PRE, bits 0..14 = nível (mesma escala do fader)
const sendDecode = (v) => ({ pre: !!(v & 0x8000), level: v & 0x7fff });
const sendEncode = (pre, level) => (pre ? 0x8000 : 0) | (level & 0x7fff);
Object.assign(module.exports, { CH_STRIDE, CH_BASE, chId, faderToDb, dbToFader, sendDecode, sendEncode });
