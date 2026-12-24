import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
const mem = {}; globalThis.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v), removeItem: (k) => delete mem[k] };
let gone; globalThis.location = { origin: 'https://site.test', pathname: '/', search: '', assign: (u) => (gone = new URL(u)) };
const { addPublic, applyChoices, fetchPrivate, finishSignIn, signIn } = await import('../src/private.js');
const { buildStats } = await import('../src/stats.js');
const config = { clientId: 'id1', slug: 'cw', exchange: 'https://fn.test' };
const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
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
const commit = (sha, parents = 1) => ({ sha, parents: Array(parents).fill({}), commit: { author: { date: '2026-05-01T10:00:00Z' }, message: 'acme work\n\nmore' } });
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
test('public commits fill the gaps and are never counted twice', () => {
  const c = (sha, repo, date = '2026-05-01T10:00:00') => ({ sha, repo, date, subject: 'x' });
  const mine = { commits: [c('1', 'me/acme'), c('2', 'me/open')], repoInfo: { 'me/acme': { private: true, language: 'Go' }, 'me/open': { private: false } } };
  const pub = { commits: [c('2', 'me/open'), c('3', 'me/open'), c('1', 'other/fork'), c('4', 'other/tool'), c('5', 'other/tool', '2025-12-31T23:00:00')], repoInfo: { 'me/open': { language: 'Rust' }, 'other/tool': { language: 'C' } } };
  const d = addPublic(mine, pub, 2026);
  assert.deepEqual(d.commits.map((x) => x.sha), ['1', '2', '4']); assert.equal(d.repoInfo['other/tool'].language, 'C'); assert.equal(d.repoInfo['me/open'].private, false);
  assert.equal(addPublic(mine, null, 2026).commits.length, 2);
});
test('a renamed or hidden project keeps its real name out of the word slide', () => {
  const commits = ['one', 'two', 'three'].map((n) => ({ repo: 'corp/acmeshop', date: '2026-05-01T10:00:00', subject: `Acme checkout ${n}` }));
  const data = { commits, repoInfo: { 'corp/acmeshop': { private: true } } };
  const word = (choice) => { const k = applyChoices(data, { 'corp/acmeshop': choice }); return buildStats(k.commits, { year: 2026, name: 'x', repoInfo: k.repoInfo, hideWords: k.hideWords }).word.word; };
  assert.equal(word({}), 'checkout'); assert.equal(word({ name: 'Big client' }), 'checkout'); assert.equal(word({ name: 'acmeshop' }), 'acme');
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
  const src = readFileSync(new URL('../server/index.ts', import.meta.url), 'utf8').replace(/: Request|: Promise<Response>|: number|: unknown/g, '').replace(/^if \(import.meta.*$/m, '');
  globalThis.Deno = { env: { get: () => '' } };
  const { handle } = await import(`data:text/javascript,${encodeURIComponent(src)}`), env = { id: 'i', secret: 's', site: 'https://site.test' };
  const ask = (origin, body) => handle(new Request('https://fn.test', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), env);
  globalThis.fetch = async () => json({ access_token: 'tok', refresh_token: 'long' });
  const good = { code: 'abcdefghij12', verifier: 'v'.repeat(43) };
  assert.equal((await ask('https://evil.test', good)).status, 403); assert.equal((await ask('https://site.test', { code: 'x' })).status, 400);
  assert.deepEqual(await (await ask('https://site.test', good)).json(), { token: 'tok' });
});
test('short parts and accents in a hidden name stay hidden', () => {
  const words = (repo) => applyChoices({ commits: [{ repo, date: '2026-05-01', subject: 'x' }], repoInfo: { [repo]: { private: true } } }, {}).hideWords;
  assert.ok(words('me/ac-me-shop').includes('acme')); assert.ok(words('me/b\u00fcro').includes('b\u00fcro')); assert.ok(words('me/bu\u0308ro').includes('b\u00fcro'));
});
