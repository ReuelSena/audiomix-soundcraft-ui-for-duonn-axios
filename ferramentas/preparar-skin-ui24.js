#!/usr/bin/env node
// preparar-skin-ui24.js — copia sprites/fontes da UI24 (espelho local do demo público, em
// referencia/ui24-demo) para app/public/ui24/. Uso pessoal: os arquivos NÃO são versionados
// (app/public/ui24/ está no .gitignore).
//
// Sprites: copia só os PNG citados no código do app (app/src/**/*.{ts,tsx,css}), lidos de img2x/.
// Fontes: umix_led (LCD), OpenSans CondBold e Bold.
//
// Rodado automaticamente por `predev`/`prebuild` do app. Sem a pasta referencia → erro claro.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const demo = path.join(root, 'referencia', 'ui24-demo');
const imgDir = path.join(demo, 'img2x');
const fontDir = path.join(demo, 'fonts');
const srcDir = path.join(root, 'app', 'src');
const out = path.join(root, 'app', 'public', 'ui24');

function fail(msg) {
  console.error('\n[preparar-skin-ui24] ERRO: ' + msg + '\n');
  process.exit(1);
}

if (!fs.existsSync(imgDir) || !fs.existsSync(fontDir)) {
  fail(
    `pasta de referência ausente: ${path.relative(root, demo)}\n` +
      '  O skin UI24 usa os sprites/fontes do demo público da Soundcraft, que ficam só na sua máquina.\n' +
      '  Baixe-os com: node ferramentas/baixar-ui24-demo.js  (gera referencia/ui24-demo/)',
  );
}

// 1) nomes de PNG citados no código
function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (/\.(tsx?|css)$/.test(e.name)) acc.push(p);
  }
  return acc;
}
const names = new Set();
const re = /([A-Za-z0-9_][A-Za-z0-9_ .-]*?)\.png/g;
for (const f of walk(srcDir)) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const m of txt.matchAll(re)) names.add(m[1].replace(/^.*[/(]/, '') + '.png');
}

fs.mkdirSync(path.join(out, 'img'), { recursive: true });
const missing = [];
let copied = 0;
for (const n of [...names].sort()) {
  const src = path.join(imgDir, n);
  if (!fs.existsSync(src)) { missing.push(n); continue; }
  const dst = path.join(out, 'img', n);
  if (!fs.existsSync(dst) || fs.statSync(dst).size !== fs.statSync(src).size) fs.copyFileSync(src, dst);
  copied++;
}
if (missing.length) fail('sprites citados no código mas ausentes em img2x/: ' + missing.join(', '));

// 2) fontes
const fonts = [
  ['umix_led', 'umix_led'],
  ['opensans_condbold', 'OpenSans-CondBold-webfont'],
  ['opensans_bold', 'OpenSans-Bold-webfont'],
];
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const [dir, base] of fonts) {
  for (const ext of ['woff', 'ttf']) {
    const src = path.join(fontDir, dir, `${base}.${ext}`);
    if (!fs.existsSync(src)) fail('fonte ausente: ' + path.relative(root, src));
    fs.copyFileSync(src, path.join(out, 'fonts', `${base}.${ext}`));
  }
}

console.log(`[preparar-skin-ui24] ${copied} sprites + ${fonts.length} fontes → ${path.relative(root, out)}`);
