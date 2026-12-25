import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import test from 'node:test';
import { at, files, typeOf, types } from '../scripts/pages.js';
import { whose } from '../type/page.js';

const root = new URL('../', import.meta.url), now = new Date(2026, 11, 25);

test('the pages and badges are up to date, run npm run pages when this fails', () => {
  for (const [path, text] of Object.entries(files())) assert.ok(readFileSync(new URL(path, root), 'utf8') === text, path);
});

test('the hours and the ten commits on the pages are the ones that decide the type', () => {
  const hours = (name) => [...Array(24).keys()].filter((h) => typeOf({ hours: at(h, 100) }).name === name);
  assert.deepEqual(hours('The Night Owl'), [0, 1, 2, 3, 22, 23]);
  assert.deepEqual(hours('The Early Bird'), [5, 6, 7]);
  assert.match(types.find((t) => t.slug === 'night-owl').rule, /10\u00a0pm and 4\u00a0am/); assert.match(types.find((t) => t.slug === 'early-bird').rule, /5\u00a0am and 8\u00a0am/);
  const few = (total) => typeOf({ total, projects: [], hours: at(23, 100).map((n) => n / 100 * total) }).name;
  assert.equal(few(9), 'The Builder'); assert.equal(few(10), 'The Night Owl');
});

test('every page has a link preview of 1200 x 630 under 150 KB', () => {
  for (const slug of ['', ...types.map((t) => `${t.slug}/`)]) {
    const file = new URL(`type/${slug}og.png`, root), png = readFileSync(file);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]); assert.ok(statSync(file).size < 150000, slug);
    assert.ok(readFileSync(new URL(`type/${slug}index.html`, root), 'utf8').includes(`content="https://baslefeber.github.io/commit-rewind/type/${slug}og.png"`));
  }
});

test('a type page only names somebody with a real username and year', () => {
  assert.deepEqual(whose('?u=robin&year=2026', now), { user: 'robin', year: '2026' });
  for (const bad of ['', '?u=robin', '?year=2026', '?u=robin&year=2027', '?u=robin&year=2007', '?u=robin&year=2e3', '?u=-robin&year=2026', '?u=ro%20bin&year=2026', '?u=%3Cb%3E&year=2026', '?u=robin%0A&year=2026', `?u=${'a'.repeat(40)}&year=2026`]) assert.equal(whose(bad, now), null, bad);
});
