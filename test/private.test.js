import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
const mem = {}; globalThis.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v), removeItem: (k) => delete mem[k] };
let gone; globalThis.location = { origin: 'https://site.test', pathname: '/', search: '', assign: (u) => (gone = new URL(u)) };
const { startAgain, startedHere, isPicking, startPicking, addPublic, applyChoices, fetchPrivate, finishSignIn, firstChoices, forgetYear, hideNames, keepYear, keptYear, signIn } = await import('../src/private.js');
const { buildStats } = await import('../src/stats.js');
const config = { clientId: 'id1', slug: 'cw', exchange: 'https://fn.test' };
const json = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });
const later = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => later(f, ms / 500); // waiting takes no time here
beforeEach(() => Object.keys(mem).forEach((k) => delete mem[k]));

test('sign-in round trip checks state and sends the verifier', async () => {
  await signIn(config, 2026);
  assert.equal(gone.searchParams.get('code_challenge').length, 43); assert.equal(gone.searchParams.has('scope'), false);
  let sent; globalThis.fetch = async (u, o) => { sent = JSON.parse(o.body); return json({ token: 't' }); };
  const r = await finishSignIn(config, new URLSearchParams({ code: 'c', state: gone.searchParams.get('state') }));
  assert.deepEqual(r, { token: 't', year: 2026 }); assert.ok(sent.verifier.length >= 43);
  assert.deepEqual(await finishSignIn(config, new URLSearchParams({ setup_action: 'install' })), { token: 't', year: 2026 });
});
test('a sign-in from somewhere else is refused', async () => {
  await signIn(config, 2026); globalThis.fetch = () => assert.fail('no request expected');
  await assert.rejects(finishSignIn(config, new URLSearchParams({ code: 'c', state: 'other' })), /not started/);
});
const repo = (n, o = {}) => ({ full_name: n, private: true, language: 'Go', fork: false, owner: { login: 'me' }, created_at: '2026-02-01T10:00:00Z', pushed_at: '2026-05-01T00:00:00Z', ...o });
const commit = (sha, parents = 1) => ({ sha, author: { login: 'me' }, parents: Array(parents).fill({}), commit: { author: { date: '2026-05-01T10:00:00Z' }, message: 'acme work\n\nmore' } });
test('reads picked repos, pages through commits, skips merges, empty and forbidden repos', async () => {
  globalThis.fetch = async (u) => { const x = new URL(u), p = x.pathname, page = +x.searchParams.get('page');
    if (p === '/user') return json({ login: 'me' });
    if (p === '/user/installations') return json({ installations: [{ id: 1 }] });
    if (p.endsWith('/repositories')) return json({ repositories: [repo('me/acme-shop'), repo('me/open', { private: false }), repo('me/empty'), repo('me/locked'), repo('me/old', { pushed_at: '2024-01-01' })] });
    if (p.includes('empty')) return json({}, 409); if (p.includes('locked')) return json({}, 403); if (p.includes('old')) assert.fail('old repo');
    if (p.includes('acme')) return json(page === 1 ? Array.from({ length: 100 }, (_, i) => commit(`a${i}`)) : [commit('b1'), commit('b2', 2)]);
    return json([commit('o1')]); };
  const d = await fetchPrivate('t', 2026);
  assert.equal(d.commits.length, 102); assert.deepEqual(d.skipped, ['me/locked']); assert.equal(d.commits[0].subject, 'acme work');
  const kept = applyChoices(d, {});
  assert.equal(kept.repoInfo['me/acme-shop'].name, 'Private project 1'); assert.equal(kept.repoInfo['me/open'].name, 'open'); assert.ok(kept.hideWords.includes('acme'));
  assert.ok(!JSON.stringify(Object.values(kept.repoInfo)).includes('acme'));
  const named = applyChoices(d, { 'me/acme-shop': { name: 'Acme' }, 'me/open': { use: false } });
  assert.equal(named.commits.length, 101); assert.ok(!named.hideWords.includes('acme'));
});
const github = (names, commits) => { const asked = []; globalThis.fetch = async (u) => { const p = new URL(u).pathname; asked.push(p);
  if (p === '/user') return json({ login: 'me' }); if (p === '/user/installations') return json({ installations: [{ id: 1 }, { id: 2, account: { login: 'corp' } }] });
  if (p.endsWith('/1/repositories')) return json({ repositories: names.map((n) => repo(n)) }); if (p.endsWith('/2/repositories')) return json({ message: 'suspended' }, 403);
  return commits(p.split('/')[3], p); }; return asked; };
test('one dropped repo does not lose the sign-in or the rest, and can be read later', async () => {
  let down = true; const names = Array.from({ length: 30 }, (_, i) => `me/r${i}`);
  github(names, (n) => { if (n === 'r7' && down) throw new TypeError('Failed to fetch'); return json([commit(n)]); });
  const d = await fetchPrivate('t', 2026);
  assert.equal(d.commits.length, 29); assert.deepEqual(d.left.map((r) => r.full_name), ['me/r7']); assert.deepEqual(d.skipped, ['corp/*', 'me/r7']); assert.match(d.stopped.message, /could not be reached/);
  down = false; const asked = github(names, (n) => json([commit(n)])), e = await fetchPrivate('t', 2026, undefined, d);
  assert.deepEqual([e.commits.length, e.left.length, e.stopped, e.repos, e.user], [30, 0, null, 30, 'me']); assert.deepEqual(e.skipped, ['corp/*']); assert.equal(asked.length, 1);
});
test('a rate limit stops the reading, and says what is left and how long to wait', async () => {
  let n = 0; const asked = github(Array.from({ length: 30 }, (_, i) => `me/r${i}`), (name) => (++n > 19 ? json({ message: 'You have exceeded a secondary rate limit' }, 403, { 'retry-after': '41' }) : json([commit(name)])));
  const d = await fetchPrivate('t', 2026);
  assert.deepEqual([d.commits.length, d.left.length, d.repos, d.stopped.wait], [19, 11, 30, 41]); assert.ok(asked.length <= 4 + 25);
});
test('gives up when GitHub is down, but not on an expired sign-in', async () => {
  const names = Array.from({ length: 40 }, (_, i) => `me/r${i}`), asked = github(names, () => json({}, 502)), d = await fetchPrivate('t', 2026);
  assert.equal(d.left.length, 40); assert.ok(asked.length < 60);
  github(names, () => json({}, 401)); await assert.rejects(fetchPrivate('t', 2026), (e) => e.status === 401 && /expired/.test(e.message));
});
test('missing older public commits make the total a minimum, but not for private projects alone', () => {
  const many = (n, r) => Array.from({ length: n }, (_, i) => ({ sha: `${r}${i}`, repo: r, date: '2026-05-01T10:00:00', subject: 'x' }));
  const mine = { commits: many(60, 'me/secret'), repoInfo: { 'me/secret': { private: true } } }, d = addPublic(mine, { commits: many(1000, 'me/open'), repoInfo: {}, total: 5000, about: '~' }, 2026);
  const stats = (choices) => { const k = applyChoices(d, choices), w = buildStats(k.commits, { year: 2026, name: 'me', ...k }); return [w.total, w.about, w.sampled, w.recent]; };
  assert.deepEqual(stats({}), [1060, '+', 'public', 1000]); assert.deepEqual(stats({ 'me/open': { use: false } }), [60, '', '', undefined]);
  // All public repos picked: nothing is missing, however many there are.
  const all = addPublic({ commits: many(5000, 'me/open'), repoInfo: { 'me/open': { private: false } } }, { commits: many(1000, 'me/open'), repoInfo: {}, total: 5000, about: '~' }, 2026);
  assert.deepEqual([all.commits.length, all.recent], [5000, undefined]);
});
test('public commits fill the gaps and are never counted twice', () => {
  const c = (sha, repo, date = '2026-05-01T10:00:00') => ({ sha, repo, date, subject: 'x' });
  const mine = { commits: [c('1', 'me/acme'), c('2', 'me/open')], repoInfo: { 'me/acme': { private: true, language: 'Go' }, 'me/open': { private: false } } };
  const pub = { commits: [c('2', 'me/open'), c('3', 'me/open'), c('1', 'other/fork'), c('4', 'other/tool'), c('5', 'other/tool', '2025-12-31T23:00:00')], repoInfo: { 'me/open': { language: 'Rust' }, 'other/tool': { language: 'C' } } };
  const d = addPublic(mine, pub, 2026);
  assert.deepEqual(d.commits.map((x) => x.sha), ['1', '2', '4']); assert.equal(d.repoInfo['other/tool'].language, 'C'); assert.equal(d.repoInfo['me/open'].private, false);
  assert.equal(addPublic(mine, null, 2026).commits.length, 2);
});
test('a renamed or hidden project keeps its real name out of the word slide', () => {
  const commit = (repo, subject) => ({ repo, date: '2026-05-01T10:00:00', subject });
  const commits = [...['one', 'two', 'three'].map((n) => commit('corp/acmeshop', `Acme checkout ${n}`)), commit('x/open', 'Acme checkout'), commit('x/open', 'Sort checkout')];
  const data = { commits, repoInfo: { 'corp/acmeshop': { private: true } } };
  const word = (choice, all = data) => { const k = applyChoices(all, { 'corp/acmeshop': choice }); return buildStats(k.commits, { year: 2026, name: 'x', repoInfo: k.repoInfo, hideWords: k.hideWords }).word; };
  assert.equal(word({}).word, 'checkout'); assert.equal(word({ name: 'Big client' }).word, 'checkout'); assert.equal(word({ name: 'acmeshop' }).word, 'checkout');
  assert.equal(word({}).count, 5); // it is on screen because of the public commits, but it counts all of them
  assert.equal(word({}, { ...data, commits: commits.slice(0, 3) }), undefined); // what hidden projects say stays hidden
});
test('local clones share one hidden name, and the folder above counts as part of it', () => {
  const c = (repo) => ({ repo, date: '2026-05-01T10:00:00', subject: 'x' });
  const k = applyChoices({ commits: [c('/a/site'), c('/a/site'), c('/b/site'), c('/b/tool')], repoInfo: { '/a/site': { name: 'site', path: 'client/site', private: true }, '/b/site': { name: 'site', path: 'old/site', private: true }, '/b/tool': { name: 'tool', path: 'tool', private: true } } }, {});
  assert.deepEqual(Object.values(k.repoInfo).map((i) => i.name), ['Private project 1', 'Private project 1', 'Private project 2']); assert.ok(k.hideWords.includes('client'));
});
test('no repos picked yet gives null', async () => {
  globalThis.fetch = async (u) => json(u.includes('installations') ? { installations: [] } : { login: 'me' });
  assert.equal(await fetchPrivate('t', 2026), null);
});
test('the server only answers the site and never returns the refresh token', async () => {
  const src = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8').replace(/: Request|: Promise<Response>|: number|: unknown/g, '').replace(/^Deno\.serve.*$/m, '');
  globalThis.Deno = { env: { get: () => '' } };
  const { handle } = await import(`data:text/javascript,${encodeURIComponent(src)}`), env = { id: 'i', secret: 's', site: 'https://site.test' };
  const ask = (origin, body) => handle(new Request('https://fn.test', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), env);
  globalThis.fetch = async () => json({ access_token: 'tok', refresh_token: 'long' });
  const good = { code: 'abcdefghij12', verifier: 'v'.repeat(43) };
  assert.equal((await ask('https://evil.test', good)).status, 403); assert.equal((await ask('https://site.test', { code: 'x' })).status, 400);
  assert.deepEqual(await (await ask('https://site.test', good)).json(), { token: 'tok' });
  // GitHub that never answers, and GitHub with a page instead of an answer.
  const alive = setInterval(() => {}, 50), late = () => handle(new Request('https://fn.test', { method: 'POST', headers: { origin: 'https://site.test' }, body: JSON.stringify(good) }), env, 20);
  globalThis.fetch = (u, o) => new Promise((ok, no) => o.signal.addEventListener('abort', () => no(o.signal.reason)));
  const res = await late(); clearInterval(alive);
  assert.equal(res.status, 502); assert.equal(res.headers.get('access-control-allow-origin'), 'https://site.test');
  globalThis.fetch = async () => new Response('<html>'); assert.equal((await late()).status, 502);
});
test('short parts and accents in a hidden name stay hidden', () => {
  const words = (repo) => applyChoices({ commits: [{ repo, date: '2026-05-01', subject: 'x' }], repoInfo: { [repo]: { private: true } } }, {}).hideWords;
  assert.ok(words('me/微信').includes('微信')); assert.ok(!words('me/go-x').includes('go'));
  assert.ok(words('me/ac-me-shop').includes('acme')); assert.ok(words('me/b\u00fcro').includes('b\u00fcro')); assert.ok(words('me/bu\u0308ro').includes('b\u00fcro'));
});

test('hiding the name on a card takes it off every card, and nothing else', () => {
  const commit = (repo, subject) => ({ repo, subject, date: '2026-05-05T12:00:00Z' }), info = { 'me/zebra-shop': { private: true }, 'me/notes': { private: true }, 'me/open': {} };
  const data = { commits: [...Array(5).fill(commit('me/zebra-shop', 'zebra')), commit('me/notes', 'x'), commit('me/open', 'y')], repoInfo: info };
  const make = (choices) => { const kept = applyChoices(data, choices); return buildStats(kept.commits, { year: 2026, name: 'me', ...kept }); };
  const all = firstChoices(Object.keys(info)), before = make(all);
  assert.ok(before.projects[0].secret && before.word.fromPrivate); assert.ok(!before.projects.find((p) => p.name === 'open').secret);
  for (const names of [{ project: 'zebra-shop' }, { word: 'zebra' }]) {
    const after = make(hideNames(all, names, info, 'me'));
    assert.deepEqual(after.projects.map((p) => p.name).sort(), ['Private project 1', 'notes', 'open']); assert.ok(!after.projects[0].secret && after.word?.word !== 'zebra');
  }
  assert.equal(all['me/zebra-shop'].name, 'zebra-shop'); // the first choices stay as they were
  assert.ok(!make({ ...all, 'me/zebra-shop': { use: true, name: 'Client work' } }).projects[0].secret);
});

test('a signed-in year survives a reload without the token, until it is forgotten', () => {
  const data = { commits: [{ sha: 'a1', repo: 'me/a', date: '2026-05-05T12:00:00Z', subject: 'x' }], repoInfo: { 'me/a': { private: true } } };
  keepYear({ year: 2026, user: 'me', note: '', data, choices: firstChoices(['me/a']), signed: false, shown: 'choose', end: true, talks: {}, chats: null, token: 'tok' });
  const kept = keptYear();
  assert.deepEqual([kept.user, kept.signed, kept.shown, kept.end, kept.data.commits.length], ['me', false, 'choose', true, 1]); assert.doesNotMatch(JSON.stringify(mem), /tok/);
  forgetYear(); assert.equal(keptYear(), null); assert.deepEqual(mem, {});
});

test('a word that is only in private commits is flagged, and a plain coding word is not', () => {
  const word = (subject, more = []) => buildStats([...Array.from({ length: 6 }, () => ({ repo: 'me/portal', date: '2026-05-05T12:00:00Z', subject })), ...more], { year: 2026, name: 'me', repoInfo: { 'me/portal': { private: true } } }).word;
  assert.ok(word('acmecorp').inPrivate && !word('acmecorp').fromPrivate); assert.ok(!word('fix').inPrivate);
  assert.ok(!word('acmecorp', [{ repo: 'me/open', date: '2026-05-05T12:00:00Z', subject: 'acmecorp' }]).inPrivate);
});

test('what a reopened tab brings back gets too old', () => {
  const real = Date.now, data = { commits: [], repoInfo: {} };
  sessionStorage.setItem('commit-rewind-signin', JSON.stringify({ token: 't', at: real() })); startPicking(); keepYear({ year: 2026, user: 'me', data });
  try {
    Date.now = () => real() + 14 * 6e4; assert.ok(isPicking() && keptYear());
    Date.now = () => real() + 16 * 6e4; assert.ok(!isPicking() && keptYear()); assert.ok(!('commit-rewind-signin' in mem));
    Date.now = () => real() + 121 * 6e4; assert.equal(keptYear(), null); assert.deepEqual(mem, {});
  } finally { Date.now = real; }
});

test('only a start in this tab signs in without a tap', () => {
  assert.ok(!startedHere()); startAgain(); assert.ok(startedHere());
});
test('a sign-in that fails says whose fault it is', async () => {
  const says = async (answer) => { await signIn(config, 2026); globalThis.fetch = answer; return (await finishSignIn(config, new URLSearchParams({ code: 'c', state: gone.searchParams.get('state') })).catch((e) => e)).message; };
  for (const s of [400, 401]) assert.match(await says(async () => json({}, s)), /GitHub did not accept/);
  for (const s of [402, 403, 429, 500, 503]) assert.match(await says(async () => json({}, s)), /Our sign-in is not working/);
  assert.match(await says(async () => { throw new TypeError('Failed to fetch'); }), /Our sign-in did not answer/);
  const { setItem } = sessionStorage; sessionStorage.setItem = () => { throw new Error('denied'); };
  try { await assert.rejects(signIn(config, 2026), /blocks storage/); } finally { sessionStorage.setItem = setItem; }
});
