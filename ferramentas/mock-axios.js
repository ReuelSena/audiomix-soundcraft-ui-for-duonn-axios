#!/usr/bin/env node
// mock-axios.js — mesa Axios FALSA para testar as ferramentas sem a mesa real.
// USO: node ferramentas/mock-axios.js [--port 8088] [--intervalo 2000]
//   - Aceita o handshake WebSocket, tabela de 4096 IDs, responde READ com pares.
//   - A cada --intervalo ms muda um controle (alguns com NOTIFY, outros SEM NOTIFY).
//   - Derruba a 1ª conexão uma vez (após ~6 s) para testar reconexão.
//   - Fecha clientes sem heartbeat (READ [0x0001]) por mais de 7 s.
//   - Linhas digitadas no stdin: "<id> <valor>" muda um ID na hora (com NOTIFY).
//   - Se receber WRITE (0x03), avisa em vermelho (as ferramentas nunca devem enviar).

const http = require('http');
const crypto = require('crypto');
const P = require('./axios-proto');

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const PORT = Number(arg('--port')) || 8088;
const EVERY = Number(arg('--intervalo')) || 2000;
const SIZE = 4096;
const table = new Uint16Array(SIZE);
Object.entries({ 0x004c: 983, 0x004a: 0, 0x004b: 100, 0x0048: 27, 0x008a: 1200, 0x0049: 1, 0x0041: 0, 0x0088: 1 }).forEach(([k, v]) => { table[k] = v; });
for (let i = 0x0cda; i <= 0x0ce7 && i < SIZE; i++) table[i] = i & 7;
for (let i = 0x100; i < 0x200; i++) table[i] = (i * 7) & 0xff;

const clients = new Set();
let droppedOnce = false, writes = 0;
const log = (s) => console.log(`[mock ${new Date().toISOString().slice(11, 19)}] ${s}`);

function wsSend(sock, payload) {
  const n = payload.length;
  const head = n < 126 ? Buffer.from([0x82, n]) : Buffer.from([0x82, 126, n >> 8, n & 255]);
  if (!sock.destroyed) sock.write(Buffer.concat([head, payload]));
}
const broadcast = (f) => clients.forEach((c) => wsSend(c.sock, f));

function onClientFrame(c, m) {
  const d = P.decode(m, true);
  if (!d.ok) return log('frame com CRC inválido');
  if (d.cmd === P.CMD.WRITE) { writes++; log('!!! RECEBI WRITE (0x03) — ferramenta não deveria enviar'); return; }
  if (d.cmd === P.CMD.READ) {
    if (d.ids.length === 1 && d.ids[0] === 1) c.lastHb = Date.now();
    const p = [];
    for (const id of d.ids) {
      let v = id < SIZE ? table[id] : 0;
      if (id >= 2 && id <= 9) v = ((0xb5 + (Math.random() * 30 | 0)) << 8) | 0xb5; // meters ruidosos
      p.push(id >> 8, id & 255, v >> 8, v & 255);
    }
    wsSend(c.sock, P.encode(P.CMD.READ, p));
  }
}

const server = http.createServer((q, s) => { s.writeHead(426); s.end('use WebSocket'); });
server.on('upgrade', (req, sock) => {
  if (req.headers.host !== `axios16e:${PORT}` && req.headers.host !== 'axios16e:8088') log('aviso: Host inesperado ' + req.headers.host);
  if (req.headers.origin !== 'http://axios16e') log('aviso: Origin inesperado ' + req.headers.origin);
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const c = { sock, lastHb: Date.now(), t: Date.now() }; clients.add(c);
  log(`cliente conectado (${clients.size})`);
  let buf = Buffer.alloc(0);
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15, masked = !!(buf[1] & 0x80); let n = buf[1] & 0x7f, off = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); off = 4; }
      if (buf.length < off + (masked ? 4 : 0) + n) return;
      const mask = masked ? buf.subarray(off, off + 4) : null; off += masked ? 4 : 0;
      const p = Buffer.from(buf.subarray(off, off + n)); buf = buf.subarray(off + n);
      if (mask) for (let i = 0; i < p.length; i++) p[i] ^= mask[i & 3];
      if (op === 8) return sock.end();
      if (op === 2) onClientFrame(c, p);
    }
  });
  sock.on('error', () => {});
  sock.on('close', () => { clients.delete(c); log(`cliente saiu (${clients.size})`); });
});

// watchdog de heartbeat + queda única
setInterval(() => {
  for (const c of clients) {
    if (Date.now() - c.lastHb > 7000) { log('sem heartbeat >7 s: fechando cliente'); c.sock.destroy(); }
    else if (!droppedOnce && Date.now() - c.t > 6000) { droppedOnce = true; log('simulando queda de conexão'); c.sock.destroy(); }
  }
}, 500);

// mudanças roteirizadas: [id, valor, notificar?]
const script = [[0x004c, 1200, true], [0x0089, 7, false], [0x004a, 1, true], [0x0120, 42, false], [0x0050, 33, false], [0x0cdd, 5, true]];
let si = 0;
function change(id, v, notify) {
  table[id] = v; log(`mudou ${P.hex4(id)} = ${v}${notify ? ' (com NOTIFY)' : ' (SEM NOTIFY)'}`);
  if (notify) { const f = P.encode(P.CMD.NOTIFY, [id >> 8, id & 255, v >> 8, v & 255]); for (let i = 0; i < 3; i++) broadcast(f); }
}
setInterval(() => { const [id, v, nt] = script[si % script.length]; si++; change(id, v + (si > script.length ? si : 0), nt); }, EVERY);

// frames de outros tipos (0x71 status alternando + 0x2e tick) para testar o log do mapear
let st = 0;
setInterval(() => { st++; broadcast(P.encode(0x71, st % 2 ? [0, 6, 1, 0x1f, 0, 0, 0, 0, 0, 0, 0, 2, 8] : [0x80, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])); if (st % 5 === 0) broadcast(P.encode(0x2e, [st])); }, 500);

process.stdin.setEncoding('utf8');
process.stdin.on('data', (t) => t.split(/\r?\n/).forEach((l) => {
  const m = l.trim().split(/\s+/); if (m.length === 2 && !isNaN(Number(m[0]))) change(Number(m[0]), Number(m[1]), true);
}));
process.on('SIGINT', () => { log(`encerrando. WRITEs recebidos: ${writes}`); process.exit(0); });
server.listen(PORT, () => log(`mesa falsa em ws://127.0.0.1:${PORT}/ (mude controles a cada ${EVERY} ms)`));
