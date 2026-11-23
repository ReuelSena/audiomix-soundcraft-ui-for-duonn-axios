import { chromium } from 'playwright';
const url = process.argv[2];
const b = await chromium.launch();
for (const [name, w, h] of [['tablet-1280x800', 1280, 800], ['phone-390x844', 390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(url + '/?sim=1');
  await p.waitForTimeout(1500);
  const shot = (s) => p.screenshot({ path: `screenshots/${name}${s}.png` });
  await shot('');
  const ov = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelectorAll('.strip').length]);
  console.log(name, ov);

  // detalhe do canal 1
  await p.locator('.strip-head').first().tap();
  await p.waitForTimeout(600);
  await shot('-canal');
  console.log(name, 'canal overflow', await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]));
  await p.locator('.chan-head .nav-btn').first().tap();

  // AUX1 sends on fader
  await p.getByRole('tab', { name: 'AUX', exact: true }).first().tap();
  await p.waitForTimeout(600);
  await shot('-aux1');

  // somente-leitura: toast
  await p.getByRole('tab', { name: 'CANAIS' }).tap();
  await p.locator(".chip.rw").tap();
  await p.waitForTimeout(300);
  await p.locator('.fader').first().click();
  await p.waitForTimeout(300);
  await shot('-readonly');
  await ctx.close();
}
await b.close();
