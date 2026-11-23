#!/usr/bin/env node
// dump-axios.js — tira "fotos" (snapshots) de TODOS os IDs da mesa e mostra o que mudou entre elas.
// Acha IDs de parâmetros mesmo quando a mesa NÃO avisa (sem NOTIFY). SÓ LEITURA (nunca envia WRITE).
//
// USO (em português):
//   node ferramentas/dump-axios.js [--ip 172.14.52.1] [--port 8088] [--from 0x0000] [--to 0x0FFF] [--chunk 30]
//                                  [--quick] [--janela 16] [--todos]
//   1. O programa lê a faixa de IDs (snapshot inicial). Leva ~1 a 2 min na mesa real.
//   2. Mexa em UM controle no app oficial, digite um rótulo + Enter -> novo snapshot + diff.
//   3. Digite "sair" para terminar.
//   --quick  : depois da 1ª foto completa, relê só os IDs que já mudaram (+/- janela). Digite "completo" para foto completa.
//   --todos  : não esconde os IDs de meters (por padrão 0x0001-0x0009, 0x000e, 0x0029-0x002f ficam fora do diff).
// SAÍDA em captura/dump-<data>/: snap-NN-<rotulo>.json (ID hex -> valor), diffs.txt, notify.txt, faltando.txt

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const P = require('./axios-proto');
const { createClient } = require('./ws-client');

const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const flag = (n) => process.argv.includes(n);
const FROM = arg('--from') != null ? Number(arg('--from')) : 0x0000;
const TO = arg('--to') != null ? Number(arg('--to')) : 0x0FFF;
const CHUNK = Math.min(30, Math.max(1, Number(arg('--chunk')) || 30));
const WINDOW = Number(arg('--janela')) || 16;
const TIMEOUT_MS = 400;
const QUICK = flag('--quick');
const IGNORE = new Set();
if (!flag('--todos')) {
  for (let i = 0x0001; i <= 0x0009; i++) IGNORE.add(i);
  IGNORE.add(0x000e);
  for (let i = 0x0029; i <= 0x002f; i++) IGNORE.add(i);
}
if (!(FROM >= 0 && TO >= FROM && TO <= 0xffff)) { console.error('Faixa inválida (--from/--to).'); process.exit(1); }

const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
const OUT = path.join(__dirname, '..', 'captura', 'dump-' + stamp);
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now(); const ts = () => ((Date.now() - t0) / 1000).toFixed(2);
const say = (s) => console.log(s);
const append = (f, s) => fs.appendFileSync(path.join(OUT, f), s);

let pending = null; // {set:Set, got:Map, resolve}
let label = '(inicio)';
const notifs = [];

function onFrame(m) {
  const d = P.decode(m);
  if (!d.ok) return;
  if (d.cmd === P.CMD.NOTIFY) {
    for (const { id, value } of d.pairs) {
      const line = `${ts()} [${label}] NOTIFY ${P.hex4(id)} = ${value}`;
      notifs.push(line); append('notify.txt', line + '\n');
    }
    return;
  }
  if (d.cmd !== P.CMD.READ || !pending || !d.pairs || !d.pairs.length) return;
  if (d.pairs.length === 1 && d.pairs[0].id === 0x0001 && pending.set.size > 1) return; // resposta do heartbeat
  if (!d.pairs.every((p) => pending.set.has(p.id))) return; // frame não relacionado
  for (const p of d.pairs) pending.got.set(p.id, p.value);
  const p = pending; pending = null; p.resolve();
}

const client = createClient({
  ip: arg('--ip'), port: arg('--port') ? Number(arg('--port')) : undefined,
  onLog: (s) => { process.stdout.write('\r' + ' '.repeat(70) + '\r'); say('  [conexão] ' + s); }, onFrame,
  onUp: (n) => { if (n > 1) say(`  [conexão] reconectado (#${n - 1}).`); },
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitUp() { while (!client.isUp()) await sleep(100); }

// Lê uma lista de IDs (<= CHUNK). Retorna {got:Map, missing:[]}
async function requestIds(ids) {
  const got = new Map();
  let todo = ids.slice();
  for (let attempt = 0; attempt < 2 && todo.length; attempt++) {
    await waitUp();
    const p = pending = { set: new Set(todo), got: new Map(), resolve: null };
    const done = new Promise((r) => { p.resolve = r; });
    client.send(P.read(todo));
    await Promise.race([done, sleep(TIMEOUT_MS)]);
    if (pending === p) pending = null;
    for (const [k, v] of p.got) got.set(k, v);
    todo = todo.filter((i) => !got.has(i));
  }
  return { got, missing: todo };
}

function bar(done, total) {
  const w = 30, f = Math.round((done / total) * w);
  process.stdout.write(`\r  [${'#'.repeat(f)}${'.'.repeat(w - f)}] ${Math.round((done / total) * 100)}%  `);
}

async function readIds(allIds, base) {
  const snap = new Map(base || []);
  const missing = [];
  const t = Date.now();
  for (let i = 0; i < allIds.length; i += CHUNK) {
    const r = await requestIds(allIds.slice(i, i + CHUNK));
    for (const [k, v] of r.got) snap.set(k, v);
    missing.push(...r.missing);
    bar(Math.min(i + CHUNK, allIds.length), allIds.length);
  }
  const s = (Date.now() - t) / 1000;
  process.stdout.write('\n');
  say(`  ${allIds.length - missing.length}/${allIds.length} IDs lidos em ${s.toFixed(1)} s (${(allIds.length / Math.max(s, 0.001)).toFixed(0)} IDs/s); sem resposta: ${missing.length}`);
  return { snap, missing };
}

const rangeIds = []; for (let i = FROM; i <= TO; i++) rangeIds.push(i);

function diff(a, b) {
  const out = [];
  for (const [id, v] of b) { const o = a.get(id); if (o !== undefined && o !== v && !IGNORE.has(id)) out.push([id, o, v]); }
  return out.sort((x, y) => x[0] - y[0]);
}
function table(rows) {
  if (!rows.length) return '  (nenhuma mudança)\n';
  let s = '  ID      | antes (hex/dec)    | depois (hex/dec)\n  --------+--------------------+-------------------\n';
  for (const [id, o, v] of rows)
    s += `  ${P.hex4(id)}  | ${P.hex4(o)} / ${String(o).padEnd(7)} | ${P.hex4(v)} / ${v}\n`;
  return s;
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sem-rotulo';

function save(n, lbl, snap) {
  const obj = {}; for (const id of [...snap.keys()].sort((a, b) => a - b)) obj[P.hex4(id)] = snap.get(id);
  fs.writeFileSync(path.join(OUT, `snap-${String(n).padStart(2, '0')}-${slug(lbl)}.json`), JSON.stringify(obj, null, 1));
}

// fila de linhas do stdin
const queue = []; let waiter = null, closed = false;
const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (l) => { l = l.trim(); if (!l) return; queue.push(l); if (waiter) { waiter(); waiter = null; } });
rl.on('close', () => { closed = true; if (waiter) { waiter(); waiter = null; } });
async function nextLine() {
  while (!queue.length) { if (closed) return null; await new Promise((r) => { waiter = r; }); }
  return queue.shift();
}

async function main() {
  say(`dump-axios: lendo IDs ${P.hex4(FROM)}..${P.hex4(TO)} (${rangeIds.length} IDs, blocos de ${CHUNK}). Saída: ${OUT}`);
  say('Conectando na mesa... (PC precisa estar no WiFi da mesa)');
  client.start();
  await waitUp();
  say('Conectado. Lendo snapshot inicial (não mexa em nada ainda)...');
  let r = await readIds(rangeIds);
  let first = r.snap, prev = r.snap, n = 1;
  const allMissing = new Set(r.missing);
  save(n, 'inicial', first);
  fs.writeFileSync(path.join(OUT, 'faltando.txt'), r.missing.map(P.hex4).join('\n') + '\n');
  const watch = new Set();

  say('\n>>> Mexa em UM controle no app oficial, depois digite um rótulo e Enter para tirar novo snapshot (ou \'sair\').');
  for (;;) {
    const l = await nextLine();
    if (l === null || l.toLowerCase() === 'sair') break;
    const full = !QUICK || !watch.size || l.toLowerCase() === 'completo';
    label = l;
    let ids = rangeIds;
    if (!full) {
      const s = new Set();
      for (const id of watch) for (let k = id - WINDOW; k <= id + WINDOW; k++) if (k >= FROM && k <= TO) s.add(k);
      ids = [...s].sort((a, b) => a - b);
    }
    say(`\n→ Snapshot ${n + 1} "${l}" (${full ? 'completo' : 'rápido: ' + ids.length + ' IDs'})...`);
    r = await readIds(ids, prev);
    n++;
    r.missing.forEach((i) => allMissing.add(i));
    const cur = r.snap;
    const dPrev = diff(prev, cur), dFirst = diff(first, cur);
    for (const [id] of dPrev) { watch.add(id); }
    const txt = `\n=== Snapshot ${n} "${l}" (t=${ts()}s) ===\nMudou vs anterior:\n${table(dPrev)}` +
      (n > 2 ? `Mudou vs PRIMEIRO snapshot:\n${table(dFirst)}` : '');
    say(txt); append('diffs.txt', txt);
    save(n, l, cur);
    prev = cur;
    say('>>> Mexa em OUTRO controle e digite novo rótulo + Enter (ou \'sair\').');
  }
  fs.writeFileSync(path.join(OUT, 'faltando.txt'), [...allMissing].sort((a, b) => a - b).map(P.hex4).join('\n') + '\n');
  say(`\nFim. ${n} snapshots, ${notifs.length} NOTIFYs recebidos, ${allMissing.size} IDs sem resposta. Salvo em ${OUT}`);
  client.stop(); rl.close(); setTimeout(() => process.exit(0), 200);
}
main();
