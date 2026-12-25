import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { ask, fetchCommits } from '../src/github.js';

process.env.TZ = 'America/New_York';
const mem = {}; globalThis.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v), removeItem: (k) => delete mem[k] };
// Waiting takes no time here. The order of the timers stays.
const later = globalThis.setTimeout; let waited = [];
globalThis.setTimeout = (f, ms) => { waited.push(ms); return later(f, ms / 500); };
beforeEach(() => { waited = []; delete mem['commit-rewind-pages']; });
const item = (login, sha) => ({ sha, author: login && { login }, repository: { full_name: `${login}/app` }, commit: { author: { date: '2026-05-01T10:00:00Z' }, message: 'fix it\n\nmore' } });
const answer = (items, total = items.length) => { globalThis.fetch = async (u) => new Response(JSON.stringify(u.includes('/search/') ? { total_count: total, items } : u.includes('/users/') ? [] : { full_name: 'x/y', language: 'Go' })); };

test('a username GitHub does not know never shows the commits of strangers', async () => {
  answer([item('someone', 'a'), item(null, 'b')], 1932650377);
  await assert.rejects(fetchCommits('nobody-here', 2026), /does not know that username/);
});
test('a known username works in any letter case', async () => {
  answer([item('Robin', 'a'), item('Robin', 'b')]);
  assert.equal((await fetchCommits('robin', 2026)).commits.length, 2);
});
test('a known person without commits is empty, not an error', async () => {
  answer([]);
  assert.equal((await fetchCommits('robin', 2026)).commits.length, 0);
});

const json = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });
const dated = (sha, date, o = {}) => ({ ...item('Robin', sha), ...o, commit: { author: { date }, message: 'x' } });
/** A year of n commits, newest first. broken(page) may answer in place of a search page. */
const year = (n, broken = () => null) => { const asked = []; globalThis.fetch = async (u) => { if (!u.includes('/search/')) return json([]); const p = Number(new URL(u).searchParams.get('page')); asked.push(p);
  return (await broken(p, asked)) || json({ total_count: n, items: Array.from({ length: Math.min(100, n - (p - 1) * 100) }, (_, i) => dated(`${p}-${i}`, '2026-05-01T10:00:00-04:00')) }); }; return asked; };
const drop = () => { throw new TypeError('Failed to fetch'); };

test('new year’s eve counts on the clock of the author, merges and other years do not count', async () => {
  let url; globalThis.fetch = async (u) => { if (!u.includes('/search/')) return json([]); url = u; return json({ total_count: 5, items: [dated('next', '2027-01-01T09:00:00+09:00'), dated('eve', '2026-12-31T20:00:00-05:00'), dated('merge', '2026-06-01T10:00:00-04:00', { parents: [{}, {}] }), dated('one', '2026-06-01T10:00:00-04:00', { parents: [{}] }), dated('old', '2025-12-31T10:00:00-05:00')] }); };
  assert.deepEqual((await fetchCommits('robin', 2026)).commits.map((c) => c.sha), ['eve', 'one']); assert.match(url, /merge:false.*2025-12-31\.\.2027-01-01/);
});
test('commits in UTC go on the clock of the person, but not when a friend is watching', async () => {
  answer([dated('a', '2026-05-01T01:30:00Z'), dated('b', '2026-05-01T01:30:00.000+00:00'), dated('c', '2026-05-01T01:30:00+02:00')]);
  const hours = async (own) => (await fetchCommits('robin', 2026, undefined, own)).commits.map((c) => c.date.slice(8, 13));
  assert.deepEqual(await hours(true), ['30T21', '30T21', '01T01']); assert.deepEqual(await hours(false), ['01T01', '01T01', '01T01']);
  assert.equal((await fetchCommits('robin', 2026, undefined, false)).utc, true); assert.equal((await fetchCommits('robin', 2026)).utc, undefined);
});
test('a dropped page is asked for again, a page that stays away ends the list without a hole', async () => {
  let once = true; year(950, (p) => p === 5 && once && (once = false, drop()));
  const whole = await fetchCommits('robin', 2026); assert.equal(whole.commits.length, 950); assert.equal(whole.about, undefined); delete mem['commit-rewind-pages'];
  year(950, (p) => p === 5 && drop());
  const d = await fetchCommits('robin', 2026);
  assert.deepEqual([d.commits.length, d.total, d.about, d.sampled], [400, 400, '+', 'latest']); assert.match(d.note, /latest 400 commits/);
  // Trying again only asks for the rest.
  const asked = year(950); assert.equal((await fetchCommits('robin', 2026)).commits.length, 950); assert.equal(Math.min(...asked), 5);
});
test('a rate limit halfway keeps what is in, a limit at the start says how long to wait', async () => {
  const limit = (h) => json({ message: 'API rate limit exceeded' }, 403, h);
  const asked = year(1200, (p) => p === 9 && limit({}));
  assert.equal((await fetchCommits('robin', 2026)).commits.length, 800); assert.equal(asked.filter((p) => p === 9).length, 1);
  const says = async (h) => { year(5, () => limit(h)); const e = await fetchCommits('sam', 2026).catch((x) => x); return [e.limited, e.wait, e.message]; };
  assert.deepEqual(await says({ 'retry-after': '41' }), [true, 41, 'GitHub asks you to wait 41 seconds. Then try again.']);
  assert.match((await says({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600) }))[2], /wait 10 minutes/);
  assert.match((await says({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '5' }))[2], /wait a minute/);
});
test('a search that did not finish is not an empty year', async () => {
  let n = 0; globalThis.fetch = async (u) => (u.includes('/search/') ? (n++, json({ total_count: 0, incomplete_results: true, items: [] })) : json([]));
  await assert.rejects(fetchCommits('robin', 2026), /did not finish searching/); assert.equal(n, 2);
  globalThis.fetch = async (u) => json(u.includes('/search/') ? { total_count: 1, incomplete_results: true, items: [item('robin', 'a')] } : []);
  const d = await fetchCommits('robin', 2026); assert.deepEqual([d.total, d.about, d.sampled], [1, '+', 'some']); assert.ok(d.note);
});
test('a request without an answer ends by itself, also when it stalls halfway', async () => {
  const hang = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
  globalThis.fetch = (u, o) => hang(o.signal);
  await assert.rejects(ask('/user'), /taking too long/); assert.deepEqual(waited, [15000]);
  globalThis.fetch = async (u, o) => ({ ok: true, status: 200, headers: new Headers(), text: () => hang(o.signal) });
  await assert.rejects(ask('/user'), /taking too long/);
});
test('GitHub tripping is worth another try, a refusal is not', async () => {
  let n = 0; globalThis.fetch = async () => json({}, ++n < 3 ? 502 : 200); await ask('/x', { tries: 3 }); assert.equal(n, 3); assert.deepEqual(waited.filter((ms) => ms < 15000), [1000, 3000]);
  n = 0; globalThis.fetch = async () => json({}, (n++, 404)); await assert.rejects(ask('/x', { token: 't', tries: 3 })); assert.equal(n, 1);
});
test('reloads do not use up the 60 questions an hour, and when those are gone the person hears it', async () => {
  let room = 3, asked = 0;
  const items = [dated('a', '2026-05-01T10:00:00-04:00'), dated('b', '2026-05-02T10:00:00-04:00', { repository: { full_name: 'other/lib' } })];
  globalThis.fetch = async (u) => {
    if (u.includes('/search/')) return json({ total_count: 2, items });
    asked++; if (room-- <= 0) return json({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0' });
    return json(u.includes('/users/') ? [{ full_name: 'Robin/app', language: 'Go', created_at: '2026-04-01T10:00:00Z', pushed_at: '2026-05-01T10:00:00Z' }] : { full_name: 'other/lib', language: 'Rust', created_at: '2020-01-01T10:00:00Z' });
  };
  const first = await fetchCommits('robin', 2026), again = await fetchCommits('robin', 2026);
  assert.equal(asked, 2); assert.deepEqual(again, first); assert.equal(first.note, undefined); assert.equal(first.repoInfo['other/lib'].created, null);
  delete mem['commit-rewind-pages']; room = 0;
  const bare = await fetchCommits('robin', 2026);
  assert.equal(bare.commits.length, 2); assert.match(bare.note, /did not give the languages and start dates.* in an hour/);
  room = 9; assert.equal((await fetchCommits('robin', 2026)).note, undefined); // an answer that did not come is not kept
});
