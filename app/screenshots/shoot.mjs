import { chromium } from 'playwright';
const url = process.argv[2];
const b = await chromium.launch();
for (const [name, w, h, touch] of [['tablet-1280x800', 1280, 800, true], ['phone-390x844', 390, 844, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('PAGEERR', e.message));
  await p.goto(url + '/?sim=1');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `screenshots/${name}.png` });
  const ov = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelectorAll('.strip').length]);
  console.log(name, ov);
  await ctx.close();
}
await b.close();
