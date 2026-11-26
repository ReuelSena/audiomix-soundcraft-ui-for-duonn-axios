#!/usr/bin/env node
// diff-snapshots.js — compara 2 snapshots e mostra o que mudou (ignora meters/ruído 0x01-0x09, 0x0e, 0x29-0x2f, 0x33, 0xce0).
// USO: node ferramentas/diff-snapshots.js antes.json depois.json
const a = require(require('path').resolve(process.argv[2])), b = require(require('path').resolve(process.argv[3]));
const ruido = (id) => id <= 9 || id === 0xe || (id >= 0x29 && id <= 0x2f) || id === 0x33 || id === 0xce0;
for (const k of Object.keys(b)) {
  const id = +k;
  if (a[k] !== b[k] && !ruido(id)) console.log('0x' + id.toString(16).padStart(4, '0'), a[k], '->', b[k], '(0x' + b[k].toString(16) + ')');
}
