// Capturas do app (skin UI24) com o simulador local. Uso: node screenshots/shoot.mjs http://localhost:5173
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:5173';
const b = await chromium.launch();
for (const [name, w, h, dpr] of [['tablet-1280x800', 1280, 800, 2], ['phone-390x844', 390, 844, 2]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()); });
  await p.goto(url + '/?sim=1');
  await p.waitForTimeout(1800);
  const shot = (s) => p.screenshot({ path: `screenshots/${name}${s}.png` });
  await shot('-mixer');
  console.log(name, 'overflow', await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelectorAll('.ch').length]));

  // AUX SENDS (AUX 1)
  await p.locator('.tb-aux').tap();
  await p.waitForTimeout(700);
  await shot('-aux1');

  // EDIT (canal 1): INPUT e EQ, COMP, AUX SENDS
  await p.locator('.tb-mix').tap();
  await p.locator('.ch-lab').first().tap();
  await p.locator('.tb-edit').tap();
  await p.waitForTimeout(600);
  await shot('-edit');
  for (const [tab, s] of [['EQ', '-edit-eq'], ['COMP', '-edit-comp'], ['AUX SENDS', '-edit-auxsends']]) {
    await p.getByRole('tab', { name: tab, exact: true }).tap();
    await p.waitForTimeout(400);
    await shot(s);
  }

  // somente-leitura: toast ao tocar num MUTE
  await p.locator('.tb-mix').tap();
  await p.waitForTimeout(300);
  p.once('dialog', (d) => d.accept());
  await p.locator('.tb-rw').tap();
  await p.waitForTimeout(400);
  await p.locator('.ch .b-mute').first().tap();
  await p.waitForTimeout(300);
  await shot('-readonly');
  await ctx.close();
}
await b.close();
