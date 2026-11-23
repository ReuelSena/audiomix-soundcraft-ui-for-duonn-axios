#!/usr/bin/env node
// coleta-axios.js — rodar CONECTADO NO WIFI DA MESA.
// 1) Baixa o app web da mesa (HTML/JS/WASM) para análise offline.
// 2) Conecta no WebSocket ws://axios16e:8088/ e grava TODAS as mensagens (hex) com timestamp.
// 3) Você digita um rótulo + Enter antes de cada ação na mesa (ex: "ch1 fader sobe") -> vira marcador no log.
// Só leitura: não envia comandos para a mesa (apenas o handshake WebSocket).
//
// Uso:  node ferramentas/coleta-axios.js            (tenta nome axios16e, depois 172.14.52.1)
//       node ferramentas/coleta-axios.js --ip 172.14.52.1
// Sair: digite "sair" + Enter (ou Ctrl+C).

const http = require('http');
const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const HOST = 'axios16e';
const WS_PORT = 8088;
const FALLBACK_IP = '172.14.52.1';
const argIp = (() => { const i = process.argv.indexOf('--ip'); return i > 0 ? process.argv[i + 1] : null; })();

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const OUT = path.join(__dirname, '..', 'captura', 'node-' + stamp);
fs.mkdirSync(path.join(OUT, 'web'), { recursive: true });
const logFile = fs.createWriteStream(path.join(OUT, 'log.txt'));
const wsFile = fs.createWriteStream(path.join(OUT, 'ws-mensagens.txt'));
const log = (...a) => { const s = a.join(' '); console.log(s); logFile.write(s + '\n'); };
const t0 = Date.now();
const ts = () => ((Date.now() - t0) / 1000).toFixed(3).padStart(9);

async function resolveIp() {
  if (argIp) return argIp;
  try { const r = await dns.lookup(HOST, { family: 4 }); log('DNS', HOST, '->', r.address); return r.address; }
  catch (e) { log('DNS falhou (' + e.code + '), usando', FALLBACK_IP); return FALLBACK_IP; }
}

// GET conectando no IP mas mandando Host: axios16e (mesa só responde pelo nome)
function get(ip, urlPath, port = 80) {
  return new Promise((resolve) => {
    const req = http.request({ host: ip, port, path: urlPath, method: 'GET', timeout: 15000,
      headers: { Host: port === 80 ? HOST : `${HOST}:${port}`, 'User-Agent': 'Mozilla/5.0 coleta-axios' } }, (res) => {
      const chunks = []; res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ status: 0, error: e.message, body: Buffer.alloc(0) }));
    req.end();
  });
}

async function downloadWebApp(ip) {
  log('\n== Baixando app web ==');
  const queue = ['/'], seen = new Set();
  while (queue.length && seen.size < 200) {
    const p = queue.shift(); if (seen.has(p)) continue; seen.add(p);
    const r = await get(ip, p);
    const name = p === '/' ? 'index.html' : p.replace(/^\//, '').replace(/[\\:*?"<>|]/g, '_');
    if (r.status !== 200) { log('ERR', r.status || r.error, p); continue; }
    const file = path.join(OUT, 'web', name); fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, r.body);
    log('OK ', p, r.body.length + 'B', r.headers['content-type'] || '');
    if (!/html|javascript|css|json|text/.test(r.headers['content-type'] || '') && !/\.(js|html|css|json)$/.test(p)) continue;
    const txt = r.body.toString('utf8'); const base = p.endsWith('/') ? p : p.slice(0, p.lastIndexOf('/') + 1);
    const refs = new Set();
    for (const m of txt.matchAll(/(?:src|href)\s*=\s*["']([^"'#?]+)/g)) refs.add(m[1]);
    for (const m of txt.matchAll(/["'`]([\w./-]+\.(?:js|wasm|css|json|data|png|ttf|woff2?|bin))["'`]/g)) refs.add(m[1]);
    for (const ref of refs) {
      if (/^(https?:)?\/\//.test(ref) && !ref.includes(HOST)) continue;
      const clean = ref.replace(/^https?:\/\/[^/]+/, '');
      const cands = clean.startsWith('/') ? [clean] : [base + clean.replace(/^\.\//, ''), '/' + clean.replace(/^\.\//, ''), '/js/' + clean];
      for (const c of cands) if (!seen.has(c)) queue.push(c);
    }
  }
}

// Cliente WebSocket mínimo (sem permessage-deflate -> frames crus, fáceis de ler)
function connectWs(ip) {
  return new Promise((resolve) => {
    log('\n== WebSocket ws://' + HOST + ':' + WS_PORT + '/ (via ' + ip + ') ==');
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(WS_PORT, ip);
    let buf = Buffer.alloc(0), upgraded = false, count = 0;
    sock.on('connect', () => sock.write(
      `GET / HTTP/1.1\r\nHost: ${HOST}:${WS_PORT}\r\nOrigin: http://${HOST}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
      `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\nCache-Control: no-cache\r\n\r\n`));
    sock.on('data', (d) => {
      buf = Buffer.concat([buf, d]);
      if (!upgraded) {
        const i = buf.indexOf('\r\n\r\n'); if (i < 0) return;
        const head = buf.subarray(0, i).toString(); buf = buf.subarray(i + 4);
        log(head.split('\r\n')[0]); upgraded = /^HTTP\/1\.1 101/.test(head);
        if (!upgraded) { log(head); sock.end(); return resolve(null); }
        log('Conectado. Gravando mensagens em ws-mensagens.txt');
        resolve(sock);
      }
      while (buf.length >= 2) { // parse frames servidor->cliente (não mascarados)
        const op = buf[0] & 0x0f; let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        const payload = buf.subarray(off, off + len); buf = buf.subarray(off + len);
        if (op === 0x9) { sendFrame(sock, 0xA, payload); continue; } // ping -> pong
        if (op === 0x8) { log('Servidor fechou a conexão'); continue; }
        count++;
        wsFile.write(`${ts()} <- ${String(len).padStart(4)}B op${op} ${payload.toString('hex').match(/../g)?.join(' ') || ''}\n`);
        if (count % 200 === 0) process.stdout.write(`\r  ${count} mensagens recebidas...`);
      }
    });
    sock.on('error', (e) => { log('ERR socket', e.message); resolve(null); });
    sock.on('close', () => log('\nSocket fechado. Total mensagens:', count));
  });
}

function sendFrame(sock, op, payload) {
  const mask = crypto.randomBytes(4), len = payload.length;
  const head = len < 126 ? Buffer.from([0x80 | op, 0x80 | len]) : Buffer.from([0x80 | op, 0x80 | 126, len >> 8, len & 255]);
  const body = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
  sock.write(Buffer.concat([head, mask, body]));
}

(async () => {
  log('== Coleta Axios', new Date().toString(), '==');
  const ip = await resolveIp();
  await downloadWebApp(ip);
  const sock = await connectWs(ip);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nDigite um rótulo + Enter ANTES de cada ação (ex: "ch1 fader sobe", "ch1 mute on"). "sair" para terminar.');
  rl.on('line', (l) => {
    if (l.trim().toLowerCase() === 'sair') { rl.close(); return; }
    wsFile.write(`${ts()} ### MARCADOR: ${l}\n`); console.log(`  [marcador @${ts().trim()}s] ${l}`);
  });
  rl.on('close', () => { if (sock) sendFrame(sock, 0x8, Buffer.alloc(0)); setTimeout(() => {
    log('\nPronto. Pasta:', OUT); logFile.end(); wsFile.end(); process.exit(0); }, 500); });
})();
