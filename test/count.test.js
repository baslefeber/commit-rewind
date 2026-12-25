import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { tally } from '../src/count.js';

const sent = [], mem = {}, browser = (extra) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: (url, body) => sent.push(body), ...extra } });
globalThis.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) };

test('counting sends one word, once in a tab', () => {
  browser(); tally('visit'); tally('visit'); tally('story');
  assert.deepEqual(sent.splice(0), ['visit', 'story']);
});
test('a browser that asks not to be tracked is not counted, and a blocked storage breaks nothing', () => {
  for (const no of [{ doNotTrack: '1' }, { globalPrivacyControl: true }, { webdriver: true }]) { browser(no); tally('share'); }
  assert.deepEqual(sent, []);
  globalThis.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  browser(); tally('share'); tally('share'); assert.deepEqual(sent.splice(0), ['share']);
  browser({ sendBeacon: undefined }); tally('star');
});
test('the page, the function and the table know the same words', () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), words = (text) => [...text.matchAll(/["'](visit|visit_friend|story|story_friend|share|star)["']/g)].map((m) => m[1]);
  const all = words(read('server/count.ts').match(/EVENTS = .*/)[0]); assert.equal(all.length, 6); assert.deepEqual(words(read('server/count.sql')), all);
  assert.deepEqual([...new Set(['src/app.js', 'src/player.js', 'type/page.js'].flatMap((p) => [...read(p).matchAll(/tally\??\.?\('(\w+)'\)/g)].map((m) => m[1])))].sort(), [...all].sort());
});
