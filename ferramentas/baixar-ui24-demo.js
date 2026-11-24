// Baixa o demo público do web app da UI24r como REFERÊNCIA VISUAL (uso pessoal; não versionar).
// Saída: referencia/ui24-demo/ (mixer.html, js, fontes, atlas img1x/img2x, sprites recortados)
// Uso: node ferramentas/baixar-ui24-demo.js
const fs = require('fs');
const path = require('path');

const BASE = 'https://www.soundcraft.com/ui24-software-demo/';
const OUT = path.join(__dirname, '..', 'referencia', 'ui24-demo');
const UA = { 'User-Agent': 'Mozilla/5.0' };

async function get(rel) {
  const dest = path.join(OUT, rel);
  if (fs.existsSync(dest)) return fs.readFileSync(dest);
  const r = await fetch(BASE + rel, { headers: UA });
  if (!r.ok) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  return buf;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const html = (await get('mixer.html')).toString('utf8');
  const rels = new Set();
  // scripts/links externos relativos
  for (const m of html.matchAll(/(?:src|href)="([^":?#]+\.(?:js|css|png))"/g)) rels.add(m[1]);
  // fontes
  for (const m of html.matchAll(/url\('(fonts\/[^']+?)['?#]/g)) rels.add(m[1]);
  for (const m of html.matchAll(/url\('([A-Za-z0-9_-]+-webfont\.\w+|umix_led\.\w+)['?#]/g)) rels.add(m[1]);
  // imagens referenciadas pelo JS (img1x/ e img2x/)
  const imgs = new Set([...html.matchAll(/["']([A-Za-z0-9_./-]+\.(?:png|jpg|svg))["']/g)].map((m) => m[1]));
  for (const i of imgs) { rels.add('img2x/' + i); rels.add('img1x/' + i); }
  let ok = 0, miss = 0;
  const list = [...rels];
  for (let k = 0; k < list.length; k += 8) {
    const res = await Promise.all(list.slice(k, k + 8).map(get));
    res.forEach((b) => (b ? ok++ : miss++));
    process.stdout.write(`\r${ok} ok, ${miss} ausentes / ${list.length}`);
  }
  console.log('\nPronto em', OUT);
})();
