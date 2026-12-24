// Builds the slides from the stats and plays them as tap-through stories.
import { C, covers, esc, range } from './art.js';
import { blip, boot, isMuted, resume, setMood, setMuted, suspend } from './music.js';
import { AUTHOR, REPO, fmt, hourLabel, shareRow, summary, totalText } from './share.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const LONG = 'January February March April May June July August September October November December'.split(' ');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const dayName = (iso) => `${Number(iso.slice(8))} ${LONG[Number(iso.slice(5, 7)) - 1]}`;
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const up = (delay, tag, html, style = '') => `<${tag} class="up" style="--d:${delay}s;${style}">${html}</${tag}>`;
const swirl = (colors) => `<svg class="art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice"><g transform="translate(330 250)">${range(9).map((i) => { const s = (9 - i) * 38; return `<rect x="${-s}" y="${-s}" width="${s * 2}" height="${s * 2}" rx="${(9 - i) * 16}" fill="${colors[i % colors.length]}" transform="rotate(${i * 9})"/>`; }).join('')}</g></svg>`;

const RAINBOW = [[C.red, C.pink], [C.lime, C.blue], [C.mag, C.yel], [C.blue, C.mint], [C.yel, C.red], [C.pink, C.mag], [C.mint, C.ink], [C.red, C.lime]];
export const coverRows = (year) => `<div class="rows" aria-hidden="true">${RAINBOW.map(([c, t], i) => `<span style="--c:${c};--t:${t};--i:${i}"><b>${year}</b></span>`).join('')}</div>`;

/** The bottom row of the last slide. A page made by the command line only gets a small link, the rest get a big Make yours. */
function endButtons({ home, local }) {
  const again = (cls) => `<button class="${cls}" id="again">Replay</button>`;
  if (!home) return again('btn');
  if (local) return `${again('btn')}<a class="mini" href="${esc(home)}" target="_blank" rel="noopener">Make yours online</a>`;
  return `<a class="btn" href="${esc(home)}">Make yours</a>${again('btn quiet')}`;
}

/** Each slide: { bg, dark: dark text on a light background, seconds: 0 waits for a tap, mood, html, enter, frame } */
function slides(w, opts) {
  const art = covers([...new Set([...w.projects.map((p) => p.name), ...w.firsts])]);
  const [top, second] = w.projects, list = [];
  const sampled = w.total > w.counted || !!w.about, count = (n) => totalText({ ...w, total: n }).replace(/,/g, ''), you = (own, friend) => (opts.friend ? friend : own);

  list.push({ cls: 'total', bg: C.lime, dark: true, seconds: 7.5, mood: 2,
    html: `${up(0, 'h2', you('You had a busy year. You pushed', 'They had a busy year. They pushed'))}<div style="height:calc(var(--u)*7)"></div><div class="tall"><div><div class="big num" style="font-size:calc(var(--u)*${Math.min(50, 200 / (String(w.total).length + (w.about ? 2 : 0)))})">${count(w.total)}</div></div></div>
      ${up(0.9, 'h1', w.total === 1 ? 'commit' : 'commits')}<div style="height:14px"></div>${up(1.5, 'p', sampled ? `GitHub shows a web page the latest ${fmt(w.counted)}, so the rest of this counts those.${w.about === '~' ? ' The total is an estimate.' : ''}` : `On ${plural(w.activeDays, 'different day')}, in ${plural(w.repos, 'repo')}. That's about ${plural(Math.max(1, Math.round(w.total / w.activeDays)), 'commit')} every day ${you('you', 'they')} sat down to work.`, 'max-width:17em')}
      <svg id="waves" aria-hidden="true" class="fade" viewBox="0 520 400 340" preserveAspectRatio="none">${range(7).map((i) => { const y = 600 + i * 42; return `<path d="M-20 ${y}Q60 ${y - 80} 140 ${y}T300 ${y}T460 ${y}V900H-20Z" fill="${[C.mag, C.lime, C.blue, C.lime, C.red, C.lime, C.ink][i]}"><animateTransform attributeName="transform" type="translate" values="0 0;${i % 2 ? -60 : 20} ${i * 4};0 0" dur="${calm ? 0 : 5 + i * 0.6}s" repeatCount="indefinite"/></path>`; }).join('')}</svg>`,
    frame: (t, el) => { const k = calm ? 1 : Math.min(1, t / 1.9); $('.num', el).textContent = count(Math.round(w.total * (1 - (1 - k) ** 4))); } });

  if (w.languages.length) {
    const g = w.languages.slice(0, 5), looks = [[C.paper, C.ink, 96], [C.yel, C.ink, 100], [C.blue, '#fff', 94], [C.lime, C.ink, 88], [C.ink, '#fff', 98]];
    list.push({ bg: C.mag, seconds: 8, mood: 2,
      html: `${up(0, 'h2', g.length > 1 ? you(`Your top ${w.byTopic ? 'topics' : 'languages'}`, `Their top ${w.byTopic ? 'topics' : 'languages'}`) : you(`You only needed one ${w.byTopic ? 'topic' : 'language'}`, `They only needed one ${w.byTopic ? 'topic' : 'language'}`))}<div class="layers">${[...g].reverse().map((x, i) => { const [c, t, width] = looks[(g.length - 1 - i) % 5]; return `<div style="--c:${c};--t:${t};--w:${width}%;--d:${0.5 + i * 0.45}s"><b class="cut">${esc(x.name)}</b><small>${plural(x.commits, 'commit')}</small></div>`; }).join('')}</div>` });
  }

  if (w.projects.length >= 3 && top.commits > second.commits) { // a tie has no right answer
    const options = w.projects.slice(0, 3).map((p) => p.name).sort((a, b) => a.length - b.length || a.localeCompare(b));
    list.push({ quiz: true, bg: C.blue, seconds: 0, mood: 1,
      html: `${swirl(['#3d12ff', '#4a22ff'])}${up(0, 'h1', you('One project got more of you than any other.', 'One project got more of them than any other.'))}<div class="grow"></div>${up(0.4, 'p', 'Which one was it?', 'margin-bottom:14px').replace('<p', '<p id="qh"')}
        <div class="opts" id="opts">${options.map((n, i) => `<button class="up" style="--d:${0.6 + i * 0.12}s" data-i="${w.projects.findIndex((p) => p.name === n)}">${art[n]}<span class="cut">${esc(n)}</span></button>`).join('')}</div>`,
      enter: (el, next) => {
        const box = $('#opts', el), q = $('#qh', el);
        q.textContent = 'Which one was it?'; let done = false;
        $$('button', box).forEach((b) => b.classList.remove('yes', 'no'));
        box.onclick = (e) => {
          const b = e.target.closest('button'); if (!b || done) return; done = true;
          const right = b.dataset.i === '0';
          $$('button', box).forEach((x) => x.classList.add(x.dataset.i === '0' ? 'yes' : 'no'));
          q.textContent = right ? you('You know yourself.', 'You know them well.') : b.dataset.i === '1' && second.commits / top.commits > 0.9 ? 'So close. Really, really close.' : 'Good guess, but no.';
          blip(right); next(1700);
        };
      } });
  }

  const size = Math.max(5.5, Math.min(13, 165 / top.name.length));
  list.push({ bg: C.red, dark: true, seconds: 8, mood: 2,
    html: `<div class="rays" style="--a:#ff4a2b;--b:#ffc53d"></div>${up(0, 'h2', w.projects.length > 1 ? you('Your top project', 'Their top project') : 'It was all about one project')}<div class="grow"></div><div class="disc"><div>${art[top.name]}</div></div><div class="grow"></div>
      <div class="tag up" style="--d:1.1s"><h2 class="thin cut" style="font-size:calc(var(--u)*${size})">${esc(top.name)}</h2><p style="margin-top:4px">${plural(top.commits, 'commit')}. That's ${Math.round(top.commits / w.counted * 100)}% of everything ${you('you', 'they')} did.</p></div>` });

  if (w.projects.length >= 2) {
    const r = w.projects.slice(0, 6), color = [C.lime, C.mag, C.red, C.yel, C.mint, C.pink], end = Number(w.end.slice(5, 7)) - 1, gap = top.commits - second.commits;
    const close = gap / top.commits < 0.12, wasBehind = end > 0 && second.cumulative[end - 1] > top.cumulative[end - 1];
    const verdict = gap === 0 ? `${top.name} and ${second.name} finished level.` : `${wasBehind ? `${second.name} was ahead going into ${LONG[end]}. ` : ''}${top.name} won by ${plural(gap, 'commit')}.`;
    list.push({ bg: C.ink, seconds: 5 + (end + 1) * 0.95, mood: 2,
      html: `${up(0, 'h2', close ? 'But it was close. Watch.' : "Here's how the year went.")}<div style="height:16px"></div><div class="big" id="mon" style="color:var(--lime)">Jan</div><div id="race">${r.map((p, i) => `<div style="--c:${color[i]}"><em></em><span><u class="cut">${esc(p.name)}</u><b>0</b></span></div>`).join('')}</div><p id="end">${esc(verdict)}</p>`,
      frame: (t, el) => {
        const n = end + 1, x = calm ? n : Math.max(0, Math.min(n, (t - 0.9) / 0.95)), m = Math.min(end, Math.floor(x)), f = x >= n ? 1 : x - m;
        const v = r.map((p) => { const from = m ? p.cumulative[m - 1] : 0; return from + (p.cumulative[m] - from) * f; }), max = Math.max(5, ...v);
        const order = v.map((_, i) => i).sort((a, b) => v[b] - v[a] || a - b);
        $$('#race>div', el).forEach((row, i) => { $('em', row).style.transform = `scaleX(${v[i] / max})`; $('b', row).textContent = Math.round(v[i]); row.style.transform = `translateY(${order.indexOf(i) * 114}%)`; });
        $('#mon', el).textContent = MONTHS[m]; $('#end', el).style.opacity = x >= n ? 1 : 0;
      } });
  }

  if (w.projects.length >= 3) list.push({ bg: C.pink, dark: true, seconds: 9, mood: 2,
    html: `${swirl(['#ff9fd0', '#ffb1d9'])}${up(0, 'h1', you('Your top projects', 'Their top projects'))}<ol class="five">${w.projects.slice(0, 5).map((p, i) => `<li class="up" style="--d:${0.3 + i * 0.16}s"><i>${i + 1}</i>${art[p.name]}<div><b class="cut">${esc(p.name)}</b><small>${plural(p.commits, 'commit')}</small></div></li>`).join('')}</ol>` });

  const most = Math.max(...w.hours), late = [23, 0, 1, 2, 3, 4], lateBest = late.includes(w.peakHour), night = late.reduce((s, h) => s + w.hours[h], 0) - (lateBest ? most : 0);
  list.push({ bg: C.yel, dark: true, seconds: 9, mood: 1,
    html: `${up(0, 'h1', `${you('You', 'They')} peaked at ${hourLabel(w.peakHour)}.`)}<svg id="clock" aria-hidden="true" viewBox="${clockBox(w.hours)}"><circle r="66" fill="${C.ink}"/>${w.hours.map((h, i) => { const l = 6 + h / most * 112; return `<g transform="rotate(${i * 15})"><rect x="-10" y="${-72 - l}" width="20" height="${l}" rx="9" fill="${i === w.peakHour ? C.red : C.ink}" style="animation-delay:${0.3 + i * 0.045}s"/></g>`; }).join('')}${[['12 am', 0, -42], ['6 am', 40, 5], ['noon', 0, 52], ['6 pm', -40, 5]].map(([t, x, y]) => `<text x="${x}" y="${y}" fill="#fff" font-size="14" font-weight="800" text-anchor="middle">${t}</text>`).join('')}</svg>
      ${up(1.2, 'p', `${plural(most, 'commit')} landed in that hour. ${night ? `Another ${fmt(night)} came between 11 pm and 5 am, when ${you('you', 'they')} should have been asleep.` : lateBest ? `${you('You', 'They')} should have been asleep.` : `And not a single one between 11 pm and 5 am. Good for ${you('you', 'them')}.`}`)}` });

  const [d1, d2] = w.topDays, i1 = w.days.indexOf(d1.commits), i2 = d2 && d2.commits ? Math.round((Date.parse(d2.day) - Date.parse(`${w.year}-01-01`)) / 864e5) : -1;
  list.push({ bg: C.blue, seconds: 9, mood: 2,
    html: `${up(0, 'h2', i2 >= 0 ? you('Your two biggest days', 'Their two biggest days') : you('Your biggest day', 'Their biggest day'))}<div id="dots">${w.days.map((n, i) => { const hot = i === i1 ? C.lime : i === i2 ? C.pink : 0; return `<i class="${hot ? 'top' : ''}" style="--s:${hot ? 230 : n ? Math.min(98, 30 + n / d1.commits * 68) : 13}%;--c:${hot || (n ? '#fff' : '#7d63ff')};--d:${i * 0.004}s${hot ? ';z-index:2' : ''}"></i>`; }).join('')}</div><div class="grow"></div>
      ${up(2.2, 'p', `Every dot is a day.<br><b style="color:var(--lime)">${dayName(d1.day)}:</b> ${plural(d1.commits, 'commit')}.${i2 >= 0 ? `<br><b style="color:var(--pink)">${dayName(d2.day)}:</b> ${plural(d2.commits, 'commit')}.` : ''}${w.streak?.days > 2 ? `<br>${you('Your', 'Their')} longest streak was ${w.streak.days} days.` : ''}`)}` });

  if (w.firsts.length) {
    const names = w.firsts, shown = names.slice(0, 3).map(esc), rest = names.length - shown.length;
    list.push({ cls: 'firsts', bg: C.red, seconds: 9, mood: 2,
      html: `<div class="wall">${range(6).map((r) => { const five = range(5).map((i) => names[(r * 4 + i) % names.length]); return `<div style="animation-duration:${20 + r * 3}s">${[...five, ...five].map((n) => `<figure>${art[n]}</figure>`).join('')}</div>`; }).join('')}</div><div class="grow"></div>
        <div class="tag up" style="--d:.5s"><h1>${plural(names.length, 'new repo')}</h1><p style="margin-top:10px;overflow-wrap:anywhere">${names.length === 1 ? 'That repo got its' : 'Those repos got their'} very first commit this year: ${shown.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}.</p></div>` });
  }

  if (w.word && w.word.count > 2) list.push({ cls: 'word', bg: C.ink, seconds: 7, mood: 2,
    html: `<div class="fixes" aria-hidden="true" style="font-size:calc(var(--u)*${Math.min(23, 110 / w.word.word.length)})">${range(Math.min(40, Math.ceil(16 * 23 / Math.min(23, 110 / w.word.word.length)))).map((i) => `<div style="--i:${i};--c:${[C.red, C.pink, C.blue, C.yel, C.mag, C.mint][i % 6]}">${`${esc(w.word.word)} `.repeat(9)}</div>`).join('')}</div><div class="grow"></div>
      <div class="tag up" style="--d:.7s;background:var(--lime);color:var(--ink)"><h2 style="overflow-wrap:anywhere">${you('Your', 'Their')} most used word was “${esc(w.word.word)}”.</h2><p style="margin-top:10px">It's in ${plural(w.word.count, 'commit message')}. That's ${Math.max(1, Math.round(w.word.count / w.counted * 100))}% of them.</p></div>` });

  if (w.quiet && w.quiet.days >= 5) list.push({ bg: '#ff6a3d', seconds: 9, mood: 0,
    html: `${sunset()}<h2 class="fade" style="--d:.6s;color:#2a0b2e">Then it went quiet.</h2><div style="height:12px"></div><p class="fade" style="--d:2s;color:#2a0b2e">${dayName(w.quiet.from)} to ${dayName(w.quiet.to)}.<br>${w.quiet.days} days, zero commits.</p><div class="grow"></div><p class="fade" style="--d:4s">${you('Your', 'Their')} longest break of the year. Hope it was a good one.</p>` });

  if (w.chats) list.push({ bg: C.mag, seconds: 9, mood: 2,
    html: `${swirl(['#f02d9b', '#ff4a2b'])}${up(0, 'h2', `You also talked to ${w.chats.sources.map(esc).join(' and ')}. A lot.`)}<div class="grow"></div>${up(0.5, 'div', fmt(w.chats.chats), 'font-weight:900;font-stretch:62%;line-height:.8;letter-spacing:-.04em;font-size:calc(var(--u)*42)')}${up(0.8, 'h1', w.chats.chats === 1 ? 'chat' : 'chats')}<div class="grow"></div>
      <div class="tag up" style="--d:1.3s"><p>You sent ${plural(w.chats.asked, 'message')}${w.chats.longest > 2 ? `, and ${fmt(w.chats.longest)} of those went into one single chat` : ''}. You started most chats around ${hourLabel(w.chats.peakHour)}.${w.chats.topic ? ` The word that kept coming back in the titles was “${esc(w.chats.topic.word)}”.` : ''}</p></div>` });

  const spots = [[C.blue, '0%', '0%', -4, '#fff'], [C.red, '39%', '16%', 5], [C.yel, '1%', '33%', 3], [C.mag, '39%', '49%', -5, '#fff'], [C.ink, '0%', '65%', -2, '#fff'], [C.paper, '38%', '82%', 4]];
  const notes = (title, items) => `${up(0, 'h2', title)}<div class="quests">${items.slice(0, 6).map((q, i) => { const [c, x, y, r, t] = spots[i]; return `<div style="--c:${c};--x:${x};--y:${y};--r:${r}deg;--d:${0.4 + i * 0.5}s;${t ? `--t:${t}` : ''}"><b>${esc(q.title)}</b><span>${esc(q.text || '')}</span></div>`; }).join('')}</div>`;
  if (w.talks) list.push({ bg: C.pink, dark: true, seconds: 12, mood: 2, html: notes(`What you kept asking ${w.talks.sources.map(esc).join(' and ')}`, w.talks.topics) });
  if (w.sideQuests.length) list.push({ bg: C.mint, dark: true, seconds: 11, mood: 2, html: notes(you('Your side quests', 'Their side quests'), w.sideQuests) });

  list.push({ bg: '#1c0650', seconds: 10, mood: 1,
    html: `<svg class="art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">${range(70).map((i) => `<circle cx="${i * 137.5 % 400}" cy="${i * 211.3 % 860}" r="${1 + i % 3}" fill="${[C.paper, C.pink, C.lime][i % 3]}"/>`).join('')}</svg>${up(0, 'h2', `${you('Your', 'Their')} ${w.year} builder type`, 'text-align:center')}<div style="height:16px"></div><div class="persp"><div class="tarot">${tarot(w.type)}</div></div><div style="height:16px"></div>${up(2.4, 'p', esc(you(w.type.line, w.type.about)), 'text-align:center')}` });

  const s = summary(w);
  list.push({ bg: C.ink, seconds: 0, mood: 2,
    html: `<div class="share pop"><div class="hero"><svg viewBox="0 0 360 230" preserveAspectRatio="xMidYMax slice">${range(9).map((i) => `<ellipse cx="180" cy="230" rx="${330 - i * 32}" ry="${250 - i * 26}" fill="${[C.mag, C.red, C.yel, C.lime, C.mint, C.blue, C.pink, C.mag, C.ink][i]}"/>`).join('')}<text x="180" y="214" text-anchor="middle" fill="#fff" font-size="76" font-weight="900" letter-spacing="-4" stroke="${C.ink}" stroke-width="14" paint-order="stroke" stroke-linejoin="round">${w.year}</text></svg></div>
      <div class="in"><div><small>Top projects</small>${s.projects.map((p) => `<b class="cut" style="padding:0">${esc(p)}</b>`).join('')}</div><div>${s.right.rows.length ? `<small>${s.right.label}</small>${s.right.rows.slice(0, 5).map((p) => `<b class="cut" style="padding:0">${esc(p)}</b>`).join('')}` : ''}</div>${s.facts.map(([k, v], i) => `<div class="${i < 2 ? 'n' : ''}"><small>${k}</small><b class="cut" style="padding:0">${esc(v)}</b></div>`).join('')}</div></div>
      <div class="sharerow"></div><p class="count" role="status">${esc(opts.note)}</p><div class="act" style="margin-top:8px">${endButtons(opts)}</div>
      <div class="credit"><a href="${AUTHOR.url}" target="_blank" rel="noopener">Made by ${AUTHOR.name}</a><a href="${REPO}" target="_blank" rel="noopener">Star it on GitHub</a></div>`,
    enter: (el) => { const row = $('.sharerow', el); if (!row.children.length) shareRow(row, w, opts.link, (m) => ($('.count', el).textContent = m), opts.friend); } });
  return list;
}

/** Crops the clock to its bars, so it is as big as the slide allows. */
function clockBox(hours) {
  const max = Math.max(...hours), x = [-80, 80], y = [-80, 80];
  hours.forEach((h, i) => { const r = 88 + h / max * 112, a = i * Math.PI / 12; x.push(Math.sin(a) * r); y.push(-Math.cos(a) * r); });
  const left = Math.min(...x), top = Math.min(...y);
  return [left, top, Math.max(...x) - left, Math.max(...y) - top].map(Math.round).join(' ');
}

function sunset() {
  return `<svg class="art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="g1" x2="0" y2="1"><stop stop-color="#ff7a4d"/><stop offset="1" stop-color="#ffd27a"/></linearGradient><linearGradient id="g2" x2="0" y2="1"><stop stop-color="#c2336b"/><stop offset="1" stop-color="#2a0b4e"/></linearGradient></defs>
    <rect width="400" height="560" fill="url(#g1)"/><circle cx="205" cy="490" r="104" fill="#fff0c2"/><path d="M-10 560V500Q60 440 130 505T270 520T410 470V560Z" fill="#b93c6d"/><rect y="556" width="400" height="310" fill="url(#g2)"/>
    ${range(8).map((i) => { const h = 104 - i * 9, x = 205 - h; return `<rect x="${x}" y="${568 + i * 17}" width="${h * 2}" height="${8 - i * 0.6}" rx="4" fill="#ffe2a0" opacity="${0.95 - i * 0.09}"><animate attributeName="x" values="${x};${x + (i % 2 ? 9 : -9)};${x}" dur="${calm ? 0 : 3 + i * 0.3}s" repeatCount="indefinite"/></rect>`; }).join('')}</svg>`;
}

function tarot(type) {
  const spoke = (i, r) => `${132 + r * Math.cos(i)} ${150 + r * Math.sin(i)}`;
  return `<div><svg viewBox="0 0 264 400"><rect width="264" height="400" fill="${C.paper}"/><clipPath id="cp"><rect x="12" y="12" width="240" height="376" rx="18"/></clipPath><g clip-path="url(#cp)"><rect width="264" height="400" fill="${C.red}"/>${range(15).map((i) => `<path d="M132 150L${spoke(i * 0.4189, 400)}L${spoke(i * 0.4189 + 0.2, 400)}Z" fill="${C.yel}"/>`).join('')}${range(15).map((i) => `<circle cx="${132 + 98 * Math.cos(i * 0.4189 - 0.1)}" cy="${150 + 98 * Math.sin(i * 0.4189 - 0.1)}" r="7" fill="${[C.blue, C.mag, C.ink][i % 3]}"/>`).join('')}
    <rect x="123" y="170" width="18" height="150" fill="#e9b98a"/><rect x="132" y="170" width="9" height="150" fill="#c78f5c"/><path d="M132 62Q180 118 168 156A36 36 0 0 1 96 156Q92 128 112 108Q116 124 124 122Q116 90 132 62Z" fill="${C.mag}"/><path d="M134 110Q156 140 148 160A17 17 0 0 1 115 160Q114 144 134 110Z" fill="${C.lime}"/><ellipse cx="132" cy="172" rx="13" ry="17" fill="${C.ink}"/><rect y="302" width="264" height="98" fill="${C.ink}"/></g><text x="132" y="342" text-anchor="middle" fill="#fff" font-size="28" font-weight="900" letter-spacing="-1">${esc(type.name)}</text><text x="132" y="366" text-anchor="middle" fill="${C.lime}" font-size="14" font-weight="700">${esc(type.fact)}</text></svg></div>
    <div class="back"><svg viewBox="0 0 264 400" preserveAspectRatio="none">${range(10).map((i) => i ? `<rect x="${i * 13 - 1}" y="${i * 19 - 7}" width="${266 - i * 26}" height="${414 - i * 38}" rx="18" fill="${i % 2 ? C.lime : C.mag}"/>` : `<rect width="264" height="400" fill="${C.mag}"/>`).join('')}</svg></div>`;
}

const speaker = () => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" stroke-linejoin="round"/>${isMuted() ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M16 9q2.5 3 0 6M19 6.5q4.5 5.5 0 11"/>'}</svg>`;

/** Shows the cover with a Start button. opts: { link, note, friend: a visitor is watching someone else's year, home: where Make yours goes, local: made by the command line } */
export function play(stage, w, opts) {
  const all = slides(w, opts), n = all.length;
  const title = opts.friend ? `This was ${w.name}'s ${w.year}.` : `${w.name}, this was your ${w.year}.`;
  stage.innerHTML = `<div id="top"><div id="bars">${'<i><b></b></i>'.repeat(n)}</div><div><span class="cut">${esc(w.name)}, ${w.year} rewind</span><button id="mute" aria-label="Turn sound off">${speaker()}</button></div></div>
    <section class="intro on" style="--bg:#0b0b0b">${coverRows(w.year)}<div class="plate"><h2 style="overflow-wrap:anywhere;font-size:calc(var(--u)*${Math.max(5.5, Math.min(11, 112 / Math.max(...title.split(/\s+/).map((x) => x.length))))})">${esc(title)}</h2><p>Turn your sound on.</p><button class="btn" id="go">Start</button></div></section>
    ${all.map((s) => `<section tabindex="-1" class="${s.cls || ''}" style="--bg:${s.bg};--fg:${s.dark ? C.ink : '#fff'}">${s.html}</section>`).join('')}`;
  const els = $$('section', stage), bars = $$('#bars b', stage), head = $('#top', stage), mute = $('#mute', stage);
  let cur = -1, t = 0, last = 0, held = false, queued = 0, down = 0, startX = 0, holdTimer = 0;
  head.style.visibility = 'hidden';

  function go(i) {
    clearTimeout(queued);
    cur = Math.max(0, Math.min(n - 1, i)); t = 0;
    els.forEach((el, j) => el.classList.toggle('on', j === cur + 1));
    bars.forEach((b, j) => (b.style.transform = `scaleX(${j < cur ? 1 : 0})`));
    const s = all[cur], el = els[cur + 1];
    head.style.visibility = 'visible'; head.style.color = s.dark ? C.ink : '#fff';
    // Screen readers start reading the new slide. Someone on the sound button keeps their place.
    if (!head.contains(document.activeElement)) el.focus({ preventScroll: true });
    s.frame?.(0, el); s.enter?.(el, (ms) => (queued = setTimeout(() => go(cur + 1), ms))); setMood(s.mood);
  }
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (cur >= 0 && !held && !document.hidden) {
      t += dt; const s = all[cur];
      bars[cur].style.transform = `scaleX(${s.seconds && !calm ? Math.min(1, t / s.seconds) : 1})`;
      s.frame?.(t, els[cur + 1]);
      if (s.seconds && t >= s.seconds && !calm) go(cur + 1);
    }
    requestAnimationFrame(frame);
  }
  const release = () => { clearTimeout(holdTimer); held = false; stage.classList.remove('paused'); };
  stage.onpointerdown = (e) => { if (cur < 0 || e.target.closest('button,a')) return; down = 1; startX = e.clientX; holdTimer = setTimeout(() => { held = true; stage.classList.add('paused'); }, 180); };
  stage.onpointerup = (e) => {
    const was = down, long = held; down = 0; release();
    if (!was || long || e.target.closest('button,a')) return;
    const box = stage.getBoundingClientRect(), dx = e.clientX - startX;
    if (Math.abs(dx) > 40 ? dx > 0 : e.clientX - box.left < box.width * 0.32) go(cur - 1);
    else if (all[cur].quiz) $('#opts', stage).animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'none' }], 260);
    else if (cur < n - 1) go(cur + 1);
  };
  stage.onpointercancel = stage.onpointerleave = () => { down = 0; release(); };
  addEventListener('keydown', (e) => { if (cur < 0 || e.altKey || e.metaKey || e.ctrlKey) return; if (e.key === 'ArrowRight' && cur < n - 1) go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });
  document.addEventListener('visibilitychange', () => (document.hidden ? suspend() : resume()));
  mute.onclick = () => { setMuted(!isMuted()); mute.innerHTML = speaker(); mute.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off'); };
  $('#go', stage).onclick = () => { boot(); resume(); go(0); };
  $('#again', stage).onclick = () => go(0);
  requestAnimationFrame(frame);
  return { go, count: n };
}
