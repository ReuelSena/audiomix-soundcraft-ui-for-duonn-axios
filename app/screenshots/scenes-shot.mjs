import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
p.on('dialog', (d) => d.accept());
await p.goto('http://localhost:4179/?sim=1'); await p.waitForTimeout(1500);
await p.locator('.tb-set').click(); await p.waitForTimeout(300);
await p.getByText('SHOWS', { exact: true }).first().click(); await p.waitForTimeout(300);
// salvar snapshot A, alterar fader, salvar cue, abrir popup
await p.locator('.sh-cols .sc-col').nth(1).locator('.sc-row').nth(0).click();
await p.locator('.sh-cols .sc-col').nth(1).getByRole('button', { name: 'SAVE' }).click(); await p.waitForTimeout(200);
await p.locator('.sh-cols .sc-col').nth(1).locator('.sc-row').nth(1).click();
await p.locator('.sh-cols .sc-col').nth(1).getByRole('button', { name: 'RENAME' }).click();
await p.locator('.cm-dlg input').fill('Abertura'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
await p.screenshot({ path: 'screenshots/shows-panel.png', fullPage: true });
await p.locator('.tb-lcd').click(); await p.waitForTimeout(300);
await p.screenshot({ path: 'screenshots/shows-popup.png' });
await b.close();
