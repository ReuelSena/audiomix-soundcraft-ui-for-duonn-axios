#!/usr/bin/env node
// mapear-axios.js — descobre o que cada ID controla. Rodar no PC conectado ao WiFi da mesa.
// Funciona como um 2º cliente: mantém a conexão viva (lê ID 0x0001 a cada 300 ms, igual ao app oficial)
// e mostra AO VIVO toda mudança que a mesa anuncia (NOTIFY/WRITE) quando você mexe no app oficial
// (em outro aparelho, ex. celular, ou em outra aba do navegador).
// Se a conexão cair, reconecta sozinho (mantém o rótulo atual).
// SÓ LEITURA: nunca envia escrita (CMD 0x03).
//
// USO (em português):
//   node ferramentas/mapear-axios.js [--ip 172.14.52.1] [--port 8088]
//   1. Digite um rótulo + Enter ANTES de mexer (ex: "ch1 fader"). Depois mexa em UM controle.
//   2. Digite "sair" para terminar.
// SAÍDA em captura/mapa-<data>/:
//   eventos.txt  = tudo (mudanças, frames de outros tipos 0x04/0x2e/0x71/desconhecidos em hex, CRC inválido)
//   mapa.json    = rótulo -> IDs vistos (min/max/contagem)
// Frames de outros tipos idênticos são gravados 1x por rótulo; o total de repetições vai no resumo.
// Meters e respostas do heartbeat (READ) nunca aparecem na tela.

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const P = require('./axios-proto');
const { createClient } = require('./ws-client');

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const OUT = path.join(__dirname, '..', 'captura', 'mapa-' + stamp);
fs.mkdirSync(OUT, { recursive: true });
const ev = fs.createWriteStream(path.join(OUT, 'eventos.txt'));
const t0 = Date.now(); const ts = () => ((Date.now() - t0) / 1000).toFixed(2);
const say = (s) => { console.log(s); ev.write(`${ts()} ${s}\n`); };

let label = '(sem rótulo)', quitting = false;
const mapa = {}, lastVal = new Map(), lastAt = new Map();
let seen = new Map(); // hex do frame -> contagem (dentro do rótulo atual)

function flushSeen() {
  for (const [hex, n] of seen) if (n > 1) ev.write(`${ts()} [${label}] (resumo) ${hex.slice(0, 80)} repetido ${n}x\n`);
  seen = new Map();
}

function onMsg(m) {
  const d = P.decode(m);
  const hex = Buffer.from(m).toString('hex');
  if (!d.ok) {
    ev.write(`${ts()} [${label}] CRC-INVALIDO ${hex}\n`);
    return;
  }
  if (d.cmd === P.CMD.READ) return; // meters / resposta de heartbeat
  if (d.cmd === P.CMD.NOTIFY || d.cmd === P.CMD.WRITE) {
    for (const { id, value } of d.pairs) {
      const prev = lastVal.get(id), now = Date.now();
      if (prev === value && now - (lastAt.get(id) || 0) < 1500) continue; // a mesa repete o mesmo NOTIFY ~5x
      lastVal.set(id, value); lastAt.set(id, now);
      const tipo = d.cmd === P.CMD.NOTIFY ? 'NOTIFY' : 'WRITE';
      const line = `[${label}] ${tipo} ${P.hex4(id)} = ${P.hex4(value)} (${value})${prev !== undefined ? ' antes ' + prev : ''}`;
      console.log('  ' + ts() + ' ' + line); ev.write(`${ts()} ${line}\n`);
      (mapa[label] ||= {})[P.hex4(id)] ||= { min: value, max: value, n: 0 };
      const e = mapa[label][P.hex4(id)]; e.min = Math.min(e.min, value); e.max = Math.max(e.max, value); e.n++;
    }
    return;
  }
  // outros CMDs (0x04, 0x2e, 0x71, desconhecidos): só no arquivo, deduplicado
  const n = (seen.get(hex) || 0) + 1; seen.set(hex, n);
  if (n === 1) ev.write(`${ts()} [${label}] CMD 0x${d.cmd.toString(16).padStart(2, '0')} ${hex}\n`);
}

const client = createClient({
  ip: arg('--ip'), port: arg('--port') ? Number(arg('--port')) : undefined,
  onLog: say, onFrame: onMsg,
  onUp: (n) => {
    say(n === 1 ? 'Conectado. Mexa nos controles no app oficial (outro aparelho).' : `Reconectado (#${n - 1}).`);
    if (n === 1) console.log('Digite um rótulo + Enter ANTES de cada controle (ex: "ch1 fader"). "sair" termina.\n');
  },
});

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (l) => {
  l = l.trim(); if (!l) return;
  if (l.toLowerCase() === 'sair') return rl.close();
  flushSeen();
  label = l; ev.write(`${ts()} ### ${l}\n`); console.log(`→ rótulo: ${l}`);
});
rl.on('close', () => {
  quitting = true; flushSeen();
  fs.writeFileSync(path.join(OUT, 'mapa.json'), JSON.stringify(mapa, null, 2));
  say(`Fim. Conexões: ${client.connects()}. Salvo em ${OUT}`);
  client.stop(); ev.end(); setTimeout(() => process.exit(0), 300);
});

client.start();
