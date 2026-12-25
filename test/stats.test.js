import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { covers, esc } from '../src/art.js';
import { chatStats, parseChats, readExport } from '../src/chats.js';
import { demo } from '../src/demo.js';
import { defaultYear, formUrl, localCommand, openedFromLink } from '../src/links.js';
import { fetchCommits, realTotal } from '../src/github.js';
import { DESIGNS, lineUp, pace } from '../src/cards.js';
import { nextStep, percent, totalText } from '../src/share.js';
import { buildStats, builderType } from '../src/stats.js';

const c = (date, repo = 'me/a', subject = 'Fix it') => ({ date, repo, subject });

test('counts by the hour on the author’s own clock', () => {
  const w = buildStats([c('2026-03-01T23:30:00+09:00'), c('2026-03-02T01:00:00-05:00')], { year: 2026, name: 'x', today: '2026-04-01' });
  assert.equal(w.hours[23], 1); assert.equal(w.hours[1], 1); assert.equal(w.activeDays, 2);
});

test('leaves out other years, and returns null when nothing is left', () => {
  assert.equal(buildStats([c('2025-12-31T23:59:00Z')], { year: 2026, name: 'x' }), null);
});

test('the quiet spell sits between two commits', () => {
  const w = buildStats([c('2026-06-01T10:00:00Z'), c('2026-06-12T10:00:00Z')], { year: 2026, name: 'x', today: '2026-12-01' });
  assert.deepEqual(w.quiet, { from: '2026-06-02', to: '2026-06-11', days: 10 });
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
  assert.ok(w.projects.length >= 5 && w.firsts.length && w.quiet.days >= 5 && w.word.count > 2 && w.languages.length > 2);
});

test('names cannot inject markup, covers are stable', () => {
  assert.equal(esc('<img src=x onerror="a">'), '&#60;img src=x onerror=&#34;a&#34;&#62;');
  assert.deepEqual(covers(['a', 'b']), covers(['a', 'b']));
});

const gpt = [{ title: 'Garden plan', create_time: Date.parse('2026-05-05T12:00:00Z') / 1000, mapping: { r: { message: null }, a: { message: { author: { role: 'user' } } }, b: { message: { author: { role: 'assistant' } } } } }];
const claude = [{ name: 'Garden shed', created_at: '2026-06-05T12:00:00Z', chat_messages: [{ sender: 'human' }, { sender: 'assistant' }, { sender: 'human' }] }];

test('reads ChatGPT and Claude exports and keeps no titles', () => {
  const s = chatStats([...parseChats(gpt), ...parseChats(claude)], 2026);
  assert.equal(s.chats, 2); assert.equal(s.asked, 3); assert.deepEqual(s.topic, { word: 'garden', count: 2 });
  assert.ok(!JSON.stringify(s).includes('shed'));
});

test('the word from the chat titles cannot give a hidden name away', () => {
  assert.equal(chatStats([...parseChats(gpt), ...parseChats(claude)], 2026, ['gardenshop']).topic, null);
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
  const code = ['art.js', 'types.js', 'music.js', 'share.js', 'cards.js', 'player.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  const names = [...code.matchAll(/^(?:export )?(?:async )?(?:const|let|function) (\w+)/gm)].map((m) => m[1]);
  assert.equal(new Set(names).size, names.length);
});

test('a link shows a friend’s year, a typed name stays yours after a reload', () => {
  assert.equal(openedFromLink('Octocat', 'octocat', null), true);
  assert.equal(openedFromLink('octocat', 'octocat', { mine: true }), false);
  assert.equal(openedFromLink('octocat', 'someone-else', null), false);
  assert.equal(openedFromLink('', 'octocat', null), false);
});

test('the form link and the command only name the year when they have to', () => {
  const dec = new Date(2026, 11, 24), jan = new Date(2027, 0, 5);
  assert.equal(defaultYear(dec), 2026); assert.equal(defaultYear(jan), 2026);
  assert.equal(formUrl('/commit-rewind/', 2026, dec), '/commit-rewind/');
  assert.equal(formUrl('/commit-rewind/', 2025, dec), '/commit-rewind/?year=2025');
  assert.equal(localCommand(2026, jan), 'npx github:baslefeber/commit-rewind ~/code');
  assert.equal(localCommand(2025, dec), 'npx github:baslefeber/commit-rewind ~/code --year 2025');
});

test('sharing a friend’s year does not say it is yours', () => {
  const w = demo(2026); w.talks = { sources: ['Claude'], topics: [] };
  for (const d of DESIGNS) { assert.match(d.post(w, true), /\b(I|my|me)\b/i); assert.doesNotMatch(d.post(w, false), /\b(I|my|me)\b/i); assert.doesNotMatch(d.post(w, false), /—|undefined|NaN/); }
  assert.match(nextStep('saved', true), /Make yours/); assert.doesNotMatch(nextStep('saved'), /Make yours/);
  for (const done of ['shared', 'saved', 'copied', 'attach']) assert.ok(nextStep(done) && nextStep(done, true));
});

test('the text of a post never names a project', () => {
  const w = demo(2026); w.talks = { sources: ['Claude'], topics: [] };
  for (const d of DESIGNS) for (const q of w.projects) assert.ok(!d.post(w, true).includes(q.name));
});

test('a word from a private name is flagged until the name is hidden', () => {
  const commits = Array.from({ length: 6 }, () => ({ repo: 'me/zebra-corp-site', date: '2026-05-05T12:00:00Z', subject: 'zebracorp' }));
  const word = (info) => buildStats(commits, { year: 2026, name: 'me', repoInfo: { 'me/zebra-corp-site': info } }).word;
  assert.ok(word({ name: 'zebra-corp-site', private: true }).fromPrivate); assert.ok(!word({ name: 'zebra-corp-site' }).fromPrivate); assert.ok(!word({ name: 'notes', private: true }).fromPrivate);
  assert.ok(buildStats([{ ...commits[0], repo: 'zebracorp/x' }], { year: 2026, name: 'me', repoInfo: { 'zebracorp/x': { private: true } } }).word.fromPrivate);
});

test('percentages never round to nothing or to everything', () => {
  assert.deepEqual([percent(1, 250), percent(299, 300), percent(300, 300), percent(54, 100)], [0, 99, 100, 54]);
});

test('a post says it when only the latest commits were counted, and only names a best hour that stands out', () => {
  const w = { ...demo(2026), total: 4000 }, tie = { ...demo(2026), hours: Array(24).fill(9) };
  for (const d of DESIGNS.filter((x) => !['Every day', 'Commits', 'Asked the AI'].includes(x.name))) assert.match(d.post(w, true), /Counted from my latest 748 commits\.$/);
  assert.doesNotMatch(DESIGNS.find((d) => d.name === 'Builder facts').post({ ...tie, type: { name: 'The Builder' }, weekend: 0, firsts: [], streak: null, quiet: null }, true), /Best served/);
});

test('a few commits are not a habit', () => {
  const w = buildStats([{ repo: 'me/a', date: '2026-05-02T12:00:00Z', subject: 'x' }], { year: 2026, name: 'R' });
  assert.equal(w.type.name, 'The Builder'); assert.equal(w.type.fact, '1 commit');
});

test('the cards fit the year', () => {
  const names = (w) => lineUp(w).map((d) => d.name), one = buildStats([{ repo: 'me/a', date: '2026-05-05T12:00:00Z', subject: 'x' }], { year: 2026, name: 'R' });
  assert.deepEqual(names(one), ['Builder type', 'Project of the year', 'Commits']);
  const w = demo(2026); assert.equal(names(w).length, 8); assert.equal(names(w)[0], 'Builder type');
  assert.equal(names({ ...w, peakHour: 1 })[1], 'Busiest hour'); // people who work at night want to show that first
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
  assert.deepEqual(realTotal({ total_count: 900 }, 900, 900), {}); assert.deepEqual(realTotal({ total_count: 4049 }, 1000, 1000), { total: 4049 });
  assert.deepEqual(realTotal({ total_count: 4049 }, 796, 1000), { total: 3200, about: '~' });
  assert.equal(totalText({ total: 3200, about: '~' }), '~3,200'); assert.equal(totalText({ ...realTotal({ total_count: 2e6, incomplete_results: true }, 796, 1000) }), '796+');
});

test('a topic from the config replaces the language', () => {
  const commits = [{ repo: 'me/a', date: '2026-03-01T10:00:00', subject: 'x' }];
  const plain = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go' } } });
  const topic = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go', topic: 'Weather' } } });
  assert.deepEqual([plain.languages[0].name, plain.byTopic, topic.languages[0].name, topic.byTopic], ['Go', false, 'Weather', true]);
});
