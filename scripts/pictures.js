// Makes og.png, the picture people see with a link to the site, and screenshot.png for the readme. Both show the demo as it is now.
//   npm run pictures   needs Playwright, and the internet for the font
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), HOME = 'http://rewind.test/';
const KIND = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
const browser = await createRequire(import.meta.url)('playwright').chromium.launch();
const fontReady = async (page) => { await page.evaluate(() => document.fonts.ready); if (!await page.evaluate(() => document.fonts.check('900 20px Archivo') && document.fonts.size > 0)) throw new Error('The font did not load, so the pictures would look wrong.'); };

// The site itself, straight from this folder, so no server is needed.
const phone = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await phone.route(`${HOME}**`, (r) => { const path = new URL(r.request().url()).pathname.replace(/\/$/, '/index.html'); return r.fulfill({ contentType: KIND[extname(path)], body: readFileSync(join(ROOT, path)) }); });
const page = await phone.newPage();
await page.goto(`${HOME}?demo`);
await fontReady(page);
await page.locator('#go').tap();

/** Goes on to the slide with this in it, and takes its picture when everything has moved into place. */
async function slide(what, wait = 3000) {
  for (let i = 0; !await page.locator('section.on').evaluate((s, q) => s.matches(q) || !!s.querySelector(q), what); i++) {
    if (i > 30) throw new Error(`The demo has no slide with ${what}.`);
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
  }
  await page.waitForTimeout(wait);
  return `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
}
const total = await slide('.total'), hours = await slide('#clock'), word = await slide('.fixes'), tools = await slide('.crew'), type = await slide('.type', 4800), end = await slide('.sharerow');

const sheet = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const framed = (src, style) => `<img src="${src}" style="position:absolute;border:6px solid #0b0b0b;border-radius:30px;width:240px;${style}">`;
await sheet.setContent(`<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=block" rel="stylesheet">
  <body style="margin:0;background:#f02d9b;overflow:hidden;font-family:Archivo;color:#fff;width:1200px;height:630px;position:relative">
  <div style="position:absolute;left:64px;top:128px;font-weight:900;font-stretch:115%;font-size:104px;line-height:.92;letter-spacing:-5px">Commit<br>Rewind</div>
  <div style="position:absolute;left:68px;top:360px;font-weight:700;font-size:34px;line-height:1.2">Your year on GitHub, as a<br>story to tap through.<br>Private repos count too.</div>
  ${framed(total, 'left:592px;top:92px;transform:rotate(-7deg)')}${framed(word, 'left:942px;top:80px;transform:rotate(7deg)')}${framed(type, 'left:780px;top:44px')}</body>`);
await fontReady(sheet);
await sheet.screenshot({ path: join(ROOT, 'og.png') });

await sheet.setViewportSize({ width: 1632, height: 852 });
await sheet.setContent(`<body style="margin:0;display:flex;gap:20px;background:#fff">${[total, hours, tools, end].map((src) => `<img width="393" height="852" src="${src}">`).join('')}</body>`);
await sheet.waitForTimeout(300);
await sheet.screenshot({ path: join(ROOT, 'screenshot.png') });
await browser.close();
