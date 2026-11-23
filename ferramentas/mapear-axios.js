#!/usr/bin/env node
// mapear-axios.js — descobre o que cada ID controla. Rodar no PC conectado à mesa.
// Funciona como um 2º cliente: mantém a conexão viva (lê ID 0x0001 a cada 300 ms, igual ao app oficial)
// e mostra AO VIVO toda mudança que a mesa anuncia quando você mexe no app oficial
// (em outro aparelho, ex. celular, ou em outra aba do navegador).
// Se a conexão cair, reconecta sozinho (mantém o rótulo atual).
// SÓ LEITURA: nunca envia escrita (CMD 0x03).
//
// Uso:  node ferramentas/mapear-axios.js [--ip 172.14.52.1]
// Digite um rótulo + Enter ANTES de mexer (ex: "ch1 fader"). Digite "sair" para terminar.
// Saída: captura/mapa-<data>/eventos.txt e mapa.json (rótulo -> IDs vistos)

const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const P = require('./axios-proto');

const HOST = 'axios16e', PORT = 8088, FALLBACK_IP = '172.14.52.1';
const HEARTBEAT_MS = 300, RECONNECT_MS = 1500;
const argIp = (() => { const i = process.argv.indexOf('--ip'); return i > 0 ? process.argv[i + 1] : null; })();
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const OUT = path.join(__dirname, '..', 'captura', 'mapa-' + stamp);
fs.mkdirSync(OUT, { recursive: true });
const ev = fs.createWriteStream(path.join(OUT, 'eventos.txt'));
const t0 = Date.now(); const ts = () => ((Date.now() - t0) / 1000).toFixed(2);
const say = (s) => { console.log(s); ev.write(`${ts()} ${s}\n`); };

let label = '(sem rótulo)', quitting = false, sock = null, hb = null, connects = 0, connectedAt = 0;
const mapa = {}, lastVal = new Map();

function frameOut(payload, op = 0x2) { // frame WS do cliente (mascarado)
  if (!sock || sock.destroyed || !sock.writable) return;
  const mask = crypto.randomBytes(4), n = payload.length;
  const head = n < 126 ? Buffer.from([0x80 | op, 0x80 | n]) : Buffer.from([0x80 | op, 0xfe, n >> 8, n & 255]);
  sock.write(Buffer.concat([head, mask, Buffer.from(payload.map((b, i) => b ^ mask[i % 4]))]));
}

function onMsg(m) {
  const d = P.decode(m);
  if (!d.ok) { ev.write(`${ts()} CRC-INVALIDO ${m.toString('hex')}\n`); return; }
  if (d.cmd !== P.CMD.NOTIFY && d.cmd !== P.CMD.WRITE) return; // ignora meters/heartbeat
  for (const { id, value } of d.pairs) {
    const prev = lastVal.get(id); lastVal.set(id, value);
    const line = `[${label}] ${P.hex4(id)} = ${P.hex4(value)} (${value})${prev !== undefined ? ' antes ' + prev : ''}`;
    console.log('  ' + ts() + ' ' + line); ev.write(`${ts()} ${line}\n`);
    (mapa[label] ||= {})[P.hex4(id)] ||= { min: value, max: value, n: 0 };
    const e = mapa[label][P.hex4(id)]; e.min = Math.min(e.min, value); e.max = Math.max(e.max, value); e.n++;
  }
}

async function resolveIp() {
  if (argIp) return argIp;
  try { return (await dns.lookup(HOST, { family: 4 })).address; } catch { return FALLBACK_IP; }
}

async function connect() {
  if (quitting) return;
  const ip = await resolveIp();
  say(`Conectando ws://${HOST}:${PORT}/ via ${ip} ...`);
  sock = net.connect(PORT, ip);
  sock.setNoDelay(true);
  let buf = Buffer.alloc(0), up = false;
  sock.on('connect', () => sock.write(`GET / HTTP/1.1\r\nHost: ${HOST}:${PORT}\r\nOrigin: http://${HOST}\r\n` +
    `Upgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${crypto.randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`));
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    if (!up) {
      const i = buf.indexOf('\r\n\r\n'); if (i < 0) return;
      const head = buf.subarray(0, i).toString(); buf = buf.subarray(i + 4);
      if (!/^HTTP\/1\.1 101/.test(head)) { say('Handshake recusado: ' + head.split('\r\n')[0]); sock.destroy(); return; }
      up = true; connects++; connectedAt = Date.now();
      say(connects === 1 ? 'Conectado. Mexa nos controles no app oficial (outro aparelho).' : `Reconectado (#${connects - 1}).`);
      if (connects === 1) console.log('Digite um rótulo + Enter ANTES de cada controle (ex: "ch1 fader"). "sair" termina.\n');
      frameOut(P.HEARTBEAT);
      hb = setInterval(() => frameOut(P.HEARTBEAT), HEARTBEAT_MS);
    }
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f; let n = buf[1] & 0x7f, off = 2;
      if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); off = 4; }
      else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (buf.length < off + n) return;
      const p = buf.subarray(off, off + n); buf = buf.subarray(off + n);
      if (op === 0x9) frameOut(p, 0xA);            // ping -> pong
      else if (op === 0x8) say('Mesa enviou close.');
      else if (op === 0x2) onMsg(p);
    }
  });
  sock.on('error', (e) => say('ERRO socket: ' + e.message));
  sock.on('close', () => {
    clearInterval(hb); hb = null;
    if (up) say(`Conexão caiu após ${((Date.now() - connectedAt) / 1000).toFixed(1)} s.`);
    if (!quitting) { say(`Reconectando em ${RECONNECT_MS / 1000} s...`); setTimeout(connect, RECONNECT_MS); }
  });
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (l) => {
  l = l.trim(); if (!l) return;
  if (l.toLowerCase() === 'sair') return rl.close();
  label = l; ev.write(`${ts()} ### ${l}\n`); console.log(`→ rótulo: ${l}`);
});
rl.on('close', () => {
  quitting = true; clearInterval(hb);
  fs.writeFileSync(path.join(OUT, 'mapa.json'), JSON.stringify(mapa, null, 2));
  say(`Fim. Conexões: ${connects}. Salvo em ${OUT}`);
  ev.end(); if (sock) sock.end(); setTimeout(() => process.exit(0), 300);
});

connect();
