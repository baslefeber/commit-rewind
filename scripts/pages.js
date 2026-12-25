// Writes a page and a badge per builder type, from the drawings and the rules in src, and puts the version of src in index.html.
// Run it after every change in src:
//   npm run pages              the pages, the badges and the version
//   npm run pages -- --images  the link previews too, that needs Playwright
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { C, esc } from '../src/art.js';
import { typeSlug } from '../src/pairs.js';
import { SITE } from '../src/share.js';
import { builderType } from '../src/stats.js';
import { TYPE_ART } from '../src/types.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The type of a plain year of 100 commits in the afternoon, changed by odd. */
export const typeOf = (odd) => builderType({ total: 100, weekend: 0, firsts: [], projects: [{ commits: 50 }, { commits: 50 }], repos: 2, streak: null, hours: at(14, 100), ...odd });
/** n commits at one hour, the rest in the afternoon. */
export const at = (hour, n) => { const hours = Array(24).fill(0); hours[14] = 100 - n; hours[hour] += n; return hours; };

// Per type: a year with n of its habit, what that habit is in words, and the colour next to the drawing.
// n is not written down here. The script looks for the lowest n that gets you the type, so the words follow src/stats.js.
const RULES = {
  'The Starter': [(n) => ({ firsts: Array(n).fill('x') }), (n) => `you work on at least ${n} new projects in one year`, C.lime],
  'The Night Owl': [(n) => ({ hours: at(23, n) }), (n) => `at least ${n}% of your commits are made between 10\u00a0pm and 4\u00a0am`, C.lime],
  'The Early Bird': [(n) => ({ hours: at(6, n) }), (n) => `at least ${n}% of your commits are made between 5\u00a0am and 8\u00a0am`, C.pink],
  'The Weekender': [(n) => ({ weekend: n }), (n) => `at least ${n}% of your commits are made on a Saturday or Sunday`, C.lime],
  'The Regular': [(n) => ({ streak: { days: n } }), (n) => `you commit at least ${n} days in a row`, C.yel],
  'The Loyalist': [(n) => ({ projects: [{ commits: n }, { commits: 100 - n }] }), (n) => `at least ${n}% of your commits go into just one of your projects`, C.yel],
  'The Explorer': [(n) => ({ repos: n }), (n) => `you commit to at least ${n} different repos in one year`, C.pink],
  'The Builder': [() => ({}), () => 'no single habit stands out in your year', C.lime],
};

export const types = Object.keys(TYPE_ART).map((name) => {
  const [year, words, color] = RULES[name];
  let n = 1;
  while (typeOf(year(n)).name !== name) if (++n > 100) throw new Error(`Nothing gets you ${name}. Did builderType in src/stats.js change?`);
  const rule = words(n);
  return { name, slug: typeSlug(name), rule, color, line: typeOf(year(n)).line,
    how: `You get this type when ${rule}${name === 'The Builder' ? '' : ', and nothing else about your year stands out more'}.` };
});

/** page: the address from the start of the site. up: the way back to the start. */
const html = ({ page, up, title, text, color, body, script = '' }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${esc(text)}">
<meta name="theme-color" content="${color}">
<link rel="canonical" href="${SITE}${page}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(text)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Commit Rewind">
<meta property="og:url" content="${SITE}${page}">
<meta property="og:image" content="${SITE}${page}og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%23f02d9b'/><circle cx='16' cy='16' r='10' fill='%23d2f94f'/><circle cx='16' cy='16' r='4' fill='%230b0b0b'/></svg>">
<link rel="stylesheet" href="${up}type/page.css">
</head>
<body style="--c:${color}">
${body}
<!-- Down here, so the page does not wait for the font. -->
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=swap">
${script}</body>
</html>
`;

const about = '<p class="small">Commit Rewind turns your year on GitHub into a story you can tap through. Free, no login needed.</p>';

const typePage = (t) => html({ page: `type/${t.slug}/`, up: '../../', color: t.color, title: `${t.name}. Which builder type are you?`, text: `${t.line} See which of the eight builder types your year on GitHub makes you.`,
  body: `<main class="one">
<img class="art" src="art.svg" width="264" height="302" alt="">
<div class="side">
<h1><span id="who">One of eight builder types</span> <b id="what">${t.name.replace(/ (\S+)$/, '\u00a0$1')}</b> <span id="when"></span></h1>
<p id="both" hidden></p>
<p class="why" id="why">Did a friend send you this? Make yours and see what you two are.</p>
<div class="go"><a class="btn" id="make" href="../../?public">Which one are you?</a><a class="btn second" id="year" hidden>See their year</a></div>
<p class="small" id="done" role="status" hidden></p>
<p>${t.how}</p>
${about}
<nav aria-label="The other seven types">
${types.filter((o) => o !== t).map((o) => `<a href="../${o.slug}/?look"><img src="../${o.slug}/art.svg" width="44" height="50" alt="" loading="lazy">${o.name}</a>`).join('\n')}
<a class="all" href="../?look">All eight side by side</a>
</nav>
</div>
</main>`, script: `<script type="module" src="../page.js" data-type="${t.name}"></script>\n` });

const indexPage = () => html({ page: 'type/', up: '../', color: C.lime, title: 'Which builder type are you?', text: 'Night Owl, Starter, Loyalist or one of the other five. Your year of commits on GitHub decides.',
  body: `<main class="every">
<header>
<h1>Which builder type are you?</h1>
<p>There are eight. Your strongest habit of the year decides.</p>
<div class="go"><a class="btn" id="make" href="../?public">Find out</a></div>
${about}
</header>
<ul>
${types.map((t) => `<li><a href="${t.slug}/?look"><img src="${t.slug}/art.svg" width="264" height="302" alt=""><b>${t.name}</b><span>${t.rule[0].toUpperCase()}${t.rule.slice(1)}.</span></a></li>`).join('\n')}
</ul>
<p class="small">The percentages only count from 10 commits on.</p>
</main>`, script: '<script type="module" src="page.js"></script>\n' });

const art = (name, attributes) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 264 302" ${attributes}>${TYPE_ART[name]}</svg>`;

// The fonts of the reader's own computer, and room to spare for the wide ones. The line around it keeps it apart from a dark page.
const badge = (t) => `<svg xmlns="http://www.w3.org/2000/svg" width="232" height="56" viewBox="0 0 232 56" role="img" aria-label="${t.name}, my builder type on Commit Rewind"><title>${t.name}, my builder type on Commit Rewind</title><clipPath id="b"><rect width="232" height="56" rx="12"/></clipPath><g clip-path="url(#b)"><rect width="232" height="56" fill="${C.ink}"/>${art(t.name, 'x="0" y="0" width="56" height="56" preserveAspectRatio="xMidYMid slice"')}</g><rect x=".5" y=".5" width="231" height="55" rx="11.5" fill="none" stroke="#8b8b8b" stroke-opacity=".6"/><g font-family="-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"><text x="68" y="26" fill="#fff" font-size="18" font-weight="800">${t.name}</text><text x="68" y="43" fill="${C.lime}" font-size="11" font-weight="600">My Commit Rewind type</text></g></svg>\n`;

/**
 * The start page, with the version of src behind every file from there. A browser keeps files for ten minutes, each on its own clock, so right after
 * a release it could put an old file next to a new one. With the version in the address it never does. The import map does the same for what the files import.
 */
const startPage = () => {
  const names = readdirSync(join(ROOT, 'src')).sort(), hash = createHash('sha256');
  for (const f of names) hash.update(`${f}\n${readFileSync(join(ROOT, 'src', f), 'utf8')}\n`);
  const v = `?v=${hash.digest('hex').slice(0, 8)}`, modules = names.filter((f) => f.endsWith('.js'));
  return readFileSync(join(ROOT, 'index.html'), 'utf8')
    .replace(/<script type="importmap">.*/, () => `<script type="importmap">${JSON.stringify({ imports: Object.fromEntries(modules.map((f) => [`./src/${f}`, `./src/${f}${v}`])) })}</script>`)
    .replace(/(<link rel="modulepreload".*\n)+/, () => modules.map((f) => `<link rel="modulepreload" href="src/${f}${v}">\n`).join(''))
    .replace(/src\/style\.css[^"]*/, () => `src/style.css${v}`).replace(/src="src\/app\.js[^"]*/, () => `src="src/app.js${v}`);
};

/** Every file by its path, so a test can see if somebody forgot to run this. */
export const files = () => Object.fromEntries([['index.html', startPage()], ['type/index.html', indexPage()], ...types.flatMap((t) => [
  [`type/${t.slug}/index.html`, typePage(t)], [`type/${t.slug}/art.svg`, `${art(t.name, 'width="528" height="604"')}\n`], [`badge/${t.slug}.svg`, badge(t)]])]);

/** The pictures that X, LinkedIn, WhatsApp and Slack show with the link. X puts the title over the lower left corner, so nothing to read goes there. */
async function images() {
  const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), address = SITE.replace(/^https:\/\/|\/$/g, '');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const shoot = async (file, color, left, width, question, name) => {
    await page.setContent(`<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..900&display=block" rel="stylesheet">
      <style>*{box-sizing:border-box;margin:0}body{display:flex;height:630px;background:${color};color:${C.ink};font:800 40px/1.05 Archivo;letter-spacing:-.02em;overflow:hidden}
      .left{flex:none;width:${width}px;display:flex;flex-wrap:wrap;border-right:10px solid ${C.ink}}.left svg{display:block;flex:none}
      .right{flex:1;min-width:0;padding:48px 40px;display:flex;flex-direction:column;justify-content:space-between}
      h1{font-weight:900;line-height:.88;letter-spacing:-.045em;font-size:190px;width:min-content}.address{align-self:start;background:${C.ink};color:#fff;border-radius:99px;padding:15px 24px;font-size:27px;letter-spacing:0;white-space:nowrap}</style>
      <div class="left">${left}</div><div class="right"><div>${question}</div><h1>${name}</h1><div class="address">${address}</div></div>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const h = document.querySelector('h1'), box = document.querySelector('.right');
      for (let size = 190; size > 40 && (h.offsetWidth > box.clientWidth - 80 || h.offsetHeight > 400); size -= 2) h.style.fontSize = `${size}px`;
    });
    if (!await page.evaluate(() => document.fonts.check('900 20px Archivo') && document.fonts.size > 0)) throw new Error('The font did not load, so the pictures would look wrong.');
    await page.screenshot({ path: join(ROOT, file) });
  };
  for (const t of types) await shoot(`type/${t.slug}/og.png`, t.color, art(t.name, 'width="551" height="630"'), 561, 'Which builder type are you?', t.name);
  // Four of the eight, so they stay big enough to see in a chat.
  const some = types.filter((t) => ['night-owl', 'starter', 'builder', 'loyalist'].includes(t.slug)).map((t) => art(t.name, 'width="275.5" height="315"'));
  await shoot('type/og.png', C.lime, some.join(''), 561, 'There are eight builder types.', 'Which one are you?');
  await browser.close();
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const [path, text] of Object.entries(files())) { mkdirSync(dirname(join(ROOT, path)), { recursive: true }); writeFileSync(join(ROOT, path), text); }
  if (process.argv.includes('--images')) await images();
}
