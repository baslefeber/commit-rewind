import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';
const mem = {}; globalThis.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v), removeItem: (k) => delete mem[k] };
const { DESIGNS, aiPart, lineUp, toolJoke, toolNames } = await import('../src/cards.js');
const { fetchCommits } = await import('../src/github.js');
const { addPublic, fetchPrivate, keepYear, keptYear, withoutTools } = await import('../src/private.js');
const { buildStats } = await import('../src/stats.js');
const { coAuthors, sortOut, toolOf } = await import('../src/tools.js');
const later = globalThis.setTimeout; globalThis.setTimeout = (f, ms) => later(f, ms / 500); // waiting takes no time here
beforeEach(() => Object.keys(mem).forEach((k) => delete mem[k]));
const json = (b, status = 200, headers = {}) => new Response(JSON.stringify(b), { status, headers });

test('knows the tools by account or address, and leaves people and chore bots alone', () => {
  assert.equal(toolOf({ login: 'lovable-dev[bot]' }), 'Lovable'); assert.equal(toolOf({ login: 'Copilot' }), 'Copilot'); assert.equal(toolOf({ email: 'noreply@anthropic.com', name: 'Claude' }), 'Claude');
  assert.equal(toolOf({ email: '161369871+google-labs-jules[bot]@users.noreply.github.com' }), 'Jules');
  for (const who of [{ login: 'dependabot[bot]' }, { login: 'github-actions[bot]' }, { login: 'renovate[bot]' }, { name: 'Claude', email: 'claude@monet.fr' }, { login: null, name: 'Devin' }, {}]) assert.equal(toolOf(who), undefined);
});

const by = (login, message = 'x', o = {}) => ({ sha: login + message, author: login && { login }, committer: { login: 'web-flow' }, commit: { message, author: { name: login, email: `${login}@mail.com`, date: '2026-05-01T10:00:00Z' }, committer: { email: 'noreply@github.com' } }, ...o });
test('elsewhere a tool only counts with the person in the commit', () => {
  const got = (it, owns, more = []) => sortOut([it, ...more], 'Robin', owns)[0], mine = by('robin');
  assert.equal(got(by('claude'), true).by, 'Claude'); assert.equal(got(by('claude'), false), undefined);
  assert.ok(got(by('claude', 'x\n\nCo-authored-by: Robin <12+robin@users.noreply.github.com>'), false)); assert.equal(got(by('claude', 'x\n\nCo-authored-by: Sam <12+sam@users.noreply.github.com>'), false), undefined);
  assert.ok(got(by('claude', 'x\n\nCo-authored-by: R <robin@mail.com>'), false, [mine])); // an address from the person's own commits
  assert.ok(got(by('claude', 'x', { committer: { login: 'robin' } }), false));
  // In your own repo it counts, unless it names somebody else and not you. An address that nobody knows can be yours.
  const [sam, sams, me] = ['Sam <12+sam@users.noreply.github.com>', 'Sam <sam@mail.com>', 'Robin <robin@mail.com>'].map((x) => `x\n\nCo-authored-by: ${x}`);
  assert.equal(got(by('claude', sam), true), undefined); assert.ok(got(by('claude', `${sam}\n${me.slice(3)}`), true, [mine])); assert.ok(got(by('claude', sams), true)); assert.equal(got(by('claude', sams), true, [by('sam')]), undefined);
  assert.equal(got(by('claude', 'x', { committer: { login: 'sam' } }), true), undefined); assert.ok(got(by('claude', 'x', { committer: { login: 'claude' } }), true)); assert.ok(got(by('claude', 'x\n\nCo-authored-by: Cursor <cursoragent@cursor.com>'), true));
  assert.equal(got(by('sam'), true), undefined); assert.equal(got(by('dependabot[bot]'), true), undefined);
  assert.deepEqual([got(mine).by, got(by('robin', 'x\n\nCo-Authored-By: Claude Opus <noreply@anthropic.com>')).with], [undefined, 'Claude']);
});

/** A public year: own commits by the person, and everything in the repos the person owns. */
const site = (own, home, broken = () => null) => { const asked = []; globalThis.fetch = async (u) => {
  if (!u.includes('/search/')) return json([]);
  const mine = u.includes('q=author:'), page = +new URL(u).searchParams.get('page'), list = mine ? own : home; asked.push((mine ? 'a' : 'u') + page);
  return broken(mine, page) || json({ total_count: list.length, items: list.slice((page - 1) * 100, page * 100) }); }; return asked; };
const item = (login, sha, repo = 'robin/app', o = {}) => ({ sha, author: { login }, repository: { full_name: repo, fork: false, ...o }, commit: { author: { date: '2026-05-01T10:00:00-04:00' }, message: 'x' } });
const many = (n, login, repo) => Array.from({ length: n }, (_, i) => item(login, `${login}${i}`, repo));
test('the public way adds what tools made in own repos, once', async () => {
  const own = [...many(30, 'robin'), ...many(5, 'robin', 'corp/x').map((x, i) => ({ ...x, sha: `c${i}` }))], tools = [...many(40, 'claude'), ...many(8, 'lovable-dev[bot]'), item('dependabot[bot]', 'd'), item('sam', 's'), item('claude', 'f', 'robin/copy', { fork: true }), item('claude', 'else', 'sam/app')];
  const asked = site(own, [...many(30, 'robin'), ...tools]), d = await fetchCommits('robin', 2026), w = buildStats(d.commits, { year: 2026, name: 'robin', ...d });
  assert.deepEqual([w.total, w.about, w.hand, w.typed], [83, '', 35, 48]); assert.deepEqual(w.ai.tools, [{ name: 'Claude', commits: 40 }, { name: 'Lovable', commits: 8 }]); assert.deepEqual(asked, ['a1', 'u1']); assert.equal(d.note, undefined);
});
test('no more pages are read when nothing new can be in them', async () => {
  const own = many(350, 'robin'), asked = site(own, own); await fetchCommits('robin', 2026);
  assert.deepEqual(asked, ['a1', 'a2', 'a3', 'a4', 'u1']);
});
test('when the search for tools fails, the rest still stands and a reload only asks for what is missing', async () => {
  const limit = () => json({ message: 'rate limit' }, 403), own = many(250, 'robin'), home = [...many(250, 'robin'), ...many(60, 'claude')];
  site(own, home, (mine) => !mine && limit());
  const d = await fetchCommits('robin', 2026); assert.deepEqual([d.commits.length, d.about], [250, undefined]); assert.match(d.note, /^If AI tools.*Reload this page/);
  const asked = site(own, home), e = await fetchCommits('robin', 2026); assert.equal(e.commits.length, 310); assert.deepEqual(asked, ['u1', 'u2', 'u3', 'u4']);
});
test('stays within ten searches a minute, and says that the total is a minimum', async () => {
  const own = many(600, 'robin'), home = [...many(500, 'claude'), ...many(600, 'robin')], asked = site(own, home), d = await fetchCommits('robin', 2026);
  assert.equal(asked.length, 10); assert.deepEqual([d.total, d.about, d.sampled], [1000, '+', 'tools']);
  const w = buildStats(d.commits, { year: 2026, name: 'robin', ...d }); assert.deepEqual([w.hand, w.typed], [600, 400]);
  for (const c of DESIGNS.filter((x) => x.fits?.(w) && !x.notes)) assert.match(c.post(w, true), /Counted from my 600 own commits and 400 by AI tools\.$/);
});

test('own commits in a copy do not end the search too early, and a search that found nothing says what it missed', async () => {
  const copy = many(100, 'robin', 'robin/copy').map((x) => ({ ...x, sha: `f${x.sha}`, repository: { ...x.repository, fork: true } })), own = [...copy, ...many(60, 'robin')];
  site(own, [...own, ...many(80, 'claude')]); assert.equal((await fetchCommits('robin', 2026)).commits.length, 240);
  mem['commit-rewind-pages'] = '{}'; site(many(20, 'robin'), [...many(1000, 'dependabot[bot]'), ...many(400, 'claude')]); await fetchCommits('robin', 2026);
  const cap = await fetchCommits('robin', 2026); assert.match(cap.note, /latest 1,000/); assert.equal(cap.about, undefined);
  mem['commit-rewind-pages'] = '{}'; site([], many(9, 'claude'), (mine) => !mine && json({ message: 'rate limit' }, 403)); await assert.rejects(fetchCommits('robin', 2026), /asks you to wait/);
  mem['commit-rewind-pages'] = '{}'; site([], []); assert.equal((await fetchCommits('robin', 2026)).commits.length, 0);
});
test('the share of the tools is about the days that both searches cover', () => {
  const list = (n, from, o) => Array.from({ length: n }, (_, i) => ({ repo: 'me/a', date: `2026-${from}-${10 + i % 9}T12:00:00Z`, subject: 'x', ...o }));
  const commits = [...list(100, '11'), ...list(20, '11', { by: 'Claude' }), ...list(80, '02', { by: 'Claude' })], w = buildStats(commits, { year: 2026, name: 'x', total: 900, about: '~', sampled: 'tools', since: '2026-11-10' });
  assert.deepEqual([w.ai.commits, aiPart(w), w.ai.since], [100, 17, '2026-11-10']); assert.equal(aiPart(buildStats(commits, { year: 2026, name: 'x' })), 50);
});
test('a type is about the person, not about a tool that never sleeps', () => {
  const day = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), days = (n, step, at, o) => Array.from({ length: n }, (_, i) => ({ repo: `r/${i % 3}`, date: `${day(at + i * step)}T12:00:00`, subject: 'x', ...o }));
  const type = (...c) => buildStats(c.flat(), { year: 2026, name: 'x' }).type;
  const daily = type(days(120, 1, 0, { by: 'Claude' }), days(30, 7, 0)); assert.equal(daily.name, 'The Builder'); assert.doesNotMatch(daily.line, /streak/);
  assert.equal(type(days(30, 7, 2, { by: 'Claude' }), days(30, 7, 5)).name, 'The Builder');
  assert.equal(type(days(50, 1, 0, { by: 'Claude' }), days(25, 1, 0)).fact, '25 days in a row by hand');
});

const repo = (name, o = {}) => ({ full_name: name, name, private: true, language: 'Go', fork: false, owner: { login: name.split('/')[0] }, created_at: '2026-02-01T10:00:00Z', pushed_at: '2026-05-01T00:00:00Z', ...o });
const row = (login, sha, message = 'x') => ({ ...by(login, message), sha, parents: [{}] }), rows = (n, login, k = login) => Array.from({ length: n }, (_, i) => row(login, k + i));
const signedIn = (repos) => { const asked = []; globalThis.fetch = async (u) => { const { pathname: p, searchParams: q } = new URL(u), page = +q.get('page');
  if (p === '/user') return json({ login: 'robin' }); if (p === '/user/installations') return json({ installations: [{ id: 1 }] }); if (p.endsWith('/contributors')) return json([...new Set([...repos[p.split('/').slice(2, 4).join('/')][1].map((c) => c.author.login), ...(repos[p.split('/').slice(2, 4).join('/')][2] || [])])].map((login) => ({ login }))); if (p.endsWith('/repositories')) return json({ repositories: Object.values(repos).map((r) => r[0]) });
  const name = p.split('/').slice(2, 4).join('/'), who = q.get('author'), list = repos[name][1].filter((c) => !who || c.author.login === who || c.commit.author.email === who); asked.push(`${name} ${who || ''}`); return json(list.slice((page - 1) * 100, page * 100)); }; return asked; };
test('the signed-in way asks no more than before, and leaves tools of others out', async () => {
  const asked = signedIn({ 'robin/shop': [repo('robin/shop'), [...rows(20, 'robin'), ...rows(30, 'claude'), ...rows(4, 'sam'), row('dependabot[bot]', 'd')]], 'robin/copy': [repo('robin/copy', { fork: true }), rows(9, 'claude', 'f')],
    'corp/app': [repo('corp/app'), [...rows(5, 'robin', 'r'), ...rows(7, 'cursoragent'), row('cursoragent', 'mine', 'x\n\nCo-authored-by: R <robin@mail.com>')], ['sam']] });
  const d = await fetchPrivate('t', 2026); assert.equal(asked.length, 3); assert.equal(d.unnamed, 7);
  assert.deepEqual([d.commits.length, d.commits.filter((c) => c.by === 'Claude').length, d.commits.filter((c) => c.by === 'Cursor').map((c) => c.sha)], [56, 30, ['mine']]);
});
test('a busy repo of many people is read per author, but your own from start to end', async () => {
  const list = [...rows(100, 'sam'), ...rows(20, 'robin'), ...rows(200, 'claude')]; signedIn({ 'robin/app': [repo('robin/app'), list] }); assert.equal((await fetchPrivate('t', 2026)).commits.length, 220);
  const asked = signedIn({ 'corp/big': [repo('corp/big'), [...rows(2, 'claude'), ...rows(400, 'sam'), ...rows(20, 'robin'), ...rows(8, 'claude', 'old')]] }), d = await fetchPrivate('t', 2026);
  assert.equal(d.commits.length, 20); assert.deepEqual(asked, ['corp/big ', 'corp/big robin']);
});
test('in a repo of an organisation the tools count when nobody else ever committed there', async () => {
  const list = [...rows(5, 'robin'), ...rows(200, 'claude')], read = async (...more) => { signedIn({ 'corp/solo': [repo('corp/solo'), list, more] }); const d = await fetchPrivate('t', 2026); return [d.commits.length, d.unnamed]; };
  assert.deepEqual(await read('dependabot[bot]'), [205, 0]); assert.deepEqual(await read('sam'), [5, 200]);
  signedIn({ 'corp/solo': [repo('corp/solo'), list.slice(5)] }); const none = await fetchPrivate('t', 2026); assert.deepEqual([none.commits.length, none.unnamed], [0, 200]);
});
test('the switch takes the tools out of everything, and a reload remembers it', () => {
  const c = (sha, o) => ({ sha, repo: 'robin/a', date: '2026-05-01T10:00:00', subject: 'x', ...o }), pub = { commits: [c('1'), c('2', { by: 'Claude' }), c('3', { with: 'Cursor' })], repoInfo: {}, about: '+', total: 3 };
  const d = addPublic({ commits: [], repoInfo: {} }, pub, 2026), off = withoutTools(d); assert.equal(d.recent, 3); assert.equal(off.recent, 2); assert.equal(withoutTools(addPublic({ commits: [], repoInfo: {} }, { ...pub, onlyTools: true }, 2026)).recent, undefined);
  const all = (picked) => addPublic({ commits: [], repoInfo: {}, read: picked }, { ...pub, onlyTools: true, mineToo: ['robin/a'] }, 2026); assert.deepEqual([all(['robin/a']).recent, all(['robin/a']).apart, all([]).recent, all([]).apart], [undefined, false, 3, true]); assert.ok(off.commits.length === 2 && !JSON.stringify(off.commits).includes('C'));
  keepYear({ year: 2026, user: 'robin', data: d, choices: {}, tools: false }); assert.equal(keptYear().tools, false); assert.equal(keptYear().data.commits[1].by, 'Claude');
});

const year = (hand, typed, o = {}, tool = 'Claude') => buildStats([...Array.from({ length: hand }, (_, i) => ({ repo: 'me/a', date: `2026-05-${10 + i % 9}T14:00:00Z`, subject: 'fix', ...o })), ...Array.from({ length: typed }, (_, i) => ({ repo: 'me/b', date: `2026-06-${10 + i % 9}T03:00:00Z`, subject: 'changes', by: Array.isArray(tool) ? tool[i % tool.length] : tool }))], { year: 2026, name: 'robin' });
test('tools count for the total, the days and the projects, but not for hours, words or a night owl', () => {
  const w = year(20, 60); assert.deepEqual([w.total, w.activeDays, w.repos, w.hours[3], w.hours[14], w.word.word], [80, 18, 2, 0, 20, 'fix']); assert.notEqual(w.type.name, 'The Night Owl');
  const late = buildStats([...Array.from({ length: 12 }, () => ({ repo: 'a', date: '2026-05-05T23:00:00Z', subject: 'x' })), ...Array.from({ length: 12 }, () => ({ repo: 'b', date: '2026-05-06T12:00:00Z', subject: 'x', by: 'Claude' }))], { year: 2026, name: 'x' }).type;
  assert.deepEqual([late.name, late.fact], ['The Night Owl', '100% of own commits after 10 pm']);
  const all = year(0, 60); assert.deepEqual([all.word, all.busiest.from], [undefined, undefined]); assert.ok(!lineUp(all).some((d) => d.name === 'Busiest hour'));
});
test('there is something to tell from 5 percent and 10 commits on, and the person is always in charge', () => {
  assert.equal(year(20, 9).ai, null); assert.equal(year(300, 12).ai, null); assert.equal(year(150, 10).ai.commits, 10); assert.equal(year(90, 0, { with: 'Cursor' }).ai.helped, true); assert.equal(year(90, 30, { with: 'Cursor' }).ai.together, 90);
  const place = (w) => lineUp(w).findIndex((d) => d.name === 'Made with AI'); assert.equal(place(year(50, 50)), 1); assert.ok(place(year(150, 12)) > 1);
  const years = [year(0, 60), year(10, 90), year(50, 50), year(70, 30), year(150, 12), year(90, 0, { with: 'Cursor' })], jokes = years.map((w) => toolJoke(w, 'you')); assert.equal(new Set(jokes).size, 6);
  const card = DESIGNS.find((d) => d.name === 'Made with AI');
  for (const w of years) { assert.doesNotMatch(toolJoke(w, 'they') + card.post(w, false), /\b(I|my|you)\b|undefined/i); assert.match(card.post(w, true), /\bmy\b/); }
  assert.equal(toolNames(year(0, 20, {}, ['OpenHands', 'OpenCode']).ai, 'My'), 'My AI tools');
  assert.equal(toolNames(year(0, 20, {}, ['Claude', 'Lovable']).ai, 'Your'), 'Claude and Lovable'); assert.equal(toolNames(year(0, 30, {}, ['Claude', 'Lovable', 'v0']).ai, 'Your'), 'Your AI tools');
});

test('the command line counts tools in your own repos, and with your name on it elsewhere', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rewind-')), out = join(dir, 'out.html');
  const git = (where, ...args) => execFileSync('git', ['-C', where, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' }, stdio: 'pipe' });
  const commit = (r, name, email, message, day) => execFileSync('git', ['-C', join(dir, r), '-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '--allow-empty', '-qm', message], { stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_DATE: `2025-05-${day}T10:00:00Z`, GIT_COMMITTER_DATE: `2025-05-${day}T10:00:00Z` } });
  const claude = ['Claude', 'noreply@anthropic.com'], me = ['Robin', 'robin@mail.com'];
  try {
    for (const r of ['mine', 'team']) { execFileSync('git', ['init', '-q', join(dir, r)], { stdio: 'pipe' }); commit(r, ...me, `start ${r}`, 10); commit(r, ...claude, `add ${r}`, 11); commit(r, 'dependabot[bot]', '1+dependabot[bot]@users.noreply.github.com', 'bump', 12); }
    commit('mine', 'Robin', 'old@mail.com', 'from another laptop', 13); commit('mine', ...me, 'with help\n\nCo-Authored-By: Claude <noreply@anthropic.com>', 14);
    commit('team', 'Sam', 'sam@mail.com', 'hello', 13); commit('team', ...claude, 'for robin\n\nCo-authored-by: Robin <robin@mail.com>', 14);
    for (const [k, v] of [['user.name', 'Robin'], ['user.email', 'robin@mail.com']]) git(join(dir, 'mine'), 'config', k, v);
    const run = (...more) => { execFileSync('node', [new URL('../bin/commit-rewind.js', import.meta.url).pathname, dir, '--year', '2025', '--author', 'robin@mail.com', '--out', out, ...more], { cwd: join(dir, 'mine'), stdio: 'pipe' }); return JSON.parse(readFileSync(out, 'utf8').match(/^const w = (.*);$/m)[1]); };
    const w = run(); assert.deepEqual([w.total, w.hand, w.typed], [5, 3, 2]); assert.deepEqual([run('--skip-ai').total], [3]);
    // Another name with as many commits as you makes it unclear whose repo it is, until you say that it is you. Commits that name somebody else never count.
    for (const n of [15, 16, 17]) commit('mine', 'robin-dev', '1+robin-dev@users.noreply.github.com', `edit ${n}`, n);
    commit('mine', ...claude, 'for sam\n\nCo-authored-by: Sam <2+sam@users.noreply.github.com>', 18);
    assert.equal(run().typed, 1); const both = run('--author', '1+robin-dev@users.noreply.github.com'); assert.deepEqual([both.hand, both.typed], [6, 2]);
    execFileSync('git', ['init', '-q', join(dir, 'theirs')], { stdio: 'pipe' }); commit('theirs', ...claude, 'all by a tool', 11); assert.equal(run().typed, 1);
    writeFileSync(join(dir, 'c.json'), '{"projects":{"theirs":{"mine":true}}}'); assert.equal(run('--config', join(dir, 'c.json')).typed, 2);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a commit message with endless spaces does not freeze the page', () => {
  const start = performance.now();
  for (const text of [`Co-authored-by:${' '.repeat(60000)}`, `Co-authored-by: ${'a '.repeat(30000)}`, `${' '.repeat(60000)}x`, 'Co-authored-by: a <'.repeat(5000)]) coAuthors(text);
  assert.ok(performance.now() - start < 500);
  assert.deepEqual(coAuthors('Fix\n\nCo-authored-by:   Robin B  <robin@example.com>'), [{ name: 'Robin B', email: 'robin@example.com' }]);
});
