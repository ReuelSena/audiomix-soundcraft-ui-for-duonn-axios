#!/usr/bin/env node
// snapshot-axios.js — lê (SÓ LEITURA) uma faixa de IDs e grava JSON {id: valor}. ~1 min p/ 0x0000-0x0fff.
// USO: node ferramentas/snapshot-axios.js <saida.json> [--ip 192.168.0.12] [--from 0x0] [--to 0xfff]
const fs = require('fs');
const P = require('./axios-proto');
const { createClient } = require('./ws-client');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const out = process.argv[2];
if (!out || out.startsWith('--')) { console.error('Uso: node ferramentas/snapshot-axios.js <saida.json> [--ip IP] [--from 0x0] [--to 0xfff]'); process.exit(1); }
const FROM = Number(arg('--from', 0)), TO = Number(arg('--to', 0x0fff)), vals = {};
const c = createClient({
  ip: arg('--ip', '192.168.0.12'),
  onUp: async () => {
    for (let a = FROM; a <= TO; a += 30) {
      const ids = []; for (let i = a; i < a + 30 && i <= TO; i++) ids.push(i);
      c.send(P.read(ids));
      await new Promise((r) => setTimeout(r, 120));
    }
    await new Promise((r) => setTimeout(r, 800));
    fs.writeFileSync(out, JSON.stringify(vals));
    console.log('IDs lidos:', Object.keys(vals).length, '->', out);
    c.stop(); process.exit(0);
  },
  onFrame: (f) => {
    const d = P.decode(Buffer.from(f));
    if (d.cmd === 6 && d.pairs && d.pairs.length > 1) for (const p of d.pairs) vals[p.id] = p.value;
  },
});
c.start();
