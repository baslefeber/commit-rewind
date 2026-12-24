import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { covers, esc } from '../src/art.js';
import { chatStats, parseChats, readExport } from '../src/chats.js';
import { demo } from '../src/demo.js';
import { buildStats } from '../src/stats.js';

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

test('opens a zipped export', async () => {
  const name = Buffer.from('export/conversations.json'), body = deflateRawSync(JSON.stringify(claude));
  const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50); head.writeUInt16LE(8, 8); head.writeUInt16LE(name.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(body.length, 20); dir.writeUInt16LE(name.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt32LE(46 + name.length, 12); end.writeUInt32LE(30 + name.length + body.length, 16);
  const chats = await readExport(new File([head, name, body, dir, name, end], 'data.zip'));
  assert.equal(chats[0].source, 'Claude');
});

test('the modules can be joined into one script without name clashes', () => {
  const code = ['art.js', 'music.js', 'share.js', 'player.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
  const names = [...code.matchAll(/^(?:export )?(?:async )?(?:const|let|function) (\w+)/gm)].map((m) => m[1]);
  assert.equal(new Set(names).size, names.length);
});

test('a topic from the config replaces the language', () => {
  const commits = [{ repo: 'me/a', date: '2026-03-01T10:00:00', subject: 'x' }];
  const plain = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go' } } });
  const topic = buildStats(commits, { year: 2026, name: 'R', repoInfo: { 'me/a': { language: 'Go', topic: 'Weather' } } });
  assert.deepEqual([plain.languages[0].name, plain.byTopic, topic.languages[0].name, topic.byTopic], ['Go', false, 'Weather', true]);
});
