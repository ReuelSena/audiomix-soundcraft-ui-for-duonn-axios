import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto('http://localhost:4179/?sim=1'); await p.waitForTimeout(1500);
await p.locator('.tb-fx').click(); await p.waitForTimeout(400);
await p.screenshot({ path: 'screenshots/fxs-names.png' });
await b.close();
