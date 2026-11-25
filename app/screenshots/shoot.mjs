// Capturas do app (skin UI24) com o simulador local.
// Uso: node screenshots/shoot.mjs [url] [--all]
//   padrão: 1280x800 (DPR 2) e 1713x900; --all inclui 1920x1080, 1366x768 e 390x844.
import { chromium } from 'playwright';
const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:5173';
const sizes = [['1280x800', 1280, 800, 2], ['1713x900', 1713, 900, 1]];
if (args.includes('--all')) sizes.push(['1920x1080', 1920, 1080, 1], ['1366x768', 1366, 768, 1], ['phone-390x844', 390, 844, 2]);

const b = await chromium.launch();
for (const [name, w, h, dpr] of sizes) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await p.goto(url + '/?sim=1');
  await p.waitForTimeout(1800);
  const shot = (s) => p.screenshot({ path: `screenshots/${name}-${s}.png` });
  const tab = async (t) => { await p.getByRole('tab', { name: t, exact: true }).tap(); await p.waitForTimeout(350); };
  await shot('mixer');
  console.log(name, 'overflow', await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.documentElement.scrollHeight, innerHeight]));

  // arrastar o pan do CH2: o LCD mostra o pan ("R 40")
  const cap = p.locator('.ch .pan .sl-cap').nth(1);
  const bb = await cap.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down();
  await p.mouse.move(bb.x + bb.width / 2 + 30, bb.y + bb.height / 2, { steps: 4 });
  await p.mouse.up();
  await p.waitForTimeout(100);
  await shot('pan');

  await p.locator('.tb-aux').tap(); await p.waitForTimeout(600); await shot('aux1');
  await p.locator('.tb-fx').tap(); await p.waitForTimeout(600); await shot('fxsends');

  // EDIT (canal 1)
  await p.locator('.tb-mix').tap();
  await p.locator('.ch-lab').first().tap();
  await p.locator('.tb-edit').tap();
  await p.waitForTimeout(500);
  await shot('edit');
  for (const [t, s] of [['EQ', 'edit-eq'], ['GATE', 'edit-gate'], ['COMP', 'edit-comp'], ['FX SENDS', 'edit-fxsends'], ['AUX SENDS', 'edit-auxsends']]) { await tab(t); await shot(s); }

  await p.locator('.tb-set').tap(); await p.waitForTimeout(400); await shot('settings');

  // somente-leitura: toast ao tocar num MUTE
  await p.locator('.tb-mix').tap();
  await p.waitForTimeout(300);
  p.once('dialog', (d) => d.accept());
  await p.locator('.tb-rw').tap();
  await p.waitForTimeout(400);
  await p.locator('.ch .b-mute').first().tap();
  await p.waitForTimeout(300);
  await shot('readonly');
  await ctx.close();
}
await b.close();
