// ws-client.js — cliente WebSocket cru (net + framing manual) para a Axios 16E.
// Compartilhado por mapear-axios.js e dump-axios.js.
// - Handshake com Host: axios16e:<porta> e Origin: http://axios16e
// - IP: --ip > DNS "axios16e" > 172.14.52.1
// - Heartbeat READ [0x0001] a cada 300 ms; reconecta sozinho.
// - SÓ LEITURA: send() LANÇA ERRO se o frame for WRITE (0x03).

const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const P = require('./axios-proto');

const HOST = 'axios16e', DEFAULT_PORT = 8088, FALLBACK_IP = '172.14.52.1';

function assertReadOnly(frame) {
  const f = Buffer.from(frame);
  if (f.length >= 3 && f[0] === 0x80 && f[2] === P.CMD.WRITE)
    throw new Error('BLOQUEADO: tentativa de enviar WRITE (0x03). Estas ferramentas são somente leitura.');
}

// opts: {ip, port, heartbeatMs, reconnectMs, onFrame(buf), onLog(msg), onUp(n), onDown(), noHeartbeat}
function createClient(opts = {}) {
  const port = opts.port || DEFAULT_PORT;
  const heartbeatMs = opts.heartbeatMs || 300, reconnectMs = opts.reconnectMs || 1500;
  const log = opts.onLog || (() => {});
  let sock = null, hb = null, up = false, quitting = false, connects = 0, connectedAt = 0;

  function rawSend(payload, op = 0x2) {
    if (!sock || sock.destroyed || !sock.writable || !up) return false;
    const mask = crypto.randomBytes(4), n = payload.length;
    const head = n < 126 ? Buffer.from([0x80 | op, 0x80 | n]) : Buffer.from([0x80 | op, 0xfe, n >> 8, n & 255]);
    const body = Buffer.alloc(n);
    for (let i = 0; i < n; i++) body[i] = payload[i] ^ mask[i % 4];
    sock.write(Buffer.concat([head, mask, body]));
    return true;
  }
  function send(frame) { assertReadOnly(frame); return rawSend(Buffer.from(frame)); }

  async function resolveIp() {
    if (opts.ip) return opts.ip;
    try { return (await dns.lookup(HOST, { family: 4 })).address; } catch { return FALLBACK_IP; }
  }

  async function connect() {
    if (quitting) return;
    const ip = await resolveIp();
    log(`Conectando ws://${HOST}:${port}/ via ${ip} ...`);
    const s = sock = net.connect(port, ip);
    s.setNoDelay(true);
    let buf = Buffer.alloc(0), handshaked = false;
    s.on('connect', () => s.write(`GET / HTTP/1.1\r\nHost: ${HOST}:${port}\r\nOrigin: http://${HOST}\r\n` +
      `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
    s.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (!handshaked) {
        const i = buf.indexOf('\r\n\r\n'); if (i < 0) return;
        const head = buf.subarray(0, i).toString(); buf = buf.subarray(i + 4);
        if (!/^HTTP\/1\.1 101/.test(head)) { log('Handshake recusado: ' + head.split('\r\n')[0]); s.destroy(); return; }
        handshaked = true; up = true; connects++; connectedAt = Date.now();
        if (!opts.noHeartbeat) { rawSend(P.HEARTBEAT); hb = setInterval(() => rawSend(P.HEARTBEAT), heartbeatMs); }
        if (opts.onUp) opts.onUp(connects);
      }
      while (buf.length >= 2) {
        const op = buf[0] & 0x0f; let n = buf[1] & 0x7f, off = 2;
        if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); off = 4; }
        else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + n) return;
        const p = buf.subarray(off, off + n); buf = buf.subarray(off + n);
        if (op === 0x9) rawSend(p, 0xA);
        else if (op === 0x8) log('Mesa enviou close.');
        else if (op === 0x2 && opts.onFrame) opts.onFrame(p);
      }
    });
    s.on('error', (e) => log('ERRO socket: ' + e.message));
    s.on('close', () => {
      clearInterval(hb); hb = null;
      const was = up; up = false;
      if (was) { log(`Conexão caiu após ${((Date.now() - connectedAt) / 1000).toFixed(1)} s.`); if (opts.onDown) opts.onDown(); }
      if (!quitting) { log(`Reconectando em ${reconnectMs / 1000} s...`); setTimeout(connect, reconnectMs); }
    });
  }

  return {
    start: connect,
    send,
    isUp: () => up,
    connects: () => connects,
    stop() { quitting = true; clearInterval(hb); if (sock) { try { sock.end(); } catch {} } },
  };
}

module.exports = { createClient, assertReadOnly, HOST, DEFAULT_PORT, FALLBACK_IP };
