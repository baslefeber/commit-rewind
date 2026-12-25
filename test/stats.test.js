import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { covers, esc } from '../src/art.js';
import { chatStats, parseChats, readExport, talkTopics } from '../src/chats.js';
import { demo } from '../src/demo.js';
import { defaultYear, formUrl, inAppHint, localCommand, nameFirstUrl, openedFromLink, readUser } from '../src/links.js';
import { fetchCommits, realTotal } from '../src/github.js';
import { DESIGNS, lineUp, pace } from '../src/cards.js';
import { badgeCode, nextStep, percent, totalText, typeLink } from '../src/share.js';
import { buildStats, builderType, isoDay, raceOf } from '../src/stats.js';
import { TYPE_ART } from '../src/types.js';

const c = (date, repo = 'me/a', subject = 'Fix it') => ({ date, repo, subject });

test('counts by the hour on the author’s own clock', () => {
  const w = buildStats([c('2026-03-01T23:30:00+09:00'), c('2026-03-02T01:00:00-05:00')], { year: 2026, name: 'x', today: '2026-04-01' });
  assert.equal(w.hours[23], 1); assert.equal(w.hours[1], 1); assert.equal(w.activeDays, 2);
});

test('leaves out other years, and returns null when nothing is left', () => {
  assert.equal(buildStats([c('2025-12-31T23:59:00Z')], { year: 2026, name: 'x' }), null);
});

test('the quiet spell sits between two commits', () => {
  const w = buildStats([c('2026-06-01T10:00:00Z'), c('2026-06-12T10:00:00Z')], { year: 2026, name: 'x', today: '2026-06-20' });
  assert.deepEqual(w.quiet, { from: '2026-06-02', to: '2026-06-11', days: 10 });
});

test('no longest break when the silence after the last commit was longer', () => {
  const w = buildStats([c('2026-06-01T10:00:00Z'), c('2026-06-12T10:00:00Z')], { year: 2026, name: 'x', today: '2026-06-23' });
  assert.equal(w.quiet, null);
});

test('part of a year has no streak, break or regular', () => {
  const list = Array.from({ length: 60 }, (_, i) => c(`${isoDay(2026, i + (i > 40 ? 9 : 0))}T14:00:00Z`)), of = (o) => buildStats(list, { year: 2026, name: 'x', today: '2026-03-12', ...o });
  assert.deepEqual([of().streak.days, of().quiet.days, of().sampled, of().type.name], [41, 9, '', 'The Regular']);
  for (const o of [{ total: 5000 }, { about: '+' }, { about: '+', sampled: 'public', recent: 50 }]) { const w = of(o); assert.deepEqual([w.streak, w.quiet, w.sampled, w.recent], [null, null, o.sampled || 'latest', o.recent]); assert.notEqual(w.type.name, 'The Regular'); }
});

test('ties are counted, so no winner has to be made up', () => {
  const on = (day, n, repo) => Array.from({ length: n }, (_, i) => c(`2026-05-0${day}T${i % 2 ? '09' : '21'}:00:00Z`, repo)), of = (...l) => buildStats(l.flat(), { year: 2026, name: 'x' });
  const three = of(on(1, 10), on(2, 10, 'me/b'), on(3, 10, 'me/c'));
  assert.deepEqual([three.sameDays, three.topDays.length, three.sameProjects, three.peakHours], [3, 1, 3, [9, 21]]);
  assert.deepEqual(of(on(1, 4), on(2, 2), on(3, 2)).topDays, [{ day: '2026-05-01', commits: 4 }]);
  assert.equal(of(on(1, 4), on(2, 3), on(3, 2)).topDays.length, 2); assert.equal(of(on(1, 1)).topDays.length, 1);
});

test('the race knows since when the winner was in front', () => {
  const race = (...l) => raceOf(l.map((cumulative) => ({ cumulative })), l[0].length - 1);
  assert.deepEqual(race([0, 5, 9], [0, 2, 8]), { since: 0, behind: false }); // months before the first commit do not count
  assert.deepEqual(race([0, 5, 9], [3, 6, 8]), { since: 2, behind: true });
  assert.deepEqual(race([2, 5, 9], [2, 3, 8]), { since: 1, behind: false });
  assert.deepEqual(race([4, 5]), { since: 0, behind: false });
});

test('projects wait when they had real work and then two silent months', () => {
  const work = (repo, month, n) => Array.from({ length: n }, () => c(`2026-${month}-10T10:00:00Z`, repo));
  const list = [...work('me/top', '01', 30), ...work('me/b', '05', 9), ...work('me/c', '02', 7), ...work('me/tiny', '02', 4), ...work('me/now', '11', 6)];
  const repoInfo = Object.fromEntries(['me/b', 'me/now'].map((r) => [r, { created: '2026-02-01' }]));
  const w = buildStats(list, { year: 2026, name: 'x', today: '2026-12-01', repoInfo });
  assert.deepEqual(w.waiting.map((p) => [p.name, p.last]), [['c', '2026-02-10'], ['b', '2026-05-10']]); assert.equal(w.firstsAlive, 1);
  assert.deepEqual(buildStats(list, { year: 2026, name: 'x', today: '2026-12-01', sampled: 'some', about: '+' }).waiting, []);
});

test('the busiest day has its first and last commit and its projects', () => {
  const w = buildStats([c('2026-05-01T21:30:00Z'), c('2026-05-01T09:05:00+02:00', 'me/b'), c('2026-05-01T12:00:00Z'), c('2026-05-02T08:00:00Z')], { year: 2026, name: 'x' });
  assert.deepEqual(w.busiest, { from: '09:05', to: '21:30', projects: ['a', 'b'] });
});

test('the most used word can be any word in any language', () => {
  const word = (...l) => buildStats(l.map((x) => c('2026-05-01T10:00:00Z', 'me/a', x)), { year: 2026, name: 'x' }).word?.word;
  assert.equal(word('Actualizacio\u0301n para la pa\u0301gina', 'Actualización'), 'actualización'); assert.equal(word('Größe prüfen', 'größe'), 'größe');
  assert.equal(word('исправить ошибку', 'исправить'), 'исправить'); assert.equal(word('ठीक किया हिन्दी', 'हिन्दी'), 'हिन्दी');
  assert.equal(word('Update index.html', 'Update nav', 'Merge branch', 'Merge it', 'Merge that'), 'update');
});

test('one project for a whole year makes a loyalist', () => {
  const type = (n) => buildStats(Array(n).fill(c('2026-05-05T14:00:00Z')), { year: 2026, name: 'x' }).type.name;
  assert.deepEqual([type(300), type(12)], ['The Loyalist', 'The Builder']);
});

test('projects, languages and monthly totals add up', () => {
  const info = { 'me/a': { language: 'Go', created: '2026-02-01' }, 'me/b': { language: 'Rust', created: '2020-01-01' } };
  const w = buildStats([c('2026-02-01T10:00:00Z'), c('2026-05-01T10:00:00Z'), c('2026-05-01T11:00:00Z', 'me/b')], { year: 2026, name: 'x', repoInfo: info, today: '2026-12-31' });
  assert.deepEqual(w.projects[0].cumulative, [0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(w.languages, [{ name: 'Go', commits: 2 }, { name: 'Rust', commits: 1 }]);
  assert.deepEqual(w.firsts, ['a']); assert.equal(w.word.word, 'fix'); assert.equal(w.days.length, 365);
});

test('the demo covers every kind of slide', () => {
  const w = demo(2026);
  assert.ok(w.projects.length >= 5 && w.firsts.length && w.quiet.days >= 5 && w.word.count > 2 && w.languages.length > 2 && w.ai && w.waiting.length && w.busiest.from);
});

test('names cannot inject markup, covers are stable', () => {
  assert.equal(esc('<img src=x onerror="a">'), '&#60;img src=x onerror=&#34;a&#34;&#62;');
  assert.deepEqual(covers(['a', 'b']), covers(['a', 'b']));
});

const gpt = [{ title: 'Garden plan', create_time: Date.parse('2026-05-05T12:00:00Z') / 1000, mapping: { r: { message: null }, a: { message: { author: { role: 'user' } } }, b: { message: { author: { role: 'assistant' } } } } }];
const claude = [{ name: 'Garden shed', created_at: '2026-06-05T12:00:00Z', chat_messages: [{ sender: 'human' }, { sender: 'assistant' }, { sender: 'human' }] }];

test('reads ChatGPT and Claude exports and keeps no titles', () => {
  const s = chatStats([...parseChats(gpt), ...parseChats(claude)], 2026);
  assert.equal(s.chats, 2); assert.equal(s.asked, 3); assert.deepEqual(JSON.parse(JSON.stringify(s)), s); // it goes through the storage of the tab
  assert.doesNotMatch(JSON.stringify([s, parseChats(gpt), parseChats(claude)]), /garden/i);
});

test('opens a zipped export', async () => {
  const name = Buffer.from('export/conversations.json'), body = deflateRawSync(JSON.stringify(claude));
  const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt16LE(name.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(body.length, 20); dir.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + body.length, 16);
  const chats = await readExport(new File([head, name, body, dir, name, end], 'data.zip'));
  assert.equal(chats[0].source, 'Claude');
});

test('the modules can be joined into one script without name clashes', () => {
  const code = ['art.js', 'types.js', 'pairs.js', 'music.js', 'share.js', 'cards.js', 'player.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  // The same as page() in bin/commit-rewind.js. A name that is there twice is a syntax error.
  assert.doesNotThrow(() => new Function(code.replace(/^import .*$/gm, '').replace(/^export /gm, '')));
});

test('a link shows a friend’s year, a typed name stays yours after a reload', () => {
  assert.equal(openedFromLink('Octocat', 'octocat', null), true);
  assert.equal(openedFromLink('octocat', 'octocat', { mine: true }), false);
  assert.equal(openedFromLink('octocat', 'someone-else', null), false);
  assert.equal(openedFromLink('', 'octocat', null), false);
});

test('the form link and the command only name the year when they have to', () => {
  const dec = new Date(2026, 11, 24), jan = new Date(2027, 0, 5);
  assert.deepEqual([dec, jan, new Date(2027, 2, 31, 23), new Date(2027, 3, 1)].map(defaultYear), [2026, 2026, 2026, 2027]);
  assert.equal(formUrl('/commit-rewind/', 2026, dec), '/commit-rewind/');
  assert.equal(formUrl('/commit-rewind/', 2025, dec), '/commit-rewind/?year=2025');
  assert.equal(nameFirstUrl('/commit-rewind/', 2026, dec), '/commit-rewind/?public'); assert.equal(nameFirstUrl('/commit-rewind/', 2025, dec), '/commit-rewind/?year=2025&public');
  assert.equal(localCommand(2026, dec), 'npx github:baslefeber/commit-rewind ~/code');
  assert.match(localCommand(2026, jan), / --year 2026$/); assert.match(localCommand(2027, jan), / --year 2027$/);
  assert.equal(localCommand(2025, dec), 'npx github:baslefeber/commit-rewind ~/code --year 2025');
});

test('sharing a friend’s year does not say it is yours', () => {
  const w = demo(2026); w.talks = { sources: ['Claude'], topics: [] };
  for (const d of DESIGNS.filter((x) => x.name !== 'You two')) { assert.match(d.post(w, true), /\b(I|my|me)\b/i); assert.doesNotMatch(d.post(w, false), /\b(I|my|me)\b/i); assert.doesNotMatch(d.post(w, false), /—|undefined|NaN/); }
  assert.match(nextStep('saved', true), /Make yours/); assert.doesNotMatch(nextStep('saved'), /Make yours/);
  for (const done of ['shared', 'saved', 'held', 'taken']) assert.match(nextStep(done), /Copy the link too/);
  for (const done of ['shared', 'saved', 'held', 'taken', 'copied', 'attach']) assert.ok(nextStep(done) && nextStep(done, true));
});

test('the text of a post never names a project', () => {
  const w = demo(2026); w.talks = { sources: ['Claude'], topics: [] }; w.pair = { type: 'The Builder', name: 'robin' };
  for (const d of DESIGNS) for (const q of w.projects) assert.ok(!d.post(w, true).includes(q.name));
});

test('a word from a private name is flagged until the name is hidden', () => {
  const commits = Array.from({ length: 6 }, () => ({ repo: 'me/zebra-corp-site', date: '2026-05-05T12:00:00Z', subject: 'zebracorp' })), open = { ...commits[0], repo: 'me/open' };
  const word = (info) => buildStats([...commits, open], { year: 2026, name: 'me', repoInfo: { 'me/zebra-corp-site': info } }).word;
  assert.ok(word({ name: 'zebra-corp-site', private: true }).fromPrivate); assert.ok(!word({ name: 'zebra-corp-site' }).fromPrivate); assert.ok(!word({ name: 'notes', private: true }).fromPrivate);
  assert.ok(buildStats([{ ...commits[0], repo: 'zebracorp/x' }], { year: 2026, name: 'me', repoInfo: { 'zebracorp/x': { private: true } } }).word.fromPrivate);
});

test('percentages never round to nothing or to everything', () => {
  assert.deepEqual([percent(1, 250), percent(299, 300), percent(300, 300), percent(54, 100)], [0, 99, 100, 54]);
});

test('a post says it when only the latest commits were counted, and only names a best hour that stands out', () => {
  const w = { ...demo(2026), total: 4000, sampled: 'latest' }, tie = { ...demo(2026), hours: Array(24).fill(9) };
  for (const d of DESIGNS.filter((x) => !['Every day', 'Commits', 'Asked the AI', 'You two'].includes(x.name))) assert.match(d.post(w, true), /Counted from my latest 748 commits\.$/);
  const post = (name, more) => DESIGNS.find((d) => d.name === name).post({ ...w, ...more }, true);
  assert.match(post('Projects', { sampled: 'public', recent: 1000 }), /Counted from my private and latest 1,000 public commits\.$/); assert.match(post('Projects', { sampled: 'some' }), /Counted from the 748 commits GitHub could find\.$/);
  assert.doesNotMatch(post('Every day', { about: '+' }), /One every/); // nobody knows how many there really were
  assert.doesNotMatch(DESIGNS.find((d) => d.name === 'Builder facts').post({ ...tie, type: { name: 'The Builder' }, weekend: 0, firsts: [], streak: null, quiet: null }, true), /Best served/);
});

test('a few commits are not a habit', () => {
  const w = buildStats([{ repo: 'me/a', date: '2026-05-02T12:00:00Z', subject: 'x' }], { year: 2026, name: 'R' });
  assert.equal(w.type.name, 'The Builder'); assert.equal(w.type.fact, '1 commit');
});

test('the cards fit the year', () => {
  const names = (w) => lineUp(w).map((d) => d.name), one = buildStats([{ repo: 'me/a', date: '2026-05-05T12:00:00Z', subject: 'x' }], { year: 2026, name: 'R' });
  assert.deepEqual(names(one), ['Builder type', 'Project of the year', 'Commits']);
  const w = demo(2026); assert.equal(names(w).length, 9); assert.equal(names(w)[0], 'Builder type');
  assert.equal(names({ ...w, peakHour: 1, ai: null })[1], 'Busiest hour'); // people who work at night want to show that first
  assert.ok(!names({ ...w, hours: w.hours.map(() => 9) }).includes('Busiest hour')); // no busiest hour when they are all the same
  assert.equal(pace({ days: Array(365), total: 730 }), '12 hours'); assert.equal(pace({ days: Array(365), total: 8760 }), '60 minutes'); assert.equal(pace({ days: Array(365), total: 365 }), '24 hours');
});

test('every builder type can be told about a friend', () => {
  const base = { total: 100, weekend: 0, firsts: [], projects: [{ commits: 50 }, { commits: 50 }], repos: 2, streak: null };
  const at = (h) => Array.from({ length: 24 }, (_, i) => (i === h ? 100 : 0));
  const kinds = [{ firsts: [1, 2, 3, 4, 5] }, { hours: at(23) }, { hours: at(6) }, { weekend: 50 }, { streak: { days: 30 } }, { projects: [{ commits: 90 }, { commits: 10 }] }, { repos: 12 }, {}].map((x) => builderType({ hours: at(14), ...base, ...x }));
  assert.equal(new Set(kinds.map((k) => k.name)).size, 8);
  for (const k of kinds) { assert.ok(k.about && k.me); assert.doesNotMatch(k.about + k.me, /\byou/i); }
});

test('commits of strangers are never shown as somebody’s year', async () => {
  const item = (login) => ({ sha: login, author: { login }, repository: { full_name: `${login}/a` }, commit: { author: { date: '2026-05-01T10:00:00Z' }, message: 'x' } });
  let items; globalThis.fetch = async (u) => new Response(JSON.stringify(u.includes('/search/') ? { total_count: items.length, items } : []));
  items = [item('stranger')]; await assert.rejects(fetchCommits('nobody', 2026), /does not know/);
  items = [item('stranger'), item('Me')]; assert.deepEqual((await fetchCommits('me', 2026)).commits.map((x) => x.repo), ['Me/a']);
});

test('a total that counts copies of a repo is an estimate', () => {
  assert.deepEqual(realTotal({ total_count: 900 }, 900, 900), {}); assert.deepEqual(realTotal({ total_count: 4049 }, 1000, 1000, 20), { total: 4030, about: '~' });
  assert.deepEqual(realTotal({ total_count: 4049 }, 796, 1000), { total: 3200, about: '~' });
  assert.equal(totalText({ total: 3200, about: '~' }), '~3,200'); assert.equal(totalText({ ...realTotal({ total_count: 2e6, incomplete_results: true }, 796, 1000) }), '796+');
  assert.deepEqual(realTotal({ total_count: 950 }, 400, 400, 1, true), { total: 399, about: '+' });
});

test('a topic from the config replaces the language', () => {
  const commits = [{ repo: 'me/a', date: '2026-03-01T10:00:00', subject: 'x' }];
  const plain = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go' } } });
  const topic = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go', topic: 'Weather' } } });
  assert.deepEqual([plain.languages[0].name, plain.byTopic, topic.languages[0].name, topic.byTopic], ['Go', false, 'Weather', true]);
});

test('a link only holds the username when that opens the same year', () => {
  const w = { ...demo(2026), name: 'robin' }, page = 'https://baslefeber.github.io/commit-rewind/type/builder/';
  assert.equal(typeLink(w, true), `${page}?u=robin&year=2026`); assert.equal(typeLink(w, false), page); assert.equal(typeLink({ ...w, unsigned: true }, true), page);
  const there = readdirSync(new URL('../type', import.meta.url));
  for (const name of Object.keys(TYPE_ART)) { const type = { name }; assert.ok(there.includes(typeLink({ ...w, type }, false).split('/').at(-2)), name); readFileSync(new URL(`..${badgeCode({ ...w, type }, false).match(/rewind(\/badge[^)]+)/)[1]}`, import.meta.url)); }
});

test('a username can be pasted as a link, and an email address gets a useful answer', () => {
  for (const text of ['robin', ' @robin ', 'https://github.com/robin', 'github.com/robin/some-repo', 'https://www.github.com/robin?tab=repositories']) assert.deepEqual(readUser(text), { user: 'robin' });
  assert.match(readUser('robin@mail.com').error, /email/); assert.match(readUser('').error, /first/); assert.match(readUser('ro bin').error, /not a GitHub username/);
});

test('the page loads every module up front and does not wait for the font', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const files = readdirSync(new URL('../src', import.meta.url)).filter((f) => f.endsWith('.js')).sort(), v = page.match(/src="src\/app\.js(\?v=[0-9a-f]{8})"/)[1];
  assert.deepEqual([...page.matchAll(/modulepreload" href="src\/(.+?)"/g)].map((m) => m[1]), files.map((f) => f + v)); assert.ok(page.includes(`src/style.css${v}"`));
  // Every import goes to the same version, and a browser only follows the map when it comes before the first module.
  assert.deepEqual(JSON.parse(page.match(/<script type="importmap">(.*)<\/script>/)[1]).imports, Object.fromEntries(files.map((f) => [`./src/${f}`, `./src/${f}${v}`])));
  assert.ok(page.indexOf('id="heal"') < page.indexOf('"importmap"') && page.indexOf('"importmap"') < page.indexOf('modulepreload" href'));
  assert.match(page, /id="font" rel="stylesheet" media="print"/); assert.match(page, /<h1>Your year in commits/);
});

test('without known hours nothing is said about them, and the type comes from the link', () => {
  const commits = Array.from({ length: 40 }, (_, i) => c(`2026-05-${String(1 + i % 20).padStart(2, '0')}T06:00:00Z`, `me/${i % 3}`)), make = (more) => buildStats(commits, { year: 2026, name: 'R', ...more });
  assert.equal(make({}).type.name, 'The Early Bird');
  const w = make({ utc: true, told: 'The Night Owl' });
  assert.equal(w.type.name, 'The Night Owl'); assert.doesNotMatch(w.type.fact, /\d%/); assert.equal(w.busiest.from, undefined); assert.ok(!lineUp(w).some((d) => d.name === 'Busiest hour'));
  assert.notEqual(make({ utc: true }).type.name, 'The Early Bird'); assert.equal(make({ told: 'The Night Owl' }).type.name, 'The Early Bird'); // a link cannot make up a type
});

test('a card with a topic from a private name says so', () => {
  const info = { 'me/secret-shop': { private: true, name: 'secret-shop' }, 'me/weather-app': { private: true, name: 'weather-app' } }, topic = (title) => talkTopics({ Claude: [{ title, text: 'you built the app' }] }, [], info, 'me').secret;
  assert.equal(topic('secret-shop'), 'secret'); assert.equal(topic('Bread'), undefined);
  assert.ok(talkTopics({ Claude: [{ title: 'Bread', text: 'the oven' }] }, ['weather', 'app']));
});

test('inside another app the first screen says what works better in a browser', () => {
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 360.0', iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/21F90 [LinkedInApp]/9.30';
  assert.match(inAppHint(android, false), /^To save your card later/); assert.match(inAppHint(android, true), /^Signing in works best/); assert.match(inAppHint(iphone, true), /^Signing in works best/);
  for (const plain of ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1']) assert.equal(inAppHint(plain, false), '');
});
