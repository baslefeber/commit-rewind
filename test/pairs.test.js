import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DESIGNS, lineUp } from '../src/cards.js';
import { demo } from '../src/demo.js';
import { friendFrom, friendQuery, nameFirstUrl } from '../src/links.js';
import { PAIRS, pairLine, typeOfSlug, typeSlug } from '../src/pairs.js';
import { typeLink } from '../src/share.js';
import { TYPE_ART } from '../src/types.js';
import { sentBy } from '../type/page.js';

const names = Object.keys(TYPE_ART), now = new Date(2026, 11, 25), from = (query) => friendFrom(new URLSearchParams(query));
const year = (more) => ({ ...demo(2026), name: 'noor', pair: { type: 'The Night Owl', name: 'robin' }, ...more });

test('every pair of types has a line of its own', () => {
  const lines = names.flatMap((a, i) => names.slice(i).map((b) => { assert.equal(pairLine(a, b), pairLine(b, a)); return pairLine(a, b); }));
  assert.equal(lines.length, 36); assert.equal(new Set(lines).size, 36); assert.deepEqual([...lines].sort(), Object.values(PAIRS).sort());
  for (const line of lines) { assert.match(line, /^[A-Z].*\.$/); assert.ok(line.length <= 96, line); assert.doesNotMatch(line, /[—–!]|undefined/); }
  for (const name of names) assert.equal(typeOfSlug(typeSlug(name)), name);
});

test('a friend goes along in the address and comes out the same', () => {
  for (const type of names) for (const name of ['robin', '', 'a'.repeat(39)]) assert.deepEqual(from(friendQuery({ type, name })), { type, name });
  assert.equal(nameFirstUrl('/x/', 2026, now, { type: 'The Night Owl', name: 'robin' }), '/x/?public&with=night-owl&from=robin');
  assert.equal(nameFirstUrl('/x/', 2025, now, { type: 'The Night Owl', name: '' }), '/x/?year=2025&public&with=night-owl');
});

test('what is not one of the eight types or a real username does not get in', () => {
  for (const bad of ['', 'constructor', '__proto__', 'toString', 'Night-Owl', 'night owl', 'night-owl ', '../builder', '<b>', 'builder builder', 'null']) assert.equal(from(new URLSearchParams({ with: bad, from: 'robin' })), null, bad);
  for (const bad of ['<img src=x onerror=alert(1)>', '-robin', 'ro bin', 'robin\n', '"', 'a'.repeat(40), 'https://x.test', 'róbin']) assert.deepEqual(from(new URLSearchParams({ with: 'builder', from: bad })), { type: 'The Builder', name: '' }, bad);
  const start = performance.now(); from(new URLSearchParams({ with: '-'.repeat(1e6), from: 'a-'.repeat(5e5) })); assert.ok(performance.now() - start < 200);
});

test('a type page knows who sent its link, and looking around does not change that', () => {
  assert.deepEqual(sentBy('?u=robin&year=2026', 'The Night Owl', now), { type: 'The Night Owl', name: 'robin' });
  assert.deepEqual(sentBy('', 'The Night Owl', now), { type: 'The Night Owl', name: '' });
  assert.deepEqual(sentBy('?u=%3Cb%3E&year=2026', 'The Night Owl', now), { type: 'The Night Owl', name: '' });
  assert.equal(sentBy('?look', 'The Starter', now), null); assert.equal(sentBy('', undefined, now), null);
  assert.deepEqual(sentBy('?look&with=night-owl&from=robin', 'The Starter', now), { type: 'The Night Owl', name: 'robin' });
  assert.deepEqual(sentBy('?u=noor&year=2026&with=night-owl', 'The Builder', now), { type: 'The Builder', name: 'noor' });
});

test('the link back holds both types, and never the name of the friend', () => {
  const page = `https://baslefeber.github.io/commit-rewind/type/${typeSlug(demo(2026).type.name)}/`;
  assert.equal(typeLink(year(), true, true), `${page}?u=noor&year=2026&with=night-owl`);
  assert.equal(typeLink(year(), true), `${page}?u=noor&year=2026`); // the link for the next person says nothing about robin
});

test('a year made by signing in gives nothing away in a link', () => {
  const page = `https://baslefeber.github.io/commit-rewind/type/${typeSlug(demo(2026).type.name)}/`;
  assert.equal(typeLink(year(), false), page); assert.equal(typeLink(year(), false, true), `${page}?with=night-owl`);
  assert.equal(typeLink(year({ unsigned: true }), true, true), `${page}?with=night-owl`);
});

test('the pair card comes first, and only for whoever came from a friend', () => {
  const list = (w) => lineUp(w).map((d) => d.name);
  assert.deepEqual(list(year()).slice(0, 2), ['You two', 'Builder type']); assert.ok(!list(year({ pair: null })).includes('You two')); assert.ok(!list(demo(2026)).includes('You two'));
  const post = (pair) => DESIGNS.find((d) => d.name === 'You two').post(year({ pair }), true);
  assert.match(post({ type: 'The Night Owl', name: 'robin' }), /^robin and I are The Night Owl and /); assert.match(post({ type: 'The Night Owl', name: '' }), /^A friend and I are /);
});

test('the command line has no friend, and its page has what the cards need', () => {
  const bin = readFileSync(new URL('../bin/commit-rewind.js', import.meta.url), 'utf8');
  assert.ok(bin.includes("'pairs.js'")); assert.ok(!/\bpair\b/.test(bin));
});
