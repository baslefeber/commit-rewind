// The share cards on the last slide: several designs to swipe through, each in the colours you pick.
// They are 1080 x 1920, the size of an Instagram story. Instagram covers about 250 px at the top and bottom, so text stays clear of that.
import { C, covers, esc, range } from './art.js';
import { SITE, fmt, hourLabel, totalText } from './share.js';
import { TYPE_ART } from './types.js';

/** The builder type card, front and back. Also used on its own slide. */
export function tarot(type) {
  return `<div><svg viewBox="0 0 264 400"><rect width="264" height="400" fill="${C.paper}"/><clipPath id="cp"><rect x="12" y="12" width="240" height="376" rx="18"/></clipPath><g clip-path="url(#cp)">${TYPE_ART[type.name]}<rect y="302" width="264" height="98" fill="${C.ink}"/></g><text x="132" y="342" text-anchor="middle" fill="#fff" font-size="28" font-weight="900" letter-spacing="-1">${esc(type.name)}</text><text x="132" y="366" text-anchor="middle" fill="${C.lime}" font-size="14" font-weight="700">${esc(type.fact)}</text></svg></div>
    <div class="back"><svg viewBox="0 0 264 400" preserveAspectRatio="none">${range(10).map((i) => i ? `<rect x="${i * 13 - 1}" y="${i * 19 - 7}" width="${266 - i * 26}" height="${414 - i * 38}" rx="18" fill="${i % 2 ? C.lime : C.mag}"/>` : `<rect width="264" height="400" fill="${C.mag}"/>`).join('')}</svg></div>`;
}

// Background, text, and two colours for the shapes.
const THEMES = [['Lime', C.lime, C.ink, C.blue, C.mag], ['Blue', C.blue, '#fff', C.lime, C.mag], ['Black', C.ink, '#fff', C.lime, C.red],
  ['Pink', C.pink, C.ink, C.red, C.blue], ['Yellow', C.yel, C.ink, C.red, C.blue], ['Paper', C.paper, C.ink, C.red, C.lime]];

const L = 90, W = 900; // left edge and width of the text

function painter(x) {
  const font = (size, weight) => { x.font = `${weight} ${size}px Archivo, "Helvetica Neue", Arial, sans-serif`; x.letterSpacing = `${weight > 800 ? size * -0.035 : 0}px`; };
  const p = {
    /** One line. It shrinks to fit until min, and is cut off after that. */
    text(t, px, py, size, color, { max = W, min = size, weight = 900, align = 'left' } = {}) {
      let s = String(t), n = size;
      for (font(n, weight); n > min && x.measureText(s).width > max; font(n, weight)) n -= 2;
      if (x.measureText(s).width > max) { while (s.length > 1 && x.measureText(`${s}…`).width > max) s = [...s].slice(0, -1).join(''); s = `${s.trimEnd()}…`; }
      x.fillStyle = color; x.textAlign = align; x.fillText(s, px, py);
    },
    /** Text stretched to an exact width and height. */
    block(t, px, py, w, h, color, widest = 9) {
      font(400, 900); x.textAlign = 'left';
      const m = x.measureText(t), up = m.actualBoundingBoxAscent, wide = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
      const sx = Math.min(w / wide, h / up * widest);
      x.save(); x.translate(px, py + h); x.scale(sx, h / up); x.fillStyle = color; x.fillText(t, m.actualBoundingBoxLeft, 0); x.restore();
    },
    box(px, py, w, h, r, color) { x.fillStyle = color; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); },
    rays(cx, cy, color) { x.fillStyle = color; range(14).forEach((i) => { const a = i * Math.PI / 7; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 2200 * Math.cos(a), cy + 2200 * Math.sin(a)); x.lineTo(cx + 2200 * Math.cos(a + 0.224), cy + 2200 * Math.sin(a + 0.224)); x.fill(); }); },
    wave(top, color, flip) { x.fillStyle = color; x.beginPath(); x.moveTo(0, 1920); x.lineTo(0, top); x.bezierCurveTo(360, top + flip * 190, 720, top - flip * 190, 1080, top); x.lineTo(1080, 1920); x.fill(); },
    async svg(code, px, py, w, h, r, box) {
      const img = new Image();
      img.src = `data:image/svg+xml,${encodeURIComponent(code.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">`))}`;
      await img.decode();
      x.save(); x.beginPath(); x.roundRect(px, py, w, h, r); x.clip(); x.drawImage(img, px, py, w, h); x.restore();
    },
  };
  return p;
}

const plain = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const top = (w) => w.projects[0];

// Every design: a name, its first colours, when it fits this year, and how to paint it. t is [name, background, text, a, b].
export const DESIGNS = [
  { name: 'My commits', theme: 0, draw(p, w, [, , fg, a, b], who) {
    p.text(`${who} ${w.year}`, L, 370, 84, fg, { min: 50 });
    p.block(totalText(w), L, 440, W, w.total > 999 ? 480 : 560, fg, 1.1); // the comma hangs below the line
    p.text(w.total === 1 ? 'commit' : 'commits', L, 1165, 190, fg);
    p.text(`on ${plain(w.activeDays, 'day')}, in ${plain(w.projects.length, 'project')}`, L, 1250, 48, fg, { weight: 700, min: 34 });
    p.wave(1370, a, 1); p.wave(1450, b, 1); p.wave(1530, C.ink, 1);
  }, foot: '#fff' },
  { name: 'Overview', theme: 1, draw(p, w, [, , fg, a, b], who) {
    p.block(String(w.year), L, 270, W, 200, a); p.block(String(w.year), L, 492, W, 100, b); p.block(String(w.year), L, 614, W, 44, a);
    p.text(`${who} year in commits`, L, 752, 58, fg, { min: 36 });
    const cols = [['Top projects', w.projects.slice(0, 5).map((q) => q.name), L, 500], [w.byTopic ? 'Top topics' : 'Top languages', w.languages.slice(0, 5).map((q) => q.name), 640, 350]];
    for (const [label, rows, px, max] of cols) if (rows.length) { p.text(label, px, 840, 32, a === C.lime ? a : fg, { weight: 700, max }); rows.forEach((r, i) => p.text(r, px, 900 + i * 60, 48, fg, { max, min: 38 })); }
    [['Commits', totalText(w)], ['Busiest hour', hourLabel(w.peakHour)], ['Builder type', w.type.name], ['Active days', fmt(w.activeDays)]].forEach(([k, v], i) => { const px = i % 2 ? 640 : L, py = 1235 + (i >> 1) * 180; p.text(k, px, py, 32, a === C.lime ? a : fg, { weight: 700 }); p.text(v, px, py + 92, 100, fg, { max: i % 2 ? 350 : 500, min: 40 }); });
  } },
  { name: 'Top project', theme: 4, async draw(p, w, [, , fg, a], who) {
    p.rays(540, 840, a);
    p.box(L, 270, W, 116, 58, C.ink); p.text(`${who} top project`, 540, 350, 62, '#fff', { max: 800, min: 38, align: 'center' });
    p.box(258, 498, 600, 600, 60, C.ink); await p.svg(covers(w.projects.map((q) => q.name))[top(w).name], 232, 472, 600, 600, 60, '0 0 100 100');
    p.box(L, 1190, W, 330, 56, C.ink); p.text(top(w).name, 540, 1335, 130, '#fff', { max: 800, min: 48, align: 'center' });
    p.text(`${plain(top(w).commits, 'commit')}, ${Math.round(top(w).commits / w.counted * 100)}% of the year`, 540, 1440, 48, C.lime, { max: 800, min: 32, weight: 700, align: 'center' });
  }, foot: C.ink, plate: true },
  { name: 'Builder type', theme: 3, async draw(p, w, [, , fg], who) {
    p.rays(540, 900, '#ffffff38');
    p.text(`${who} builder type`, 540, 350, 78, fg, { min: 42, align: 'center' });
    p.box(172, 430, 760, 1090, 64, C.ink); p.box(150, 408, 760, 1090, 64, C.paper);
    await p.svg(`<svg>${TYPE_ART[w.type.name]}</svg>`, 178, 436, 704, 770, 44, '0 0 264 289');
    p.box(178, 1190, 704, 280, 44, C.ink); p.text(w.type.name, 530, 1325, 112, '#fff', { max: 630, min: 50, align: 'center' });
    p.text(w.type.fact, 530, 1405, 46, C.lime, { max: 630, min: 28, weight: 700, align: 'center' });
  } },
  { name: 'Top 5', theme: 2, fits: (w) => w.projects.length > 1, async draw(p, w, [, , fg, a], who) {
    p.text(`${who} top projects`, L, 370, 92, fg, { min: 48 });
    const art = covers(w.projects.map((q) => q.name)), list = w.projects.slice(0, 5);
    for (const [i, q] of list.entries()) {
      const y = 450 + i * 222;
      p.text(i + 1, L + 40, y + 132, 130, i ? fg : a, { align: 'center' });
      await p.svg(art[q.name], 220, y, 180, 180, 32, '0 0 100 100');
      p.text(q.name, 440, y + 86, 68, fg, { max: 550, min: 44 }); p.text(plain(q.commits, 'commit'), 440, y + 144, 40, i ? fg : a, { max: 550, weight: 700 });
    }
  } },
  { name: 'Busiest hour', theme: 5, draw(p, w, [, , fg, a], who, x) {
    p.text(`${who} busiest hour`, L, 370, 84, fg, { min: 44 });
    p.block(hourLabel(w.peakHour), L, 430, W, 250, fg, 1.15);
    const most = Math.max(...w.hours);
    x.save(); x.translate(540, 1140);
    w.hours.forEach((h, i) => { x.save(); x.rotate(i * Math.PI / 12); const l = 18 + h / most * 200; p.box(-24, -178 - l, 48, l, 22, i === w.peakHour ? a : fg); x.restore(); });
    x.fillStyle = fg; x.beginPath(); x.arc(0, 0, 162, 0, 7); x.fill(); x.restore();
    const inside = fg === '#fff' ? C.ink : '#fff';
    [['12 am', 0, -106], ['noon', 0, 134], ['6 pm', -94, 14], ['6 am', 94, 14]].forEach(([t, dx, dy]) => p.text(t, 540 + dx, 1140 + dy, 36, inside, { weight: 800, align: 'center' }));
  } },
  { name: 'Top languages', theme: 3, fits: (w) => w.languages.length > 1, draw(p, w, [, bg, fg], who) {
    p.text(`${who} top`, L, 360, 92, fg, { min: 48 }); p.text(w.byTopic ? 'topics' : 'languages', L, 470, 130, fg);
    const list = w.languages.slice(0, 5), h = Math.min(230, 980 / list.length), looks = [[C.ink, '#fff'], [C.paper, C.ink], [C.blue, '#fff'], [C.lime, C.ink], [C.red, C.ink]].filter(([c]) => c !== bg);
    list.forEach((g, i) => { const [c, t] = looks[i % looks.length], y = 550 + i * h, inset = i * 34; p.box(L + inset, y, W - inset * 2, h - 14, 80, c); p.text(g.name, 540, y + h / 2 + 4, 78, t, { max: W - inset * 2 - 120, min: 40, align: 'center' }); p.text(plain(g.commits, 'commit'), 540, y + h / 2 + 58, 36, t, { weight: 700, align: 'center' }); });
  } },
  { name: 'Asked the AI', theme: 0, fits: (w) => !!w.talks, draw(p, w, [, bg, fg], who) {
    p.text(`What ${who === 'My' ? 'I' : 'they'} kept asking`, L, 360, 88, fg, { min: 48 }); p.text(w.talks.sources.join(' and '), L, 460, 110, fg, { min: 48 });
    const looks = [[C.blue, '#fff'], [C.red, C.ink], [C.yel, C.ink], [C.ink, '#fff'], [C.paper, C.ink]].map((l) => (l[0] === bg ? [C.mint, C.ink] : l));
    w.talks.topics.forEach((t, i) => { const y = 540 + i * 205, [c, ink] = looks[i], px = i % 2 ? L + 90 : L; p.box(px, y, W - 90, 180, 50, c); p.text(t.title, px + 44, y + 84, 70, ink, { max: W - 180, min: 40 }); p.text(t.text, px + 44, y + 142, 38, ink, { max: W - 180, min: 27, weight: 700 }); });
  } },
];

export async function drawCard(design, theme, w, friend, scale) {
  await Promise.all(['900 90px Archivo', '700 40px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), t = THEMES[theme], p = painter(x);
  cv.width = 1080 * scale; cv.height = 1920 * scale; x.scale(scale, scale);
  x.fillStyle = t[1]; x.fillRect(0, 0, 1080, 1920);
  await design.draw(p, w, t, friend ? `${w.name}'s` : 'My', x);
  const foot = SITE.replace(/^https:\/\/|\/$/g, '');
  if (design.plate) p.box(L + 60, 1572, W - 120, 84, 42, C.lime);
  p.text(foot, 540, 1627, 40, design.foot || t[2], { weight: 800, align: 'center' });
  return cv;
}

/** Fills the last slide with the cards. image() gives the chosen one in full size, onchange runs when the choice changes, use(year) shows another year of numbers in the same design and colour. */
export function cardPicker(el, w, friend) {
  const row = el.querySelector('.cards'), colors = el.querySelector('.colors');
  let items = [], cards = [];
  const picker = { w, onchange() {}, use(year) { fill(year); picker.onchange(); }, image: async () => { const cv = await drawCard(items[now].design, items[now].theme, picker.w, friend, 1); return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('The image could not be made.'))), 'image/png')); } };
  let now = 0, timer;
  row.tabIndex = 0; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Pick a card to share');
  colors.innerHTML = THEMES.map(([name, bg], i) => `<button type="button" data-c="${i}" aria-label="${name}" style="--c:${bg}"></button>`).join('');
  const paint = async (i) => { const item = items[i], { design, theme } = item, card = cards[i]; try { const cv = await drawCard(design, theme, picker.w, friend, 0.5); if (item.theme === theme) card.replaceChildren(cv); } catch { /* the full size try tells about it */ } };
  const mark = () => {
    cards.forEach((c, i) => c.setAttribute('aria-pressed', i === now));
    [...colors.children].forEach((c, i) => c.setAttribute('aria-pressed', i === items[now].theme));
  };
  const show = (i, jump) => row.scrollTo({ left: cards[i].offsetLeft - (row.clientWidth - cards[i].offsetWidth) / 2, behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  row.onscroll = () => {
    const mid = row.scrollLeft + row.clientWidth / 2;
    const near = cards.reduce((best, c, i) => (Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - mid) ? i : best), 0);
    if (near === now) return;
    now = near; mark(); clearTimeout(timer); timer = setTimeout(() => picker.onchange(), 150);
  };
  row.onclick = (e) => { const i = cards.indexOf(e.target.closest('button')); if (i >= 0) show(i); };
  row.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); show(Math.max(0, Math.min(items.length - 1, now + d))); } };
  colors.onclick = (e) => { const c = e.target.closest('button')?.dataset.c; if (c) { items[now].theme = Number(c); mark(); paint(now); picker.onchange(); } };
  const fill = (year) => {
    const before = items, chosen = items[now]?.design;
    picker.w = year; clearTimeout(timer);
    items = DESIGNS.filter((d) => !d.fits || d.fits(year)).map((design) => before.find((x) => x.design === design) || { design, theme: design.theme });
    row.innerHTML = items.map(({ design }, i) => `<button type="button" aria-label="${design.name}, card ${i + 1} of ${items.length}"></button>`).join('');
    cards = [...row.children]; now = Math.max(0, items.findIndex((x) => x.design === chosen));
    mark(); show(now, true);
    const mine = items;
    (async () => { for (const i of mine.keys()) if (mine === items) await paint(i); })();
  };
  fill(w);
  return picker;
}
