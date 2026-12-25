// Builds the slides from the stats and plays them as tap-through stories.
import { C, covers, esc, range, teamPhoto } from './art.js';
import { blip, boot, isMuted, resume, setMood, setMuted, suspend } from './music.js';
import { aiPart, cardPicker, tarot, toolJoke, toolNames } from './cards.js';
import { TYPE_ART } from './types.js';
import { pairLine } from './pairs.js';
import { AUTHOR, REPO, addStep, badgeCode, copyText, fmt, hourLabel, percent, shareRow, totalText, typeLink } from './share.js';

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const LONG = 'January February March April May June July August September October November December'.split(' ');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const dayName = (iso) => `${Number(iso.slice(8))} ${LONG[Number(iso.slice(5, 7)) - 1]}`;
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;
const up = (delay, tag, html, style = '') => `<${tag} class="up" style="--d:${delay}s;${style}">${html}</${tag}>`;
const swirl = (colors) => `<svg class="art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice"><g transform="translate(330 250)">${range(9).map((i) => { const s = (9 - i) * 38; return `<rect x="${-s}" y="${-s}" width="${s * 2}" height="${s * 2}" rx="${(9 - i) * 16}" fill="${colors[i % colors.length]}" transform="rotate(${i * 9})"/>`; }).join('')}</g></svg>`;

const RAINBOW = [[C.red, C.pink], [C.lime, C.blue], [C.mag, C.yel], [C.blue, C.mint], [C.yel, C.red], [C.pink, C.mag], [C.mint, C.ink], [C.red, C.lime]];
export const coverRows = (year) => `<div class="rows" aria-hidden="true">${RAINBOW.map(([c, t], i) => `<span style="--c:${c};--t:${t};--i:${i}"><b>${Array(9).fill(year).join(' ')}</b></span>`).join('')}</div>`; // on a wide screen one would leave empty stripes

/** What is left to do at the end. Sharing your own year, or sending it back to a friend, is the loudest thing on the slide, for the rest it is Make yours. */
function endButtons({ home, local, addPrivate, forget, badge }) {
  return `<div class="act">${addPrivate ? '<button class="btn quiet" data-private>Add private repos</button>' : ''}${home ? `<a class="btn${local ? ' quiet' : ''}" href="${esc(home)}"${local ? ' target="_blank" rel="noopener"' : ''}>Make yours</a>` : ''}${forget ? '<button type="button" class="text" id="forget">Forget this year</button>' : ''}${badge ? '<button type="button" class="text" id="badge">Copy profile badge</button>' : ''}</div>`;
}

/** The star is asked for once, right after somebody shared, saved or copied something. */
const STAR = 'commit-rewind-star';
let starred = false;
function firstStar() {
  try { starred ||= !!sessionStorage.getItem(STAR); sessionStorage.setItem(STAR, '1'); } catch { /* storage is blocked, so it is once per visit */ }
  return !starred && (starred = true);
}
const outLink = (href, textContent) => Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noopener', textContent });

/** Cuts a very long name, for inside a sentence. */
const clip = (name) => ([...name].length > 24 ? `${[...name].slice(0, 23).join('')}…` : name);
/** The size, in --u, at which the longest word still fits on a line of that much room. */
const fitted = (text, most, room = 165) => Math.max(5.5, Math.min(most, room / Math.max(...text.split(/\s+/).map((x) => x.length))));

// One dry line for words that a lot of people use. They work for a friend too.
const QUIPS = { fix: 'Nobody gets it right the first time.', bug: 'It was probably a feature.', final: 'It was not the last one.', wip: 'Still in progress, then.', update: 'To what, nobody knows.', test: 'Somebody has to.', add: 'Nothing about removing things.', remove: 'The best code there is.' };
/** Keeps the last two words together, so no word ends up alone on a line. */
const glue = (text) => text.replace(/ (\S+)$/, '\u00a0$1');
/** A name of a normal length does not break in the middle. */
const whole = (name) => ([...name].length > 24 ? esc(name) : `<span style="white-space:nowrap">${esc(name)}</span>`);

/** Each slide: { bg, dark: dark text on a light background, seconds: 0 waits for a tap, mood, html, enter, frame }
 * Small facts come first, then the projects, then the funny and personal ones, and the builder type is the end of the build-up. */
function slides(w, opts) {
  const art = covers([...new Set([...w.projects.map((p) => p.name), ...w.firsts])]);
  const [top, second] = w.projects, list = [], best = w.topDays[0], running = w.end < `${w.year}-12-31`; // the year is not over yet
  const count = (n) => totalText({ ...w, total: n }), you = (own, friend) => (opts.friend ? friend : own), own = w.typed ? 'own ' : '';
  const part = { latest: `We could read the latest ${fmt(w.counted)}, so the rest of this counts those.${w.about === '~' ? ' The total is an estimate.' : ''}`, some: 'That is what GitHub could find, so there may be more.',
    public: `That is every private commit we could read, plus your latest ${fmt(w.recent || 0)} public ones. The rest of this counts those.`,
    tools: `We could read the latest ${fmt(w.hand)} of ${you('your', 'their')} own and ${fmt(w.typed)} by AI tools, so the rest of this counts those.` }[w.sampled];

  list.push({ cls: 'total', bg: C.lime, dark: true, seconds: 6.5, mood: 2,
    html: `${up(0, 'h2', w.total >= 200 ? you('You had a busy year. You pushed', 'They had a busy year. They pushed') : `In ${w.year} ${you('you', 'they')} pushed`)}<div style="height:calc(var(--u)*7)"></div><div class="tall"><div><div class="big num" aria-hidden="true" style="font-size:calc(var(--u)*${Math.min(50, 200 / (count(w.total).length + (w.about ? 1 : 0)))})">${count(w.total)}</div></div></div>
      ${up(0.9, 'h1', `<span class="sr">${totalText(w)} </span>${w.total === 1 ? 'commit' : 'commits'}`)}<div style="height:14px"></div>${up(1.5, 'p', part || (w.total === 1 ? `It was on ${dayName(best.day)}.` : `On ${w.activeDays === 1 ? 'one day' : plural(w.activeDays, 'different day')}${w.streak?.days > 2 ? `, ${w.streak.days === w.activeDays ? 'all' : w.streak.days} of those in a row` : ''}, in ${w.repos === 1 ? 'one repo' : plural(w.repos, 'repo')}.`), 'max-width:17em')}${w.typed ? up(1.9, 'p', opts.byName || opts.friend ? `Commits by AI tools in ${you('your', 'their')} own repos count too.` : `Commits by AI tools count too, in ${you('your', 'their')} own repos or with ${you('your', 'their')} name on them.`, 'max-width:24em;margin-top:8px;font-size:max(13px,calc(var(--u)*3.6))') : ''}
      <svg id="waves" aria-hidden="true" class="fade" viewBox="0 520 400 340" preserveAspectRatio="none">${range(7).map((i) => { const y = 600 + i * 42; return `<path d="M-20 ${y}Q60 ${y - 80} 140 ${y}T300 ${y}T460 ${y}V900H-20Z" fill="${[C.mag, C.lime, C.blue, C.lime, C.red, C.lime, C.ink][i]}"><animateTransform attributeName="transform" type="translate" values="0 0;${i % 2 ? -60 : 20} ${i * 4};0 0" dur="${calm ? 0 : 5 + i * 0.6}s" repeatCount="indefinite"/></path>`; }).join('')}</svg>`,
    frame: (t, el) => { const k = calm ? 1 : Math.min(1, t / 1.9); $('.num', el).textContent = count(Math.round(w.total * (1 - (1 - k) ** 4))); } });

  // With one language there is nothing to compare. What has none, like notes, gets its own band, and when that is the biggest part this slide would not be true.
  const plain = w.counted - w.languages.reduce((n, x) => n + x.commits, 0);
  if (w.languages.length > 1 && w.languages[0].commits >= plain) {
    const none = percent(plain, w.counted) ? [{ name: w.byTopic ? 'No topic' : 'No language known', commits: plain }] : [], room = 4 - none.length;
    const [first, next] = w.languages, share = percent(first.commits, w.counted), rest = w.languages.slice(room - 1);
    const bands = [...(rest.length > 1 ? [...w.languages.slice(0, room - 1), { name: `${rest.length} more`, commits: rest.reduce((n, x) => n + x.commits, 0) }] : w.languages), ...none];
    const line = first.commits === next.commits ? `${first.name} and ${next.name}, side by side.` : `${share >= 80 ? 'Almost all of it was' : share > 50 ? 'Most of it was' : 'The biggest part was'} ${first.name}.`;
    list.push({ bg: C.mag, seconds: 6, mood: 2,
      html: `${up(0, 'h1', esc(line), `font-size:calc(var(--u)*${fitted(line, 15)})`)}<div class="bands">${bands.map((x, i) => `<div class="up" style="--d:${0.4 + i * 0.25}s;--c:${[C.lime, C.yel, C.blue, C.ink][i]};--t:${i > 1 ? '#fff' : C.ink};flex-grow:${x.commits}"><b class="cut">${i || first.commits === next.commits ? esc(x.name) : ''}</b><b>${percent(x.commits, w.counted) || '&lt;1'}%</b></div>`).join('')}</div>` });
  }

  const most = Math.max(...w.hours), late = [23, 0, 1, 2, 3, 4], night = late.reduce((n, h) => n + w.hours[h], 0), awake = w.hand >= 10 && night / w.hand >= 0.25, peaks = w.peakHours;
  if (awake || (peaks.length < 3 && most > 2)) {
    const lateBest = peaks.filter((h) => late.includes(h)).length, other = night - lateBest * most, asleep = `${you('you', 'they')} should have been asleep`, at = peaks.map(hourLabel).join(' and ');
    const more = other ? `Another ${fmt(other)} came between 11\u00a0pm and 5\u00a0am, when ${asleep}.` : lateBest ? `${you('You', 'They')} should have been asleep.` : `And not a single one between 11\u00a0pm and 5\u00a0am. Good for ${you('you', 'them')}.`;
    list.push({ bg: C.yel, dark: true, seconds: 7.5, mood: 1,
      html: `${up(0, 'h1', awake ? you('You should have been asleep.', 'They should have been asleep.') : `${you('You', 'They')} peaked at ${at}.`)}<svg id="clock" aria-hidden="true" viewBox="${clockBox(w.hours)}"><circle r="66" fill="${C.ink}"/>${w.hours.map((h, i) => { const l = 6 + h / most * 112; return `<g transform="rotate(${i * 15})"><rect x="-10" y="${-72 - l}" width="20" height="${l}" rx="9" fill="${(awake ? late : peaks).includes(i) ? C.red : C.ink}" style="animation-delay:${0.3 + i * 0.045}s"/></g>`; }).join('')}${[['12 am', 0, -42], ['6 am', 40, 5], ['noon', 0, 52], ['6 pm', -40, 5]].map(([t, x, y]) => `<text x="${x}" y="${y}" fill="#fff" font-size="14" font-weight="800" text-anchor="middle">${t}</text>`).join('')}</svg>
      ${up(1.2, 'p', awake ? `${fmt(night)} of ${you('your', 'their')} ${own}commits came between 11\u00a0pm and 5\u00a0am.${peaks.length === 1 ? ` The busiest hour was ${at}.` : ''}` : `${own ? `${fmt(most)} of ${you('your', 'their')} own commits` : plural(most, 'commit')} landed in ${peaks.length > 1 ? 'each of those hours' : 'that hour'}. ${more}`)}` });
  }

  if (best.commits > 4) {
    const { from, to, projects } = w.busiest, clock = (hm) => `${Number(hm.slice(0, 2)) % 12 || 12}:${hm.slice(3)}\u00a0${hm < '12' ? 'am' : 'pm'}`, days = w.topDays.slice(0, w.sameDays).map((d) => dayName(d.day).replace(' ', '\u00a0')).join(' and ').replace(/\u00a0(\S+) and (\S+)\u00a0\1$/, ' and $2\u00a0$1');
    const where = projects.length > 1 ? `Spread over ${projects.length} projects.` : `All of them in ${esc(clip(projects[0]))}.`, average = w.activeDays > 1 ? ` ${you('Your', 'Their')} average\u00a0is\u00a0${Math.max(1, Math.round(w.counted / w.activeDays))}.` : '';
    const when = from >= '05' && from < to ? ` The first at ${clock(from)}, the last at ${clock(to)}.` : ''; // before 5 am it still belongs to the night before
    list.push({ bg: C.blue, seconds: 8, mood: 2,
      html: `${up(0, 'h2', w.sameDays > 2 ? you('Some days you did not hold back.', 'Some days they did not hold back.') : `What happened on ${days}?`)}<div id="dots" aria-hidden="true">${w.days.map((n, i) => { const hot = n === best.commits; return `<i class="${hot ? 'top' : ''}" style="--s:${hot ? [300, 230][w.sameDays - 1] || 150 : n ? Math.min(98, 30 + n / best.commits * 68) : 13}%;--c:${hot ? C.lime : n ? '#fff' : '#a594ff'};--d:${i * 0.003}s${hot ? ';z-index:2' : ''}"></i>`; }).join('')}</div><div class="grow"></div>
      ${up(1.9, 'h2', `${plural(best.commits, 'commit')} ${w.sameDays === 2 ? 'each time' : 'in one day'}.`, 'color:var(--lime)')}<div style="height:8px"></div>${up(2.4, 'p', `${w.sameDays > 2 ? `${you('You', 'They')} did that ${w.sameDays} times.` : w.sameDays === 2 ? '' : where + when}${average}`)}` });
  }

  if (w.firsts.length) {
    const names = w.firsts, shown = names.slice(0, names.length > 4 ? 3 : 4).map(whole), rest = names.length - shown.length, alive = w.firstsAlive, who = alive === names.length ? 'All' : alive;
    list.push({ cls: 'firsts', bg: C.red, seconds: 7, mood: 2,
      html: `<div class="behind"><div class="wall">${range(6).map((r) => { const five = range(5).map((i) => names[(r * 4 + i) % names.length]); return `<div style="animation-duration:${20 + r * 3}s">${[...five, ...five].map((n) => `<figure>${art[n]}</figure>`).join('')}</div>`; }).join('')}</div></div><div class="grow"></div>
        <div class="tag up" style="--d:.5s"><h1>${plural(names.length, 'new repo')}</h1><p style="margin-top:10px;overflow-wrap:anywhere">${rest ? `${shown.join(', ')} and ${rest} more` : (names.length === 1 ? 'It is called ' : '') + shown.join(', ').replace(/, ([^,]*)$/, ' and $1')}.${names.length > 2 && alive ? ` ${who} of them ${running ? `still ${alive === 1 ? 'gets' : 'get'} commits` : 'still got commits at the end of the year'}.` : ''}</p></div>` });
  }

  if (w.projects.length >= 3 && top.commits > second.commits) { // a tie has no right answer
    const options = w.projects.slice(0, 3).map((p) => p.name).sort((a, b) => a.length - b.length || a.localeCompare(b)), ask = you('Which one was it? Tap one.', 'Which one was it? Take a guess.');
    list.push({ quiz: true, bg: C.blue, seconds: 0, mood: 1,
      html: `${swirl(['#3d12ff', '#4a22ff'])}${up(0, 'h1', you('One project got more of you than any other.', 'One project got more of them than any other.'))}<div class="grow"></div>${up(0.4, 'p', ask, 'margin-bottom:14px').replace('<p', '<p id="qh" role="status"')}
        <div class="opts" id="opts">${options.map((n, i) => `<button class="up" style="--d:${0.6 + i * 0.12}s" data-i="${w.projects.findIndex((p) => p.name === n)}">${art[n]}<span class="cut">${esc(n)}</span></button>`).join('')}</div>`,
      enter: (el, next) => {
        const box = $('#opts', el), q = $('#qh', el);
        q.textContent = ask; let done = false;
        $$('button', box).forEach((b) => b.classList.remove('yes', 'no'));
        const answer = (b) => { // without b nobody guessed
          if (done) return;
          done = true;
          const right = b?.dataset.i === '0';
          $$('button', box).forEach((x) => x.classList.add(x.dataset.i === '0' ? 'yes' : 'no'));
          q.textContent = !b ? `It was ${clip(top.name)}.` : right ? you('You know yourself.', 'You know them well.') : b.dataset.i === '1' && second.commits / top.commits > 0.9 ? 'So close. Really, really close.' : 'Good guess, but no.';
          if (b) blip(right);
          next(2.2);
        };
        box.onclick = (e) => { const b = e.target.closest('button'); if (b) answer(b); };
        box.giveUp = () => answer();
      } });
  }

  const everything = w.sampled ? 'of what we counted' : `of everything ${you('you', 'they')} did`;
  list.push({ bg: C.red, dark: true, seconds: 6.5, mood: 2,
    html: `<div class="behind"><div class="rays" style="--a:#ff4a2b;--b:#ffc53d"></div></div>${up(0, 'h2', w.projects.length === 1 ? 'It was all about one project' : w.sameProjects > 1 ? you('One of your top projects', 'One of their top projects') : you('Your top project', 'Their top project'))}<div class="grow"></div><div class="disc"><div>${art[top.name]}</div></div><div class="grow"></div>
      <div class="tag up" style="--d:1.1s"><h2 class="thin cut" style="font-size:calc(var(--u)*${Math.max(5.5, Math.min(13, 165 / top.name.length))})">${esc(top.name)}</h2><p style="margin-top:4px">${w.counted === 1 ? 'The one and only.' : `${plural(top.commits, 'commit')}. ${w.projects.length === 1 ? 'You know where to find it.' : `That's ${percent(top.commits, w.counted) || 'less than 1'}% ${everything}.`}`}</p></div>` });

  const months = Number(w.end.slice(5, 7));
  if (w.projects.length >= 2 && !w.sampled && months > 2 && w.counted >= 20) {
    const r = w.projects.slice(0, 6), color = [C.lime, C.mag, C.red, C.yel, C.mint, C.pink], gap = top.commits - second.commits, { since, behind } = w.race, name = esc(clip(top.name)), close = gap / top.commits < 0.12, pace = since || close ? 0.6 : 0.35; // seconds per month, less when nobody else was ever in front
    const title = close ? 'But it was close. Watch.' : behind ? 'It did not start in front.' : 'Here is how it got there.';
    const verdict = !gap ? `${name} and ${esc(clip(second.name))} finished level.` : `${name} ${since ? `took the lead in ${LONG[since]}` : 'led from the start'} and won by ${fmt(gap)}.`;
    list.push({ bg: C.ink, seconds: 4 + months * pace, mood: 2,
      html: `${up(0, 'h2', title)}<div style="height:16px"></div><div class="big" id="mon" aria-hidden="true" style="color:var(--lime)">Jan</div><div id="race" aria-hidden="true" style="--h:${Math.min(22, 88 / r.length)}%">${r.map((p, i) => `<div style="--c:${color[i]}"><em></em><span><u class="cut">${esc(p.name)}</u><b>0</b></span></div>`).join('')}</div><h2 id="end">${verdict}</h2>`,
      frame: (t, el) => {
        const end = months - 1, x = calm ? months : Math.max(0, Math.min(months, (t - 0.9) / pace)), m = Math.min(end, Math.floor(x)), f = x >= months ? 1 : x - m;
        const v = r.map((p) => { const from = m ? p.cumulative[m - 1] : 0; return from + (p.cumulative[m] - from) * f; }), max = Math.max(5, ...v);
        const order = v.map((_, i) => i).sort((a, b) => v[b] - v[a] || a - b);
        $$('#race>div', el).forEach((row, i) => { $('em', row).style.transform = `scaleX(${v[i] / max})`; $('b', row).textContent = fmt(Math.round(v[i])); row.style.transform = `translateY(${order.indexOf(i) * 114}%)`; });
        $('#mon', el).textContent = MONTHS[m]; $('#end', el).style.opacity = x >= months ? 1 : 0;
      } });
  }

  if (w.word && w.word.count > 2) { const { word, count: times } = w.word, size = Math.min(23, 110 / word.length); list.push({ cls: 'word', bg: C.blue, seconds: 6, mood: 2,
    html: `<div class="fixes" aria-hidden="true" style="font-size:calc(var(--u)*${size})">${range(Math.ceil(265 / size)).map((i) => `<div style="--i:${i};--c:${[C.red, C.pink, C.ink, C.yel, C.mag, C.mint][i % 6]}">${`${esc(word)} `.repeat(9)}</div>`).join('')}</div><div class="grow"></div>
      <div class="tag up" style="--d:.7s;background:var(--lime);color:var(--ink)"><h2 style="overflow-wrap:anywhere">${you('Your', 'Their')} most used word was “${esc(word)}”.</h2><p style="margin-top:10px">It's in ${plural(times, 'commit message')}. That's ${Math.max(1, percent(times, w.hand))}% of ${own ? you('your own', 'their own') : 'them'}.${Object.hasOwn(QUIPS, word) ? ` ${glue(QUIPS[word])}` : ''}</p></div>` }); }

  if (w.ai) {
    const { commits: n, tools, together, helped } = w.ai, all = n === w.counted, whose = you('your', 'their'), who = you('you', 'they'), title = `${toolNames(w.ai, you('Your', 'Their'))} ${helped ? 'helped with' : 'made'} ${all ? 'all ' : ''}${fmt(n)} of ${whose} commits.`;
    const each = tools.length === 1 ? '' : ` ${tools.slice(0, 3).map((t) => `${t.name} ${helped ? 'helped with' : 'did'} ${fmt(t.commits)}`).join(', ').replace(/, ([^,]*)$/, ' and $1')}${tools.length > 3 ? ', and the others did the rest' : ''}.`;
    list.push({ cls: 'crew', bg: C.mint, dark: true, seconds: 8, mood: 2,
      html: `${up(0, 'h1', title, `font-size:calc(var(--u)*${fitted(title, title.length > 40 ? 11 : 13)})`)}<div class="photo">${teamPhoto(aiPart(w) / 100, tools, [C.mag, C.lime, C.blue, C.yel], C.paper)}</div>
      <div class="tag up" style="--d:1.4s"><h2 style="font-size:calc(var(--u)*7.4)">${toolJoke(w, who)}</h2><p style="margin-top:10px">${all ? '' : `That is ${aiPart(w)}% ${w.ai.since ? `of the commits since ${dayName(w.ai.since)}` : w.sampled ? 'of what we counted' : `of ${whose} year`}.`}${each}${together ? ` ${you('You', 'They')} made ${fmt(together)} more together.` : ''}</p></div>` });
  }

  if (w.quiet?.days >= 5 && w.activeDays >= 10) list.push({ bg: '#ff6a3d', seconds: 7.5, mood: 0,
    html: `${sunset()}<h2 class="fade" style="--d:.4s;color:#2a0b2e">In ${LONG[Number(w.quiet.from.slice(5, 7)) - 1]} ${you('you', 'they')} stopped.</h2><div style="height:12px"></div><p class="fade" style="--d:1.6s;color:#2a0b2e">${dayName(w.quiet.from)} to ${dayName(w.quiet.to)}.<br>${w.quiet.days} days, zero commits.</p><div class="grow"></div><p class="fade" style="--d:3.2s">${you('Your', 'Their')} longest break of the year. ${w.quiet.days < 45 ? 'Hope it was a good one.' : you('And you came back.', 'And they came back.')}</p>` });

  if (w.waiting.length) { const one = w.waiting.length === 1, forWhom = you(' for you', ''); list.push({ bg: C.paper, dark: true, seconds: 8, mood: 1,
    html: `${swirl([C.paper, '#ffecd2'])}${up(0, 'h1', `${one ? 'This one' : 'These'} ${running ? `${one ? 'is' : 'are'} still waiting` : `${one ? 'was' : 'were'} left waiting`}${forWhom}.`)}<ol class="waiting">${w.waiting.map((p, i) => `<li class="up" style="--d:${0.8 + i * 0.7}s">${art[p.name]}<div><b class="cut">${esc(p.name)}</b><small>${plural(p.commits, 'commit')}, then nothing after ${dayName(p.last).replace(' ', '\u00a0')}.</small></div></li>`).join('')}</ol>${up(1.6 + w.waiting.length * 0.7, 'p', `No rush. Maybe ${one ? 'it is' : 'they are'} just done.`)}` }); }

  if (w.chats) list.push({ bg: C.mag, seconds: 8, mood: 2,
    html: `${swirl(['#f02d9b', '#ff4a2b'])}${up(0, 'h2', `You also talked to ${w.chats.sources.map(esc).join(' and ')}.${w.chats.chats > 99 ? ' A lot.' : ''}`)}<div class="grow"></div>${up(0.5, 'div', fmt(w.chats.chats), `font-weight:900;font-stretch:62%;line-height:.8;letter-spacing:-.04em;font-size:calc(var(--u)*42)${w.chats.chats > 999 ? ';margin-bottom:calc(var(--u)*7)' : ''}`)}${up(0.8, 'h1', w.chats.chats === 1 ? 'chat' : 'chats')}<div class="grow"></div>
      <div class="tag up" style="--d:1.3s"><p>${w.chats.longest > 50 ? `${fmt(w.chats.longest)} of your messages went into one single chat. We will not ask.` : `You sent ${plural(w.chats.asked, 'message')}. ${hourLabel(w.chats.peakHour)} was the favourite hour.`}</p></div>` });

  const spots = [[C.blue, -4, '#fff'], [C.red, 5], [C.yel, 3], [C.mag, -5], [C.ink, -2, '#fff'], [C.paper, 4]], reading = (items) => 4 + 1.4 * Math.min(6, items.length);
  const notes = (title, items) => `${up(0, 'h2', title)}<div class="quests">${items.slice(0, 6).map((q, i) => { const [c, r, t] = spots[i]; return `<div style="--c:${c};--r:${r}deg;--d:${0.4 + i * 0.5}s;${t ? `--t:${t}` : ''}"><b>${esc(q.title)}</b><span>${esc(q.text || '')}</span></div>`; }).join('')}</div>`;
  if (w.talks) list.push({ bg: C.pink, dark: true, seconds: reading(w.talks.topics), mood: 2, html: notes(`What you kept asking ${w.talks.sources.map(esc).join(' and ')}`, w.talks.topics) });
  if (w.sideQuests.length) list.push({ bg: C.mint, dark: true, seconds: reading(w.sideQuests), mood: 2, html: notes(you('Your side quests', 'Their side quests'), w.sideQuests) });

  const types = Object.keys(TYPE_ART), start = types.indexOf(w.type.name); // the guesses start with the right one, so the last guess is another one
  list.push({ cls: 'type', bg: '#1c0650', seconds: 11, mood: 1,
    html: `<svg class="art" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">${range(70).map((i) => `<circle cx="${i * 137.5 % 400}" cy="${i * 211.3 % 860}" r="${1 + i % 3}" fill="${[C.paper, C.pink, C.lime][i % 3]}"/>`).join('')}</svg>${up(0, 'h2', `There are eight builder types. This one is ${you('yours', 'theirs')}.`, 'text-align:center')}<div style="height:16px"></div><div class="persp"><div class="tarot">${tarot(w.type)}<div class="back guess" aria-hidden="true"><b></b></div></div></div><div style="height:16px"></div>${up(3.7, 'p', `${esc(you(w.type.line, w.type.about))}`, 'text-align:center')}${w.type.also ? up(5, 'p', `With a bit of ${esc(w.type.also)} in there too.`, 'text-align:center;color:var(--lime);margin-top:6px') : ''}`,
    frame: (t, el) => { const k = 1 - (1 - Math.min(1, t / 2.3)) ** 2; $('.guess b', el).textContent = `${types[(start + Math.floor(k * 15)) % types.length]}?`; } });

  const friend = w.pair && (w.pair.name ? clip(w.pair.name) : 'your friend');
  list.push({ bg: C.ink, seconds: 0, mood: 2,
    html: `${opts.choose ? `<div class="pickone" role="group" aria-label="What to share">${[['all', 'All projects'], opts.open && ['open', 'Public only'], ['choose', 'Choose']].filter(Boolean).map(([k, t]) => `<button type="button" data-k="${k}" aria-pressed="${k === (opts.shown || 'all')}">${t}</button>`).join('')}</div>` : ''}<div class="cards"></div><div class="tint"><p class="which" aria-live="polite"></p><div class="colors" role="group" aria-label="Card colour"></div></div>
      ${w.pair ? `<button type="button" class="btn" id="reply"><span class="cut">Send it back${friend.length > 18 ? '' : ` to ${esc(friend)}`}</span></button>` : ''}<div class="sharerow${w.pair || (opts.home && !opts.local) ? ' second' : ''}"></div><div class="say"><p class="count${opts.friend ? ' ask' : ''}" role="status"></p><button type="button" class="soft" id="hide" hidden>Hide the name</button></div>${endButtons(opts)}
      <div class="credit"><a href="${AUTHOR.url}" target="_blank" rel="noopener">Made by ${AUTHOR.name}</a></div><div class="sheet"></div>`,
    enter: (el) => {
      const row = $('.sharerow', el);
      if (row.children.length) return;
      const lines = { all: opts.note, open: 'These cards only count your public projects.', choose: 'Your cards now show what you chose.' };
      const picker = cardPicker(el, { open: opts.open, choose: opts.chosen?.() }[opts.shown] || w, opts.friend), hide = $('#hide', el);
      let note = lines[opts.shown || 'all'];
      const say = (m, link, done) => {
        const line = $('.count', el), names = opts.hide && picker.names(), warning = names && (names.project ? `This card shows the private name “${clip(names.project)}”.` : names.said ? `“${names.word}” is only in your private commits.` : `“${names.word}” may come from a private name.`);
        line.textContent = m || warning || note; if (link) line.append(' ', outLink(link.url, link.text));
        if (done) opts.tally?.('share');
        if (done && (!opts.home || opts.local) && firstStar()) { const star = Object.assign(document.createElement('span'), { className: 'thanks', textContent: 'Made by one person, free. A star helps others find it. ' }); const link = outLink(REPO, 'Star it on GitHub'); link.onclick = () => opts.tally?.('star'); star.append(link); line.append(star); }
        line.classList.toggle('warn', !m && !!warning); hide.hidden = !warning; hide.textContent = names?.said ? 'Hide the word' : 'Hide the name';
      };
      shareRow(row, opts.byName, say, opts.friend, picker); say(''); opts.end?.();
      if (opts.choose) {
        const use = (k, year, line = lines[k]) => { $$('.pickone button', el).forEach((x) => x.setAttribute('aria-pressed', x.dataset.k === k)); note = line; picker.use(year); opts.use(k); };
        $('.pickone', el).onclick = (e) => {
          const to = e.target.closest('button'), k = to?.dataset.k;
          if (!k || (k !== 'choose' && to.getAttribute('aria-pressed') === 'true')) return;
          if (k === 'choose') opts.choose($('.sheet', el), (year) => use(k, year)); else use(k, k === 'open' ? opts.open : w);
        };
        hide.onclick = () => { const names = picker.names(); use('choose', opts.hide(names), `Done, no card shows that ${names.said ? 'word' : 'name'} now.`); row.firstElementChild.focus({ preventScroll: true }); };
        const forget = $('#forget', el), ask = forget.textContent;
        let sure = 0;
        forget.onclick = () => { if (sure) return opts.forget(); forget.textContent = 'Tap again to forget'; say('After that you have to sign in again to see it.'); sure = setTimeout(() => { sure = 0; forget.textContent = ask; }, 4000); };
      }
      if (opts.badge) $('#badge', el).onclick = async () => { const code = badgeCode(picker.w, opts.byName), ok = await copyText(code); say(ok ? 'Badge copied. Paste it into the README of your GitHub profile.' : 'Copying did not work here. Try it on a computer.', null, ok); };
      // A phone hands the link to the chat with that friend. Elsewhere, or when that does not work, it is copied.
      if (w.pair) $('#reply', el).onclick = async () => {
        const url = typeLink(picker.w, opts.byName, true), named = url.includes('?u='), shows = `shows both types${named ? ' and leads to your public year' : ', no name or numbers'}`;
        if (navigator.share && matchMedia('(pointer: coarse)').matches) try { await navigator.share({ text: pairLine(w.type.name, w.pair.type), url }); return say(`Done. The link ${shows}.`, null, true); } catch (e) { if (e.name === 'AbortError' || e.name === 'InvalidStateError') return; }
        const ok = await copyText(url); say(ok ? `Copied. Send it to ${friend}. It ${shows}.` : `Copying did not work here. The link is ${url}`, null, ok);
      };
      // Typing in the list must not turn the page.
      $('.sheet', el).onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') $('#cancel', el)?.click(); };
    } });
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

const pauseIcon = (stopped) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">${stopped ? '<path d="M7 4.5v15l12.5-7.5Z"/>' : '<rect x="6" y="5" width="4.2" height="14" rx="1.5"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.5"/>'}</svg>`;
const speaker = () => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 9.5v5h3.5L12 19V5L7.5 9.5Z" fill="currentColor" stroke-linejoin="round"/>${isMuted() ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : '<path d="M16 9q2.5 3 0 6M19 6.5q4.5 5.5 0 11"/>'}</svg>`;

/** Shows the cover with a Start button. opts: { note: a line under the share buttons, friend: a visitor is watching someone else's year,
 * byName: this year can be opened with the username, home: where Make yours goes, local: made by the command line, badge: offer the profile badge, end: called when the last slide opens, tally: counts a share or a tap on the star }
 * With private repos also: { open: the public projects only, choose and chosen: the year as somebody picked it, hide: takes a name or a word off, forget,
 * shown: which of those was on the cards before a reload, use: called when that changes } */
export function play(stage, w, opts) {
  const all = slides(w, opts), n = all.length;
  const long = w.name.length > 13; // a long name gets its own line, so the title stays big
  const title = long ? `This was ${opts.friend ? 'their' : 'your'} ${w.year}.` : opts.friend ? `This was ${w.name}'s ${w.year}.` : `${w.name}, this was your ${w.year}.`;
  stage.innerHTML = `<div id="top"><div id="bars">${'<i><b></b></i>'.repeat(n)}</div><div><span class="cut">${esc(w.name)}, ${w.year} rewind</span><button id="again" aria-label="Replay" hidden><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4L4 9.2M4 4.2v5h5"/></svg></button><button id="pause"></button><button id="mute" aria-label="Turn sound off">${speaker()}</button></div></div>
    <section class="intro on" style="--bg:#0b0b0b">${coverRows(w.year)}<div class="plate"><h2 style="overflow-wrap:anywhere;font-size:calc(var(--u)*${fitted(title, 11, 112)})">${long ? `<span class="cut who">${esc(w.name)}</span>` : ''}${esc(title)}</h2><p>${opts.addPrivate ? `This is only your public work, ${totalText(w)} ${w.total === 1 ? 'commit' : 'commits'}. ` : ''}Best with sound on. You can turn it off at the top right.</p><button class="btn" id="go">Start</button>${opts.addPrivate ? '<button class="soft pill" data-private>Add my private repos</button>' : ''}</div></section>
    ${all.map((s, i) => `<section tabindex="-1" role="group" aria-label="Slide ${i + 1} of ${n}" class="${s.cls || ''}" style="--bg:${s.bg};--fg:${s.dark ? C.ink : '#fff'}">${s.html}</section>`).join('')}
    <nav id="turn"><button class="btn sr" id="prev">Back</button><button class="btn sr" id="next">Next</button></nav>`;
  const els = $$('section', stage), bars = $$('#bars b', stage), head = $('#top', stage), mute = $('#mute', stage);
  const pause = $('#pause', stage), again = $('#again', stage), turn = $('#turn', stage);
  // held: a finger is down. stopped: somebody pressed pause, so nothing moves on by itself any more. still: the picture stands still.
  let cur = -1, t = 0, last = 0, held = false, stopped = false, still = false, until = 0, down = 0, startX = 0, holdTimer = 0, quiet = 0, missed = 0; // quiet: until when taps on buttons do not count. missed: taps next to the answers
  head.style.visibility = 'hidden'; turn.hidden = true;

  const freeze = (on) => { still = on; stage.classList.toggle('paused', on || held); $$('svg', els[cur + 1]).forEach((x) => (on || held ? x.pauseAnimations?.() : x.unpauseAnimations?.())); };
  const label = () => { pause.innerHTML = pauseIcon(stopped); pause.setAttribute('aria-label', stopped ? 'Play' : 'Pause'); };
  function stop(on) { stopped = on; label(); freeze(on); if (on) suspend(); else resume(); }

  function go(i) {
    freeze(false);
    cur = Math.max(0, Math.min(n - 1, i)); t = until = missed = 0;
    els.forEach((el, j) => el.classList.toggle('on', j === cur + 1));
    bars.forEach((b, j) => (b.style.transform = `scaleX(${j < cur ? 1 : 0})`));
    const s = all[cur], el = els[cur + 1];
    head.style.visibility = 'visible'; head.style.color = s.dark ? C.ink : '#fff'; el.scrollTop = 0;
    turn.hidden = false; $('#prev', turn).hidden = !cur; $('#next', turn).hidden = pause.hidden = cur === n - 1; again.hidden = cur < n - 1; pause.hidden ||= calm;
    if (cur === n - 1 && stopped) stop(false); // there is nothing left to pause, and no button to undo it
    // Screen readers start reading the new slide. Someone on the sound button keeps their place.
    if (pause.hidden || !head.contains(document.activeElement)) el.focus({ preventScroll: true });
    if (cur === n - 1) quiet = performance.now() + 1000;
    s.frame?.(0, el); s.enter?.(el, (seconds) => (until = t + seconds)); setMood(s.mood);
  }
  /** Back to the start screen. */
  function cover() { freeze(false); cur = -1; head.style.visibility = 'hidden'; turn.hidden = true; els.forEach((el, j) => el.classList.toggle('on', !j)); suspend(); }
  const gone = () => !head.isConnected; // something else is on the page now
  function frame(now) {
    if (gone()) return;
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    if (cur >= 0 && !held && !still && !document.hidden) {
      t += dt; const s = all[cur], end = s.seconds || until;
      bars[cur].style.transform = `scaleX(${s.seconds && !calm ? Math.min(1, t / s.seconds) : 1})`;
      s.frame?.(t, els[cur + 1]);
      // On pause a slide still plays to its end, and then it waits.
      if (end && t >= end && !calm) { if (stopped) freeze(true); else go(cur + 1); }
    }
    requestAnimationFrame(frame);
  }
  const hold = (on) => { held = on; freeze(still); }, release = () => { clearTimeout(holdTimer); if (held) hold(false); };
  const turnTo = (i) => { quiet = performance.now() + 400; go(i); };
  stage.onpointerdown = (e) => { if (cur < 0 || e.target.closest('button,a,.cards,.sheet')) return; down = 1; startX = e.clientX; holdTimer = setTimeout(hold, 180, true); };
  stage.onpointerup = (e) => {
    const was = down, long = held; down = 0; release();
    const box = stage.getBoundingClientRect(), dx = e.clientX - startX, swiped = Math.abs(dx) > 40;
    if (!was || (long && !swiped) || e.target.closest('button,a,.cards,.sheet')) return;
    if (swiped ? dx > 0 : e.clientX - box.left < box.width * 0.32) turnTo(cur - 1);
    else if (all[cur].quiz && !until && missed++) $('#opts', stage).giveUp(); // no idea, so here is the answer, and the next tap goes on
    else if (all[cur].quiz && !until) $('#opts', stage).animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'none' }], 260);
    else if (cur < n - 1) turnTo(cur + 1);
  };
  // The click that comes after a tap lands on the new slide, where it would press whatever sits there. On the last slide that goes on
  // for as long as somebody keeps tapping. detail is 0 for a key, or for a screen reader.
  stage.addEventListener('click', (e) => { const now = performance.now(); if (gone() || !e.detail || now > quiet) return; e.preventDefault(); e.stopPropagation(); if (cur === n - 1) quiet = Math.max(quiet, now + 600); }, true);
  stage.onpointercancel = stage.onpointerleave = () => { down = 0; release(); };
  addEventListener('keydown', (e) => { if (gone() || cur < 0 || e.altKey || e.metaKey || e.ctrlKey) return; if (e.key === 'ArrowRight' && cur < n - 1) go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); if (e.key === ' ' && !pause.hidden && !e.target.closest('button,a,input,textarea')) { e.preventDefault(); if (!e.repeat) stop(!stopped); } });
  document.addEventListener('visibilitychange', () => { if (!gone()) document.hidden || stopped ? suspend() : resume(); });
  // The back button closes a panel or goes back a slide, and only leaves from the start screen.
  const open = () => { if (!history.state?.play) addStep({ play: true }); };
  addEventListener('popstate', () => {
    if (gone()) return;
    if (history.state?.play) { if (!history.state.sheet) $('.sheet #cancel', stage)?.click(); } else if (cur > 0) { open(); turnTo(cur - 1); } else if (!cur) cover();
  });
  mute.onclick = () => { setMuted(!isMuted()); mute.innerHTML = speaker(); mute.setAttribute('aria-label', isMuted() ? 'Turn sound on' : 'Turn sound off'); };
  pause.onclick = () => stop(!stopped); label();
  // Whoever uses these goes at their own pace, so from then on the slides wait.
  $('#prev', turn).onclick = () => { stopped = true; label(); go(cur - 1); els[cur + 1].focus(); };
  $('#next', turn).onclick = () => { stopped = true; label(); go(cur + 1); els[cur + 1].focus(); };
  $('#go', stage).onclick = () => { open(); boot(); resume(); go(0); };
  again.onclick = () => { boot(); resume(); go(0); };
  $$('[data-private]', stage).forEach((b) => (b.onclick = opts.addPrivate));
  requestAnimationFrame(frame);
  return { go: (i) => { open(); go(i); }, count: n };
}
