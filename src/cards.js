// The share cards on the last slide: several designs to swipe through, each in the colours you pick.
// They are 1080 x 1920, the size of an Instagram story. Instagram covers about 250 px at the top and bottom, and a feed may only show
// the middle 1080 x 1350. So everything to read sits between 340 and 1600, and only drawings run off the edges.
import { C, coverColors, covers, esc, range, teamPhoto } from './art.js';
import { pairLine } from './pairs.js';
import { SITE, fmt, hourLabel, percent, totalText } from './share.js';
import { TYPE_ART } from './types.js';

/** The builder type card, front and back. Also used on its own slide. */
export function tarot(type) {
  return `<div><svg viewBox="0 0 264 400"><rect width="264" height="400" fill="${C.paper}"/><clipPath id="cp"><rect x="12" y="12" width="240" height="376" rx="18"/></clipPath><g clip-path="url(#cp)">${TYPE_ART[type.name]}<rect y="302" width="264" height="98" fill="${C.ink}"/></g><text x="132" y="342" text-anchor="middle" fill="#fff" font-size="28" font-weight="900" letter-spacing="-1">${esc(type.name)}</text><text x="132" y="366" text-anchor="middle" fill="${C.lime}" font-size="14" font-weight="700">${esc(type.fact)}</text></svg></div>
    <div class="back"><svg viewBox="0 0 264 400" preserveAspectRatio="none">${range(10).map((i) => i ? `<rect x="${i * 13 - 1}" y="${i * 19 - 7}" width="${266 - i * 26}" height="${414 - i * 38}" rx="18" fill="${i % 2 ? C.lime : C.mag}"/>` : `<rect width="264" height="400" fill="${C.mag}"/>`).join('')}</svg></div>`;
}

// Background, text, two colours for the shapes, and the four rings of the sunburst.
const THEMES = [['Lime', C.lime, C.ink, C.blue, C.mag, [C.ink, C.blue, C.mag, C.red]], ['Blue', C.blue, '#fff', C.lime, C.mag, ['#fff', C.pink, C.mag, C.lime]],
  ['Black', C.ink, '#fff', C.lime, C.red, [C.yel, C.red, C.mag, C.blue]], ['Pink', C.pink, C.ink, C.red, C.blue, [C.ink, C.blue, C.red, C.yel]],
  ['Yellow', C.yel, C.ink, C.red, C.blue, [C.ink, C.blue, C.mag, C.red]], ['Paper', C.paper, C.ink, C.red, C.lime, [C.blue, C.mag, C.red, C.yel]]];

const L = 90, W = 900; // left edge and width of the text

function painter(x) {
  const font = (size, weight) => { x.font = `${weight} ${size}px Archivo, "Helvetica Neue", Arial, sans-serif`; x.letterSpacing = `${weight > 800 ? size * -0.035 : 0}px`; };
  const p = {
    /** One line. It shrinks to fit until min, and is cut off after that. A sentence is cut between two words. tail stays when the rest is cut. */
    text(t, px, py, size, color, { max = W, min = size, weight = 900, align = 'left', tail = '' } = {}) {
      let s = String(t), n = size;
      const wide = (v) => x.measureText(v + tail).width > max;
      for (font(n, weight); n > min && wide(s); font(n, weight)) n -= 2;
      if (wide(s)) { while (s.length > 1 && wide(`${s}…`)) s = [...s].slice(0, -1).join(''); const space = s.lastIndexOf(' '); s = `${(space > s.length * 0.6 ? s.slice(0, space) : s).replace(/[\s,.]+$/, '')}…`; }
      x.fillStyle = color; x.textAlign = align; x.fillText(s + tail, px, py);
    },
    /** True when a line fits at this size. */
    fits(t, size, weight, max = W) { font(size, weight); return x.measureText(t).width <= max; },
    /** Text stretched to an exact size, in the width of the typeface that fits best, so tall and flat words keep their shape. all counts tails like the y too. */
    poster(t, px, py, w, h, color, { widest = 1.25, all = t.includes(',') } = {}) {
      let best;
      for (const width of ['extra-condensed', 'condensed', 'normal', 'expanded']) {
        const face = `900 ${width} 400px Archivo, "Helvetica Neue", Arial, sans-serif`; x.font = face; x.letterSpacing = '-8px'; x.textAlign = 'left';
        const m = x.measureText(t), up = m.actualBoundingBoxAscent, low = all ? m.actualBoundingBoxDescent : 0, wide = m.actualBoundingBoxRight + m.actualBoundingBoxLeft;
        const off = Math.abs(Math.log(w / wide / (h / (up + low))));
        if (!best || off < best.off) best = { off, face, up, wide, left: m.actualBoundingBoxLeft, sy: h / (up + low) };
      }
      const sx = Math.min(w / best.wide, best.sy * widest);
      x.save(); x.font = best.face; x.letterSpacing = '-8px'; x.translate(px, py + best.up * best.sy); x.scale(sx, best.sy); x.fillStyle = color; x.fillText(t, best.left, 0); x.restore();
    },
    /** A sentence or two over a few lines, as big as fits, with the last line on bottom. Each sentence gets its own line when there is room for that. */
    say(t, bottom, size, color, { lines = 3, min = 44, weight = 900 } = {}) {
      let out, n = size;
      const fits = (count, apart) => {
        font(n, weight); out = [''];
        for (const word of t.split(' ')) { if (apart && /\.”?$/.test(out.at(-1)) && out.length < count) { out.push(word); continue; } const last = out.at(-1), next = last ? `${last} ${word}` : word; if (last && x.measureText(next).width > W) out.push(word); else out[out.length - 1] = next; }
        return out.length <= count && out.every((l) => x.measureText(l).width <= W);
      };
      const tries = [[2, true], [2], [lines, true], [lines]]; // two lines read faster than three
      const [count, apart] = tries.find(([c, d]) => { for (n = size; n > size * 0.82; n -= 2) if (fits(c, d)) return true; return false; }) || [lines];
      while (n > min && !fits(count, apart)) n -= 2;
      // No sentence ends with one word alone on a line, when the line above has words to spare.
      for (let i = 1; i < out.length; i++) { const above = out[i - 1].split(' '); if (!out[i].includes(' ') && above.length > 2 && !/\.”?$/.test(out[i - 1])) { const down = `${above.at(-1)} ${out[i]}`; if (p.fits(down, n, weight)) { out[i] = down; out[i - 1] = above.slice(0, -1).join(' '); } } }
      out.forEach((l, i) => p.text(l, L, bottom - (out.length - 1 - i) * n * 1.04, n, color, { weight, min: 30 }));
    },
    box(px, py, w, h, r, color) { x.fillStyle = color; x.beginPath(); x.roundRect(px, py, w, h, r); x.fill(); },
    disc(px, py, r, color) { x.fillStyle = color; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); },
    shape(color, points) { x.fillStyle = color; x.beginPath(); points.forEach(([px, py]) => x.lineTo(px, py)); x.fill(); },
    path(d, color) { x.fillStyle = color; x.fill(new Path2D(d)); },
    /** A label with its own background, a little crooked. py is its middle. */
    sticker(t, px, py, size, bg, color) {
      font(size, 800); const w = Math.min(W, x.measureText(t).width + 64);
      x.save(); x.translate(px + w / 2, py); x.rotate(-0.035); p.box(-w / 2, -size * 0.92, w, size * 1.84, size * 0.92, bg); p.text(t, 0, size * 0.35, size, color, { max: w - 50, min: 24, weight: 800, align: 'center' }); x.restore();
    },
    rays(cx, cy, color) { range(14).forEach((i) => { const a = i * Math.PI / 7; p.shape(color, [[cx, cy], [cx + 2200 * Math.cos(a), cy + 2200 * Math.sin(a)], [cx + 2200 * Math.cos(a + 0.224), cy + 2200 * Math.sin(a + 0.224)]]); }); },
    /** Paints inner, but only where mask is. */
    async window(mask, inner) {
      const cv = document.createElement('canvas'), y = cv.getContext('2d'), scale = x.getTransform().a, q = painter(y);
      cv.width = 1080 * scale; cv.height = 1920 * scale; y.scale(scale, scale);
      await inner(q); y.globalCompositeOperation = 'destination-in'; mask(q); x.drawImage(cv, 0, 0, 1080, 1920);
    },
    async pic(code, w, h = w, box = '0 0 100 100') {
      const img = new Image();
      img.src = `data:image/svg+xml,${encodeURIComponent(code.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box}">`))}`;
      await img.decode();
      return img;
    },
    async svg(code, px, py, w, h, r, box) {
      const img = await p.pic(code, w, h, box);
      x.save(); x.beginPath(); x.roundRect(px, py, w, h, r); x.clip(); x.drawImage(img, px, py, w, h); x.restore();
    },
  };
  return p;
}

const plain = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const best = (w) => w.projects[0];
/** A name that was hidden on purpose. The cards make a joke of it instead of printing "Private project 1". */
const secret = (name) => /^Private project \d+$/.test(name);
/** Without the username on the card, a project like name.github.io would still tell it. */
const tells = (w) => !!w.unsigned && w.name.length > 2 && best(w).name.toLowerCase().includes(w.name.toLowerCase());
/** Which commits everything but the total is about, when that is not all of them. w.sampled comes from buildStats. */
const partOf = (w) => ({ latest: `latest ${plain(w.counted, 'commit')}`, public: `private and latest ${fmt(w.recent || 0)} public commits`, tools: `${plain(w.hand, 'own commit')} and ${fmt(w.typed)} by AI tools`, some: `${plain(w.counted, 'commit')} GitHub could find` }[w.sampled]);
/** The same thing for the text of a post, which has no small print. */
const latest = (w, me) => (w.sampled ? ` Counted from ${w.sampled === 'some' || (w.sampled === 'tools' && !me) ? 'the' : me ? 'my' : 'their'} ${partOf(w)}.` : '');
/** One hour that clearly stands out. With a handful of commits, or a tie, there is none. */
const hasPeak = (w) => { const m = Math.max(...w.hours); return m > 4 && w.hours.filter((h) => h === m).length === 1; };
const CITY = 100; // more towers than this do not fit
const art = (w) => covers([...new Set([...w.projects.map((q) => q.name), ...w.firsts])]);
const during = (w, list) => list.reduce((n, h) => n + w.hours[h], 0);
const isLate = (h) => h > 22 || h < 5;
/** The other half of the pair card. The link of somebody who signed in has no name. */
const mate = (w) => w.pair.name || 'a friend';
/** I, or a friend by name when the name is short enough to be read. */
const subject = (w, me) => (me ? 'I' : [...w.name].length < 13 ? w.name : 'They');

/** How often a commit came by, day and night, like "12 hours". */
export function pace(w) {
  const minutes = w.days.length * 1440 / w.total;
  const [n, unit] = minutes >= 2160 ? [minutes / 1440, 'day'] : minutes >= 90 ? [minutes / 60, 'hour'] : [minutes, 'minute'];
  return Math.round(n) > 1 ? `${Math.round(n)} ${unit}s` : unit;
}

// The jokes. Each one is only used when the numbers make it true. me is false on the card of a friend.
const JOKES = {
  commits: (w) => (w.total === 1 ? 'Quality over quantity.' : w.about === '+' ? 'And that is not even all of them.' : `One every ${pace(w)}. ${w.days.length / w.total >= 2 ? 'You cannot rush these things.' : 'Sleep included.'}`),
  started: (n, me) => (n === 1 ? 'Just the one. Nobody saw that coming.' : n < 10 ? 'Please do not ask how many are finished.' : me ? 'I can stop whenever I want.' : 'They can stop whenever they want.'),
  worked: (me) => (me ? 'And only one of me.' : 'Nobody knows how they keep track.'),
  hour: (w, me) => { const late = during(w, [23, 0, 1, 2, 3, 4]); return isLate(w.peakHour) ? `${me ? 'I' : 'They'} should have been asleep.` : w.peakHour < 8 ? `Nobody made ${me ? 'me' : 'them'} do this.` : late ? `Plus ${fmt(late)} after 11\u00a0pm, for one last fix.` : `Not one after 11\u00a0pm. ${me ? 'I' : 'They'} have a bedtime.`; },
  word: (w, me) => (/^(fix|bug|error|crash)/.test(w.word.word) ? 'It works now. Probably.' : `${me ? 'I' : 'They'} stand by every one.`),
};

/** The names of the tools that did the work, for in front of a verb. Two long names do not fit on a card. whose is Your, My or Their. */
export const toolNames = ({ tools }, whose) => { const names = tools.map((t) => t.name).join(' and '); return tools.length > 2 || names.length > 19 ? `${whose} AI tools` : names; };
/** The share of the tools in the year, as a round number. It is only 100 when that is all of it. */
export const aiPart = ({ ai, counted }) => (ai.since && ai.commits < counted ? Math.min(99, Math.round(ai.share * 100)) : percent(ai.commits, counted));
/** A day in a few letters, like 4 Sep. */
const shortDay = (iso) => `${Number(iso.slice(8))} ${'JanFebMarAprMayJunJulAugSepOctNovDec'.slice(iso.slice(5, 7) * 3 - 3, iso.slice(5, 7) * 3)}`;
/** The joke about who did what, for you, I or they. The person is always the one in charge. */
export function toolJoke(w, who) {
  const p = aiPart(w), I = who === 'I' ? 'I' : who[0].toUpperCase() + who.slice(1), self = { you: 'yourself', I: 'myself', they: 'themselves' }[who];
  if (w.ai.helped) return `${w.ai.tools.length > 1 ? 'They all' : 'It'} asked for credit. ${I} gave it.`;
  return p === 100 ? `${I} did the talking. Somebody has to.` : p >= 75 ? `${I} had the ideas. Typing is for robots.` : p >= 45 ? `That is called teamwork. ${I} picked the team.`
    : p >= 20 ? `${I} kept the fun parts for ${self}.` : 'The rest is all handmade.';
}

/** The lines of the facts label: [what, how much]. Things that say nothing about this person stay out. */
function factRows(w) {
  const part = (n, of = w.counted) => percent(n, of), all = !w.sampled; // part of a year has no real streak or break
  return [['Builder type', w.type.name.slice(4)], w.type.also && ['Traces of', w.type.also], w.ai && !w.ai.helped && ['Added AI', aiPart(w), '%'], ['After 10 pm', w.hand && part(during(w, [22, 23, 0, 1, 2, 3]), w.hand), '%'], ['On weekends', part(w.weekend), '%'],
    w.projects.length > 1 && ['In one project', part(best(w).commits), '%'], ['New projects', w.firsts.length], all && w.streak?.days > 2 && ['Longest streak', w.streak.days, ' days'],
    all && w.quiet?.days > 4 && ['Longest break', w.quiet.days, ' days'], hasPeak(w) && ['Best served at', hourLabel(w.peakHour)]]
    .filter((r) => r && r[1]).slice(0, 7).map(([k, v, unit = '']) => [k, (typeof v === 'number' ? fmt(v) : v) + unit]);
}

/** A block tower per project on one square of land, each built from its own cover art. The more commits, the more blocks. */
async function paintCity(p, w, [, bg, fg, a, b], x) {
  const list = w.projects.slice(0, CITY), side = Math.ceil(Math.sqrt(list.length)), drawn = art(w);
  const half = Math.min(130, 450 / side), q = half * 0.86, high = q * 0.55; // half a square wide, half a block wide, one block high
  const back = 1316 - side * half, room = Math.max(1, Math.min(14, Math.floor((back + half / 2 - q / 2 - 625) / high)));
  const step = [1, 10, 100, 1000, 1e4, 1e5].flatMap((s) => [1, 2, 3, 4, 5, 6, 8].map((m) => m * s)).find((s) => list[0].commits / s <= room);
  p.disc(540, 905, 440, b);
  const edge = side * half + 24, mid = back + side * half / 2;
  for (const c of bg === C.ink ? [a, '#0b0b0b73'] : [C.ink]) p.shape(c, [[540 - edge, mid], [540, mid + edge / 2], [540 + edge, mid], [540 + edge, mid + 46], [540, mid + edge / 2 + 46], [540 - edge, mid + 46]]); // black land is lost on a black card
  p.shape(a, [[540 - edge, mid], [540, mid - edge / 2], [540 + edge, mid], [540, mid + edge / 2]]);
  const cells = range(side * side).map((i) => [i % side, Math.floor(i / side)]).sort((c, d) => c[0] + c[1] - d[0] - d[1] || Math.abs(c[0] - c[1]) - Math.abs(d[0] - d[1]) || c[0] - d[0]);
  for (const [k, [i, j]] of cells.entries()) {
    const cx = 540 + (i - j) * half, cy = back + (i + j + 1) * half / 2, one = list[k];
    if (!one) { p.box(cx - q * 0.07, cy - q * 0.5, q * 0.14, q * 0.55, 0, C.ink); p.disc(cx, cy - q * 0.72, q * 0.36, C.mint); continue; } // room left over is for a tree
    const img = await p.pic(drawn[one.name], 300), t = Math.ceil(one.commits / step) * high;
    const face = (m, shade) => { x.save(); x.transform(...m); x.drawImage(img, 0, 0, 100, 100); if (shade) { x.fillStyle = shade; x.fillRect(0, 0, 100, 100); } x.restore(); };
    p.shape('#0b0b0b55', [[cx - q, cy], [cx, cy + q / 2], [cx + q * 1.35, cy - q * 0.18], [cx + q * 0.35, cy - q * 0.68]]);
    for (let up = high; up < t + 1; up += high) {
      p.shape(coverColors(one.name)[0], [[cx - q, cy - up], [cx, cy + q / 2 - up], [cx + q, cy - up], [cx + q, cy - up + high], [cx, cy + q / 2 - up + high], [cx - q, cy - up + high]]);
      face([q / 100, q / 200, 0, high / 100, cx - q, cy - up]); face([q / 100, -q / 200, 0, high / 100, cx, cy + q / 2 - up], '#0b0b0b59');
    }
    face([q / 100, q / 200, -q / 100, q / 200, cx, cy - q / 2 - t], '#ffffff30');
    if (!k) { p.box(cx - 5, cy - t - 84, 10, 84, 5, fg); p.shape(b === C.mag ? C.yel : C.mag, [[cx + 5, cy - t - 84], [cx + 88, cy - t - 58], [cx + 5, cy - t - 32]]); }
  }
}

/** Every day of the year is a ray around the total, as long as the day was busy. */
function paintSun(p, w, [, , fg, , , rings], x) {
  const cy = 745, hub = 290, slots = w.year % 4 ? 365 : 366, most = w.topDays[0].commits, half = Math.PI / slots * 0.74 * Math.min(2, Math.max(1, 80 / w.activeDays));
  const fire = x.createRadialGradient(540, cy, hub, 540, cy, 1000);
  [[0, 0], [0.14, 0], [0.14, 1], [0.36, 1], [0.36, 2], [0.62, 2], [0.62, 3], [1, 3]].forEach(([at, i]) => fire.addColorStop(at, rings[i]));
  w.days.forEach((n, i) => {
    const a = (i + 0.5) / slots * Math.PI * 2 - Math.PI / 2, r0 = hub + 20, r1 = r0 + 30 + (n / most) ** 0.75 * 680, at = (r, d) => [540 + r * Math.cos(a + d), cy + r * Math.sin(a + d)];
    if (n) p.shape(fire, [at(r0, -half), at(r1, -half * 0.85), at(r1, half * 0.85), at(r0, half)]); else p.disc(...at(r0, 0), 2.4, fire);
  });
  'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').forEach((m, i) => { const a = (i + 0.5) / 12 * Math.PI * 2, low = Math.cos(a) < -0.1; x.save(); x.translate(540, cy); x.rotate(low ? a + Math.PI : a); p.text(m, 0, low ? hub - 6 : 18 - hub, 26, fg, { weight: 800, align: 'center' }); x.restore(); });
}

/** A gold cup with the cover art of the biggest project in it. */
async function paintCup(p, w, [, bg, , a], x) {
  const pale = bg === C.yel, gold = pale ? C.paper : C.yel, dark = pale ? '#ffd9a8' : '#f59a1f', confetti = [C.red, C.mag, C.mint, C.lime, C.blue].filter((c) => c !== bg);
  p.rays(540, 810, pale ? '#ffffff55' : bg === C.ink ? '#ffffff1c' : bg === C.paper ? '#ffc53d66' : '#ffffff30');
  x.save(); x.translate(540, 340); x.scale(0.92, 0.92); x.translate(-540, -345); // the numbers below come from a slightly bigger drawing
  p.box(L, 345, W, 130, 65, bg === C.ink ? gold : C.ink); p.text('Project of the year', 540, 436, 78, bg === C.ink ? C.ink : '#fff', { max: 800, align: 'center' });
  range(34).forEach((i) => { const px = 40 + i * 397 % 1000, py = 520 + i * 229 % 600; if (py > 545 && Math.abs(px - 540) < (py > 900 ? 260 : 425)) return; x.save(); x.translate(px, py); x.rotate(i * 1.7); p.box(-22, -12, 44, 24, 6, confetti[i % confetti.length]); x.restore(); });
  const cup = (main, rim) => {
    x.strokeStyle = main; x.lineWidth = 46; [-1, 1].forEach((d) => { x.beginPath(); x.ellipse(540 + d * 262, 735, 112, 128, 0, 0, 7); x.stroke(); });
    p.path('M260 590H820C820 800 770 950 610 1000L600 1080Q610 1110 690 1130V1200H390V1130Q470 1110 480 1080L470 1000C310 950 260 800 260 590Z', main);
    p.box(232, 556, 616, 74, 37, rim);
  };
  x.save(); x.translate(24, 24); cup(C.ink, C.ink); x.restore(); cup(gold, dark);
  x.save(); x.beginPath(); x.rect(610, 630, 400, 480); x.clip(); x.globalAlpha = 0.55; p.path('M720 590H820C820 800 770 950 610 1000Q730 850 720 590Z', dark); x.restore();
  p.path('M300 660Q306 800 372 890L396 872Q340 790 334 660Z', '#ffffffb0'); p.disc(540, 790, 172, C.ink);
  await p.svg(art(w)[best(w).name], 384, 634, 312, 312, 156, '0 0 100 100');
  p.box(L + 24, 1194, W, 330, 40, '#0b0b0b66'); p.box(L, 1170, W, 330, 40, C.ink); p.box(L + 22, 1192, W - 44, 286, 24, C.paper);
  // A long name goes over two lines, split where it splits best.
  const name = secret(best(w).name) || tells(w) ? 'Top secret' : best(w).name, far = (at) => Math.abs(at - name.length / 2), breaks = [...name.matchAll(/[-_ .](?=.)/g)].map((m) => m.index + 1).sort((c, d) => far(c) - far(d));
  if (name.length > 19 && breaks.length) [name.slice(0, breaks[0]), name.slice(breaks[0])].forEach((line, i) => p.text(line.trim(), 540, 1282 + i * 82, 84, C.ink, { max: 790, min: 40, align: 'center' }));
  else p.text(name, 540, 1355, 140, C.ink, { max: 790, min: 46, align: 'center' });
  const n = best(w).commits;
  p.text(w.sampled ? `${fmt(n)} of the ${w.sampled === 'latest' ? 'latest ' : ''}${fmt(w.counted)} commits counted` : n < w.counted ? `${plain(n, 'commit')}, ${percent(n, w.counted) || 'less than 1'}% of the year` : n === 1 ? 'The only commit of the year' : `All ${fmt(n)} commits of the year`, 540, 1438, 50, C.ink, { max: 790, min: 32, weight: 700, align: 'center' });
  x.restore();
}

/**
 * Every design: name, theme (its first colours, a number or worked out from the year), fits (when it says something about this year),
 * post (the text of a post, which has no project names in it, although the most used word can be part of one) and draw. t is [name, background, text, a, b, rings], me is false for a friend.
 * names: 'project' when it prints the name of a project, 'word' when it prints the most used word, 'talks' when it prints the topics. notes: it says by itself that only part of the commits were counted. foot: the colour of the last two lines.
 */
export const DESIGNS = [
  { name: 'Builder type', theme: (w) => ({ 'The Early Bird': 3, 'The Loyalist': 4, 'The Explorer': 3, 'The Regular': 4 }[w.type.name] || 0), post: (w, me) => `${me ? "I'm" : `${w.name} is`} ${w.type.name}. ${w.type.fact}.${latest(w, me)}`, async draw(p, w, [, bg, fg], me) {
    await p.svg(`<svg>${TYPE_ART[w.type.name]}</svg>`, 0, 0, 1080, 1920, 0, '0 16 264 469.4');
    p.box(0, 1040, 1080, 880, 0, bg); p.box(0, 1028, 1080, 14, 0, C.ink);
    p.sticker(w.type.fact, L - 12, 1034, 52, ...(bg === C.ink ? [C.lime, C.ink] : [C.ink, C.lime]));
    p.text(me ? `In ${w.year} I was` : `In ${w.year} ${subject(w, me).replace('They', 'they')} ${subject(w, me) === 'They' ? 'were' : 'was'}`, L, 1158, 48, fg, { min: 34, weight: 800 });
    p.poster(w.type.name, L, 1182, W, 118, fg, { widest: 9 });
    p.say(me ? w.type.me : w.type.about, 1448, 46, fg, { weight: 700, lines: 2, min: 36 });
  } },
  { name: 'Projects', theme: () => 1, fits: (w) => w.firsts.length > 0 || w.projects.length > 1, post: (w, me) => (w.firsts.length ? `${subject(w, me)} started ${plain(w.firsts.length, 'new project')} in ${w.year}. ${JOKES.started(w.firsts.length, me)}${latest(w, me)}` : `${subject(w, me)} worked on ${plain(w.projects.length, 'project')} in ${w.year}. ${JOKES.worked(me)}${latest(w, me)}`), async draw(p, w, [, , fg, a], me) {
    const fresh = w.firsts.length, n = fresh || w.projects.length, drawn = art(w), names = fresh ? w.firsts : w.projects.map((q) => q.name);
    const number = (q, dx, dy, color) => q.poster(fmt(n), L + 12 + dx, 482 + dy, W - 40, 470, color, { widest: 1.6 });
    p.text(`${subject(w, me)} ${fresh ? 'started' : 'worked on'}`, L, 437, 132, fg, { min: 70 });
    for (let i = 34; i > 0; i -= 2) number(p, i, i, a);
    for (let i = 0; i < 16; i++) number(p, Math.cos(i * Math.PI / 8) * 12, Math.sin(i * Math.PI / 8) * 12, fg);
    // The number is a window on the drawings of the projects.
    await p.window((q) => number(q, 0, 0, '#000'), async (q) => { for (let i = 0; i < 15; i++) await q.svg(drawn[names[(i + (i / 5 | 0) * 2) % names.length]], L + (i % 5) * 181 - 2, 472 + (i / 5 | 0) * 181, 182, 182, 0, '0 0 100 100'); });
    p.poster(`${fresh ? 'new ' : ''}project${n === 1 ? '' : 's'}`, L, 1020, W, 125, fg, { widest: 1.4 });
    p.say(fresh ? JOKES.started(n, me) : JOKES.worked(me), 1440, 92, fg === C.ink ? fg : a);
  } },
  { name: 'Busiest hour', theme: () => 2, fits: hasPeak, post: (w, me) => `${me ? 'My' : `${w.name}'s`} busiest hour to code: ${hourLabel(w.peakHour)}. ${JOKES.hour(w, me)}${latest(w, me)}`, draw(p, w, [, bg, fg, a, b], me) {
    const h = w.peakHour, name = subject(w, me), [n, half] = hourLabel(h).split('\u00a0'), light = b === C.blue ? a : b;
    if (isLate(h)) { p.disc(745, 385, 330, light); p.disc(615, 315, 290, bg); } else p.disc(540 + (h - 13) * 50, 510 + Math.abs(h - 13) * 50, 450, light); // the sun follows the clock
    p.text(`${name} ${name === 'I' || name === 'They' ? 'peak' : 'peaks'} at`, L, 437, 132, fg, { min: 70 });
    p.poster(n, L, 485, W, 410, fg, { widest: 1.6 }); p.poster(half, L, 935, W, 150, fg, { widest: 2.2 });
    p.say(`${w.typed ? `${fmt(w.hours[h])} of ${me ? 'my' : 'their'} own commits` : plain(w.hours[h], 'commit')} in that hour. ${JOKES.hour(w, me)}`, 1440, 84, fg);
  } },
  { name: 'Builder facts', theme: () => 4, names: 'word', notes: true, fits: (w) => factRows(w).length > 2, post: (w, me) => `${me ? 'My' : `${w.name}'s`} builder facts. ${factRows(w).filter(([, v]) => v !== 'Builder').slice(0, 4).map(([k, v]) => `${k}: ${v}.`).join(' ')}${latest(w, me)}`, draw(p, w) {
    const l = 134, r = 946, wide = r - l, line = (y, h) => p.box(l, y, wide, h, 0, C.ink);
    p.rays(540, 850, '#ffffff38');
    p.box(L + 18, 358, W, 1070, 0, C.ink); p.box(L, 340, W, 1070, 0, C.ink); p.box(L + 8, 348, W - 16, 1054, 0, '#fff');
    p.poster('Builder facts', l, 382, wide, 108, C.ink); line(512, 4);
    p.text('Serving size', l, 566, 46, C.ink, { weight: 700 }); p.text(`1 year (${w.year})`, r, 566, 46, C.ink, { align: 'right' }); line(588, 20);
    p.text(w.total === 1 ? 'Commit' : 'Commits', l, 704, 88, C.ink); p.text(totalText(w), r, 706, 124, C.ink, { max: 385, min: 50, align: 'right' }); line(728, 10);
    if (w.sampled) p.text(`Below: ${partOf(w)}`, l, 778, 36, C.ink, { max: wide, min: 28, weight: 700 });
    const rows = factRows(w), from = w.sampled ? 788 : 738, h = Math.min(150, (1234 - from) / rows.length), end = from + rows.length * h, size = Math.min(66, h * 0.72);
    rows.forEach(([k, v], i) => { const y = from + i * h; if (i) line(y, 3); p.text(k, l, y + h / 2 + size * 0.35, size, C.ink, { weight: 700, max: 470 }); p.text(v, r, y + h / 2 + size * 0.35, size, C.ink, { max: 400, min: 30, align: 'right' }); });
    line(end, 20);
    const kinds = w.languages.slice(0, 4).map((g) => g.name), list = () => `${w.byTopic ? 'Topics' : 'Ingredients'}: ${kinds.join(', ')}.`, word = w.word?.count > 2 && `May contain “${w.word.word}”.`, left = 1402 - end - 20;
    while (kinds.length > 1 && !p.fits(list(), 36, 700, wide)) kinds.pop(); // one less reads better than half a name
    const last = [kinds.length && [list(), 42, 700], word ? [word, 58, 900] : [`Made in ${w.year}.`, 58, 900]].filter(Boolean);
    last.forEach(([t, big, weight], i) => p.text(t, l, end + 20 + left * (last.length > 1 ? [0.37, 0.82][i] : 0.62), big, C.ink, { max: wide, min: 28, weight }));
  } },
  { name: 'Most used word', theme: () => 3, names: 'word', fits: (w) => w.word?.count > 4, post: (w, me) => `${fmt(w.word.count)} of ${me ? 'my' : `${w.name}'s`} commit messages say “${w.word.word}”. ${JOKES.word(w, me)}${latest(w, me)}`, draw(p, w, [, , fg, a, b], me) {
    let y = -36;
    [60, 90, 130, 180, 315, 180, 90].forEach((h, i) => { p.poster(w.word.word, 18, y, 1044, h, i === 4 ? fg : [a, b][i % 2], { widest: 9, all: true }); y += h + 14; });
    p.say(`${fmt(w.word.count)} of ${me ? 'my' : 'their'} commit messages say “${w.word.word}”. ${JOKES.word(w, me)}`, 1440, 84, fg);
  } },
  { name: 'Every day', theme: () => 2, notes: true, fits: (w) => w.activeDays >= 40, foot: (t) => (t[1] === C.lime ? '#fff' : C.ink), post: (w, me) => `${me ? 'My' : `${w.name}'s`} ${w.year}: ${totalText(w)} commits. ${JOKES.commits(w)}`, draw(p, w, t, me, x) {
    const [, , fg, a] = t, ink = this.foot(t);
    paintSun(p, w, t, x);
    const total = totalText(w), wide = Math.min(490, total.length * 160);
    p.poster(total, 540 - wide / 2, 600, wide, 180, fg, { widest: 9 }); p.text('commits', 540, 860, 84, fg, { align: 'center' }); p.text(`in ${w.year}`, 540, 924, 46, fg, { weight: 800, align: 'center' });
    p.box(0, 1172, 1080, 748, 0, a); p.box(0, 1160, 1080, 14, 0, C.ink);
    p.text(w.sampled ? `Every ray is a day, from the ${partOf(w)}.` : `Every ray is a day of ${me ? 'my' : 'their'} year.`, L, 1254, 46, ink, { weight: 700, min: 30 });
    p.say(JOKES.commits(w), 1440, 84, ink);
  } },
  { name: 'Commits', theme: () => 0, notes: true, fits: (w) => w.activeDays < 40, post: (w, me) => `${me ? 'My' : `${w.name}'s`} ${w.year}: ${totalText(w)} ${w.total === 1 ? 'commit' : 'commits'}. ${JOKES.commits(w)}`, draw(p, w, [, bg, fg, a, b]) {
    const t = totalText(w), h = t.length > 4 ? 420 : 520, y = 900 - h;
    for (let i = 6; i > 0; i--) p.poster(t, L, y - i * 100, W, h, [b, a][i % 2]);
    for (let i = 0; i < 16; i++) p.poster(t, L + Math.cos(i * Math.PI / 8) * 12, y + Math.sin(i * Math.PI / 8) * 12, W, h, bg);
    p.poster(t, L, y, W, h, fg); p.poster(w.total === 1 ? 'commit' : 'commits', L, 950, W, 150, fg, { widest: 1.4 });
    p.say(JOKES.commits(w), 1440, 92, fg);
  } },
  { name: 'The city', theme: () => 5, fits: (w) => w.projects.length > 2, post: (w, me) => `${me ? 'My' : `${w.name}'s`} ${w.year} as a city. ${plain(w.projects.length, 'project')}, ${w.projects.length > CITY ? `and these are the ${CITY} biggest` : 'one tower each'}.${latest(w, me)}`, async draw(p, w, t, me, x) {
    const n = w.projects.length, fresh = w.firsts.length;
    await paintCity(p, w, t, x);
    p.poster(plain(n, 'project'), L, 340, W, 155, t[2], { widest: 1.5 });
    p.text(n > CITY ? `These are the ${CITY} biggest.` : fresh > 1 ? `${fresh >= n ? 'All' : fmt(fresh)} of them started this year.` : 'The taller, the more commits.', L, 1450, 66, t[2], { min: 40 });
  } },
  { name: 'Project of the year', theme: (w) => (w.projects.length < 3 ? 5 : 1), names: 'project', notes: true, post: (w, me) => `${me ? 'My' : `${w.name}'s`} project of the year took ${plain(best(w).commits, 'commit')}.${latest(w, me)}`, draw: (p, w, t, me, x) => paintCup(p, w, t, x) },
  { name: 'Asked the AI', theme: () => 0, names: 'talks', notes: true, fits: (w) => !!w.talks, post: (w, me) => `What ${me ? 'I' : 'they'} kept asking ${w.talks.sources.join(' and ')} in ${w.year}.`, draw(p, w, [, bg, fg], me) {
    p.text(`What ${me ? 'I' : 'they'} kept asking`, L, 408, 92, fg, { min: 48 }); p.text(w.talks.sources.join(' and '), L, 500, 84, fg, { min: 48 });
    const looks = [[C.blue, '#fff'], [C.red, C.ink], [C.yel, C.ink], [C.ink, '#fff'], [C.paper, C.ink]].map((l) => (l[0] === bg ? [C.mint, C.ink] : l)), h = 910 / w.talks.topics.length;
    w.talks.topics.forEach((t, i) => { const y = 550 + i * h, [c, ink] = looks[i % 5], mid = y + Math.min(h, 240) / 2; p.box(0, y, 1080, h + 1, 0, c); p.text(t.title, L, t.text ? mid + 4 : mid + 26, 76, ink, { min: 44 }); if (t.text) p.text(t.text, L, mid + 62, 46, ink, { min: 34, weight: 700 }); });
  } },
  { name: 'Made with AI', theme: () => 3, fits: (w) => !!w.ai, post: (w, me) => `${toolNames(w.ai, me ? 'My' : 'Their')} ${w.ai.helped ? 'helped with' : 'made'} ${fmt(w.ai.commits)} of ${me ? 'my' : `${w.name}'s`} commits in ${w.year}. ${toolJoke(w, me ? 'I' : 'they')}${latest(w, me)}`, async draw(p, w, [, bg, fg, a, b], me) {
    const { commits: n, tools, helped } = w.ai, colors = [a, C.yel, C.mint, C.red, C.lime].filter((c, i) => c !== bg && c !== b && (!i || c !== a)), all = n === w.counted;
    p.text(`${toolNames(w.ai, me ? 'My' : 'Their')} ${helped ? 'helped with' : 'made'}`, L, 420, 120, fg, { min: 56 });
    p.poster(fmt(n), L, 456, W, 235, fg, { widest: 2.6 });
    p.text(all ? 'commits. That is all of them.' : w.ai.since ? `commits, ${aiPart(w)}% of all since ${shortDay(w.ai.since)}` : w.sampled ? `of the ${fmt(w.counted)} commits we could read` : `of ${me ? 'my' : 'their'} ${fmt(w.counted)} commits`, L, 766, 66, fg, { min: 40 });
    p.disc(540, 1245, 450, b);
    await p.svg(teamPhoto(aiPart(w) / 100, tools, colors, C.paper), 195, 795, 690, 569, 0, '0 0 400 330');
    p.box(0, 1290, 1080, 630, 0, bg); p.box(0, 1278, 1080, 14, 0, bg === C.ink ? '#fff' : C.ink);
    p.say(toolJoke(w, me ? 'I' : 'they'), 1448, 74, fg, { lines: 2 });
  } },
  // Only for whoever came in through the link of a friend. Their own type is on the left, in the order of the title.
  { name: 'You two', theme: () => 1, fits: (w) => !!w.pair, post: (w) => `${w.pair.name || 'A friend'} and I are ${w.pair.type} and ${w.type.name}. ${pairLine(w.type.name, w.pair.type)}`, async draw(p, w, [, bg, fg], me, x) {
    const title = `You and ${mate(w)}`, wide = 440, high = 640, edge = 20;
    p.rays(540, 850, bg === C.ink ? '#ffffff1c' : bg === C.paper ? '#ffc53d66' : '#ffffff30');
    if (p.fits(title, 88, 900)) p.text(title, L, 437, 132, fg, { min: 88 }); else { p.text('You and', L, 388, 66, fg); p.poster(mate(w), L, 412, W, 62, fg, { all: false }); }
    for (const [i, type] of [w.type.name, w.pair.type].entries()) {
      const left = -wide / 2, top = -high / 2, inner = wide - edge * 2, art = inner * 302 / 264;
      x.save(); x.translate(540 + (i ? 226 : -226), 850 + (i ? 14 : -14)); x.rotate(i ? 0.055 : -0.055);
      p.box(left + 14, top + 14, wide, high, 44, bg === C.ink ? '#ffffff40' : C.ink); p.box(left, top, wide, high, 44, bg === C.paper ? '#fff' : C.paper);
      p.box(left + edge, top + edge, inner, high - edge * 2, 28, C.ink); await p.svg(`<svg>${TYPE_ART[type]}</svg>`, left + edge, top + edge, inner, art, [28, 28, 0, 0], '0 0 264 302');
      p.text(type, 0, top + edge + art + (high - edge * 2 - art) / 2 + 19, 56, '#fff', { max: inner - 40, min: 40, align: 'center' });
      x.restore();
    }
    p.say(pairLine(w.type.name, w.pair.type), 1440, 76, fg);
  } },
];

/** The cards that say something about this year, best one first. The two of you come before everything. Whoever builds with AI tools for a good part starts with that, right after the type. Night people start with their hour, somebody with one or two projects with the cup. */
export function lineUp(w) {
  const second = w.projects.length < 3 ? 'Project of the year' : isLate(w.peakHour) ? 'Busiest hour' : '';
  const place = (d) => (d.name === 'You two' ? -1 : d.name === 'Builder type' ? 0 : d.name === 'Made with AI' && aiPart(w) >= 20 ? 1 : d.name === second ? 2 : 3);
  return DESIGNS.filter((d) => !d.fits || d.fits(w)).sort((c, d) => place(c) - place(d));
}

/** Waits for the typeface, which loads after the page is on screen. After three seconds the cards do without it. */
let typeface;
const fontReady = () => (typeface ||= Promise.race([(async () => {
  const link = document.getElementById('font');
  if (link?.media === 'print') await new Promise((ok) => { link.addEventListener('load', ok); link.addEventListener('error', ok); });
  await Promise.all(['900 90px Archivo', '700 40px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
})(), new Promise((ok) => setTimeout(ok, 3000))]));

export async function drawCard(design, theme, w, friend, scale) {
  await fontReady();
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), t = THEMES[theme], p = painter(x);
  cv.width = 1080 * scale; cv.height = 1920 * scale; x.scale(scale, scale);
  x.fillStyle = t[1]; x.fillRect(0, 0, 1080, 1920);
  await design.draw(p, w, t, !friend, x);
  const color = design.foot?.(t) || t[2], note = w.sampled && !design.notes ? `, ${partOf(w)}` : '';
  p.text(w.unsigned && !friend ? w.year : w.name, L, 1530, 44, color, { min: 24, tail: w.unsigned && !friend ? note : `, ${w.year}${note}` });
  p.text(`Make yours: ${SITE.replace(/^https:\/\/|\/$/g, '')}`, L, 1586, 44, color, { min: 30, weight: 700 });
  return cv;
}

/** The middle of a card, 1080 x 1350, for a post on X or LinkedIn. Those cut a story off themselves, or show it tiny. */
function cropPost(card) {
  const cv = document.createElement('canvas'), k = card.width / 1080;
  cv.width = card.width; cv.height = 1350 * k; cv.getContext('2d').drawImage(card, 0, -285 * k);
  return cv;
}

/**
 * Fills the last slide with the cards. image(post) gives the chosen one in full size, or cropped for a post, and text() what goes with it. names() is { project } or { word } when it shows
 * the real name of a private project, or a word from one, and { word, said: true } for a word that is only in private commits. onturn runs the moment another card is chosen, onchange when the image can be drawn, use(year) shows another year of numbers in the same design and colour.
 */
export function cardPicker(el, w, friend) {
  const row = el.querySelector('.cards'), colors = el.querySelector('.colors'), which = el.querySelector('.which');
  let items = [], cards = [];
  const picker = {
    w, onturn() {}, onchange() {}, text: () => items[now].design.post(picker.w, !friend), names() {
      const kind = items[now].design.names, { word, talks } = picker.w, project = best(picker.w);
      if (kind === 'word') return word?.count > 2 && (word.fromPrivate ? { word: word.word } : word.inPrivate && { word: word.word, said: true });
      return kind === 'talks' ? talks.secret && { word: talks.secret } : kind && project.secret && !tells(picker.w) && { project: project.name };
    },
    card: () => items[now].design.name,
    use(year) { row.classList.add('dealt'); fill(year); picker.onchange(); },
    async image(post) { const cv = await drawCard(items[now].design, items[now].theme, picker.w, friend, 1); return new Promise((ok, no) => (post ? cropPost(cv) : cv).toBlob((b) => (b ? ok(b) : no(new Error('The image could not be made.'))), 'image/png')); },
  };
  let now = 0, timer, aim = 0, aimed = -1e4; // aim: where the arrow keys are heading, while the row is still moving
  row.tabIndex = 0; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Pick a card to share');
  colors.innerHTML = THEMES.map(([name, bg], i) => `<button type="button" data-c="${i}" aria-label="${name}" style="--c:${bg}"></button>`).join('');
  const paint = async (i) => { const item = items[i], { design, theme } = item, card = cards[i]; try { const cv = await drawCard(design, theme, picker.w, friend, 0.5); if (item.theme === theme) card.replaceChildren(cv); } catch { /* the full size try tells about it */ } };
  const mark = () => {
    cards.forEach((c, i) => c.setAttribute('aria-pressed', i === now));
    which.innerHTML = `<b>${items[now].design.name}</b>Card ${now + 1} of ${items.length}`;
    [...colors.children].forEach((c, i) => c.setAttribute('aria-pressed', i === items[now].theme));
  };
  const show = (i, jump) => row.scrollTo({ left: cards[i].offsetLeft - (row.clientWidth - cards[i].offsetWidth) / 2, behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  row.onscroll = () => {
    const mid = row.scrollLeft + row.clientWidth / 2;
    const near = cards.reduce((best, c, i) => (Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid) < Math.abs(cards[best].offsetLeft + cards[best].offsetWidth / 2 - mid) ? i : best), 0);
    if (near === now) return;
    now = near; mark(); picker.onturn(); clearTimeout(timer); timer = setTimeout(() => picker.onchange(), 150);
  };
  row.onclick = (e) => { const i = cards.indexOf(e.target.closest('button')); if (i >= 0) show(i); };
  row.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const from = e.timeStamp - aimed < 700 ? aim : now; aimed = e.timeStamp; show(aim = Math.max(0, Math.min(items.length - 1, from + d))); } };
  colors.onclick = (e) => { const c = e.target.closest('button')?.dataset.c; if (c) { row.classList.add('dealt'); items[now].theme = Number(c); mark(); paint(now); picker.onchange(); } };
  const fill = (year) => {
    const before = items, chosen = items[now]?.design;
    picker.w = year; clearTimeout(timer); aimed = -1e4;
    items = lineUp(year).map((design) => before.find((x) => x.design === design) || { design, theme: design.theme(year) });
    // The row takes the focus and the arrow keys. With a stop on every card, the Tab key would change the choice on its way to the buttons.
    row.innerHTML = items.map(({ design }, i) => `<button type="button" tabindex="-1" style="--i:${Math.min(i, 3)}" aria-label="${design.name}, card ${i + 1} of ${items.length}"></button>`).join('');
    cards = [...row.children]; now = Math.max(0, items.findIndex((x) => x.design === chosen));
    mark(); show(now, true);
    const mine = items;
    (async () => { for (const i of mine.keys()) if (mine === items) await paint(i); })();
  };
  fill(w);
  return picker;
}
