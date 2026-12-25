// Optional sign-in, for people who want their private repos in the story.
// The GitHub App may only read, and only the repos the person picks. The token lives in this tab and is dropped after use.
import { ask, localIso } from './github.js';
import { fromPrivate, wordsIn } from './stats.js';
import { isApp, sortOut, toolOf } from './tools.js';

const KEY = 'commit-rewind-signin';

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const FRESH = 15 * 6e4, KEPT = 120 * 6e4; // a browser may bring a closed tab back, so what is in it gets too old: the token after 15 minutes, the year after two hours
const store = { get: () => { try { const v = JSON.parse(sessionStorage.getItem(KEY)) || {}; if (!v.token || Date.now() - v.at < FRESH) return v; store.clear(); } catch { /* storage is blocked */ } return {}; }, set: (v) => sessionStorage.setItem(KEY, JSON.stringify({ ...v, at: Date.now() })), clear: () => { try { sessionStorage.removeItem(KEY); } catch { /* storage is blocked, so nothing was kept */ } } };

/** config: { clientId, slug, exchange }, exchange being the address of server/index.ts */
export async function signIn(config, year) {
  const state = random(), verifier = random();
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  try { store.set({ state, verifier, year }); } catch { throw new Error('Your browser blocks storage for this site, and the sign-in needs it. Allow it, or type your username for your public commits.'); }
  location.assign(`https://github.com/login/oauth/authorize?${new URLSearchParams({ client_id: config.clientId, state, code_challenge: challenge, code_challenge_method: 'S256', redirect_uri: location.origin + location.pathname })}`);
}

export const installUrl = (config) => `https://github.com/apps/${config.slug}/installations/new`;

/** Call on load. Returns { token, year } when the person just came back from GitHub, otherwise null. */
export async function finishSignIn(config, params = new URLSearchParams(location.search)) {
  const saved = store.get();
  if (params.has('error')) { store.clear(); throw new Error('You stopped the sign-in, so nothing was read.'); }
  // Going back in the browser can bring an old code along. The token we already have still works, so that code is ignored.
  if (saved.token && (saved.picking || params.has('code') || params.has('setup_action'))) return { token: saved.token, year: saved.year, ...(saved.picking && { picking: true }) };
  if (params.has('code') && params.has('state')) {
    if (!saved.state || params.get('state') !== saved.state) { store.clear(); throw new Error('That sign-in was not started in this tab. Try again.'); }
    const body = JSON.stringify({ code: params.get('code'), verifier: saved.verifier });
    const data = await ask(config.exchange, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }).catch((e) => {
      if (e.status === 400 || e.status === 401) return null; // the code is refused, anything else is about our own function and not about GitHub
      store.clear(); throw new Error(e.status ? 'Our sign-in is not working right now. Type your username for your public commits, or try again later.' : 'Our sign-in did not answer. Try again, or type your username for your public commits.');
    });
    if (!data?.token) { store.clear(); throw new Error('GitHub did not accept the sign-in. Try again.'); }
    store.set({ token: data.token, year: saved.year });
    return { token: data.token, year: saved.year };
  }
  return null;
}

/** Remembers that somebody is off to GitHub to pick repos, so any way back to this page carries on from there. */
export const startPicking = () => store.set({ ...store.get(), picking: true });
export const isPicking = () => { const s = store.get(); return !!(s.token && s.picking); };
/** For somebody who goes back to GitHub for more repos. The way back then signs in by itself, which a link from somebody else never does. */
export const startAgain = () => store.set({ again: true });
export const startedHere = () => { const s = store.get(); return !!(s.state || s.again); };

/** Whether GitHub has repos for us by now. A hiccup counts as not yet, an expired sign-in does not. */
export async function hasRepos(token) {
  try { return (await ask('/user/installations?per_page=1', { token, tries: 1, cache: 'no-store' })).installations?.length > 0; } catch (e) { if (e.status === 401) throw e; return false; }
}

export const signOut = () => store.clear();

/**
 * Reads the picked repos. One that fails does not take the rest down, and before (an earlier result) carries on with what was left.
 * @returns null when the person has not picked any repos yet, so the page can send them to installUrl. Otherwise { user, commits, repoInfo,
 * repos: how many there are to read, skipped: names of all that could not be read,
 * read: names of the ones that were, unnamed: how many commits by tools were left out because nobody can tell whose they are, left: the ones among them worth another try, stopped: why, as an error }
 */
export async function fetchPrivate(token, year, onProgress = () => {}, before = null) {
  const get = (path) => ask(path, { token, tries: 3 }).catch((e) => { if (e.status === 409) return []; throw e; }); // 409 is an empty repo
  /** Every page of a list. enough gets what is in and the number of the page when there are more, and ends it there when it says true. */
  const all = async (path, pick = (x) => x, enough = () => false) => {
    const out = [];
    for (let n = 1; ; n++) { const page = pick(await get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${n}`)); out.push(...page); if (page.length < 100 || enough(out, n)) return out; }
  };
  const refused = (e) => !!e.status && !e.limited && e.status !== 401 && e.status < 500; // asking again will not help
  let { user, queue, skipped } = before ? { user: before.user, queue: [...before.left], skipped: before.skipped.filter((n) => !before.left.some((r) => r.full_name === n)) } : { skipped: [] };
  if (!before) {
    const [me, installs] = await Promise.all([get('/user'), all('/user/installations', (x) => x.installations || [])]);
    if (!installs.length) return null;
    const lists = await Promise.all(installs.map((i) => all(`/user/installations/${i.id}/repositories`, (x) => x.repositories || []).catch((e) => { if (!refused(e)) throw e; skipped.push(`${i.account?.login}/*`); return []; })));
    user = me.login;
    queue = [...new Map(lists.flat().map((r) => [r.full_name, r])).values()].filter((r) => r.pushed_at >= `${year}-01-01`);
  }
  const since = new Date(year, 0, 1).toISOString(), until = new Date(year + 1, 0, 1).toISOString();
  const commits = [...(before?.commits || [])], repoInfo = { ...before?.repoInfo }, left = [], read = [...(before?.read || [])], seen = new Set(commits.map((c) => c.sha));
  let unnamed = before?.unnamed || 0;
  /**
   * What counts in one repo. All its commits are read, so what the tools made comes along without asking for more. A busy repo is mostly the work of others.
   * There it goes on per author: the person, and the tools seen so far that worked for them. In the person's own repo only after 3,000 commits, because
   * every tool commit in there can count.
   */
  const commitsOf = async (r) => {
    const path = `/repos/${r.full_name}/commits?since=${since}&until=${until}`, owns = !r.fork && r.owner.login === user, solo = (list) => list.filter((c) => c.parents.length < 2);
    const pick = (list, own = owns) => sortOut(solo(list), user, own), tool = (c) => toolOf({ login: c.author?.login, ...c.commit.author });
    const other = (c) => c.author?.login !== user && !tool(c) && !isApp({ login: c.author?.login, ...c.commit.author });
    let busy = false;
    const list = await all(path, undefined, (some, n) => n === (owns ? 30 : 1) && (busy = some.some(other) && pick(some).length < solo(some).length / 2));
    if (busy) {
      const tools = new Set(pick(list).filter((x) => x.by).map((x) => x.it.commit.author.email).filter(Boolean));
      const lists = []; for (const author of [user, ...tools]) lists.push(...await all(`${path}&author=${encodeURIComponent(author)}`));
      return pick(lists);
    }
    const mine = pick(list), ownable = owns || r.fork ? mine : pick(list, true);
    if (ownable.length === mine.length) return mine;
    // Tools worked in a repo of an organisation, without a name on it. When this person is the only one who ever committed there, it is theirs too.
    const alone = mine.length > 0 && !list.some(other) && await all(`/repos/${r.full_name}/contributors?anon=1`).then((l) => l.length > 0 && l.every((c) => c.login === user || toolOf(c) || isApp(c) || c.type === 'Bot'), (e) => { if (!refused(e)) throw e; return false; });
    if (alone) return ownable;
    unnamed += ownable.length - mine.length;
    return mine;
  };
  const repos = before?.repos ?? queue.length;
  let stopped = null, failed = 0, done = false; // failed: how many in a row
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let r; !done && (r = queue.shift());) {
      try {
        const mine = (await commitsOf(r)).filter(({ it }) => !seen.has(it.sha));
        mine.forEach(({ it: c, by, with: helper }) => { if (seen.has(c.sha)) return; seen.add(c.sha); commits.push({ sha: c.sha, repo: r.full_name, date: localIso(c.commit.author.date), subject: c.commit.message.split('\n')[0], ...(by && { by }), ...(helper && { with: helper }) }); });
        if (mine.length) repoInfo[r.full_name] = { language: r.language, private: r.private, created: !r.fork && r.owner.login === user ? localIso(r.created_at) : null };
        read.push(r.full_name); failed = 0;
      } catch (e) {
        if (e.status === 401) throw e;
        if (refused(e)) skipped.push(r.full_name);
        else { left.push(r); if (!stopped?.limited) stopped = e; done ||= !!e.limited || ++failed >= 6; } // no use in going on when GitHub is closed for now
      }
      onProgress(commits.length);
    }
  }));
  left.push(...queue);
  return { user, commits, repoInfo, repos, read, unnamed, left, stopped, skipped: [...skipped, ...left.map((r) => r.full_name)] };
}

/**
 * Adds the public commits that the picked repos do not cover. Those are read from start to end, while the search may still know a commit that was rewritten since.
 * pub comes from fetchCommits, or is null when that failed.
 * recent is only there when older public commits are missing: how many of the latest ones GitHub gave. since comes along then, see buildStats.
 * onlyTools says that nothing but commits by tools can be missing, and apart that some of those are in repos that were not picked.
 */
export function addPublic(mine, pub, year) {
  const seen = new Set(mine.commits.map((c) => c.sha));
  const extra = (pub?.commits || []).filter((c) => !mine.repoInfo[c.repo] && !seen.has(c.sha));
  const commits = [...mine.commits, ...extra].filter((c) => c.date.startsWith(`${year}-`)), repoInfo = { ...pub?.repoInfo, ...mine.repoInfo };
  // The picked repos are read from start to end, so what the search missed is in there already when they are all of them.
  const apart = !!pub?.onlyTools && !pub.mineToo?.every((r) => mine.read?.includes(r)), whole = pub?.onlyTools && !apart;
  // Somebody who picked all their public repos has them all, also the ones past 1,000. GitHub's total is an estimate, so it may be 1% off.
  const open = commits.filter((c) => !repoInfo[c.repo]?.private).length, cut = !whole && (pub?.about === '+' || pub?.total > open * 1.01);
  return { commits, repoInfo, ...(cut && { recent: pub.commits.length, recentTyped: pub.commits.filter((c) => c.by).length, since: pub.since }), ...(pub?.onlyTools && { onlyTools: true, apart }) };
}

/** The same year with only what the person committed, for whoever switches the AI tools off. When only commits by tools were missing, it is complete then. */
export const withoutTools = (data) => ({ ...data, commits: data.commits.filter((c) => !c.by).map(({ with: _, ...c }) => c), since: undefined, ...(data.recent && { recent: data.onlyTools ? undefined : data.recent - (data.recentTyped || 0) }) });

/** The words in a name. Short parts are joined first, so "ac-me" gives "acme". Two letters are a whole word in Chinese, for one. */
export const nameWords = (s) => s.normalize('NFC').toLowerCase().split(/[\\/\s]+/).flatMap((part) => [
  ...wordsIn(part), ...part.replace(/\p{L}[\p{L}\p{M}]{2,}/gu, ' ').split(' ').map((x) => x.replace(/[^\p{L}\p{M}]/gu, '')).filter((x) => x.length > 2 || /^\p{L}{2}$/u.test(x) && !/\p{Script=Latin}/u.test(x))]);

/**
 * choices: { [repo]: { use: boolean, name: string } }. A blank name on a private repo becomes "Private project 1", and so on.
 * repoInfo may hold a name and a path, for repos that are known by a folder instead of owner/repo.
 * hideWords are the parts of real names that are not on screen, so the "most repeated word" slide cannot give them away.
 * The result can go into buildStats as it is. With older public commits missing it has about, sampled and recent too, unless only private repos are left.
 */
export function applyChoices({ commits, repoInfo, recent, since }, choices) {
  const count = {}, info = {}, hideWords = new Set(), numbered = new Map();
  commits.forEach((c) => (count[c.repo] = (count[c.repo] || 0) + 1));
  // A repo whose commits all sit in another copy has none left, but its name still has to stay hidden.
  for (const repo of Object.keys({ ...count, ...choices }).sort((a, b) => (count[b] || 0) - (count[a] || 0) || a.localeCompare(b))) {
    const own = choices[repo] || {}, base = repoInfo[repo] || {}, typed = (own.name || '').trim(), real = base.name || repo.split('/').pop();
    let name = typed || real;
    if (own.use !== false && base.private && !typed) {
      // Two clones of one project keep sharing a name.
      const key = base.name || repo;
      if (!numbered.has(key)) numbered.set(key, `Private project ${numbered.size + 1}`);
      name = numbered.get(key);
    }
    if (own.use === false || base.private || name !== real) {
      const shown = own.use === false ? [] : nameWords(name === numbered.get(base.name || repo) ? '' : name);
      nameWords(`${base.path || repo} ${real}`).forEach((w) => !shown.includes(w) && hideWords.add(w));
    }
    if (own.use !== false) info[repo] = { ...base, name };
  }
  const kept = commits.filter((c) => info[c.repo]), cut = recent && kept.some((c) => !info[c.repo].private);
  return { commits: kept, repoInfo: info, hideWords: [...hideWords], ...(cut && { about: '+', sampled: 'public', recent, since }) };
}

const realName = (repo) => repo.split('/').pop();

/** Everything with its real name, which is how a story starts. */
export const firstChoices = (repos) => Object.fromEntries(repos.map((r) => [r, { use: true, name: realName(r) }]));

/** Blanks the names of the private repos behind what a card shows, which is { project } or { word }. */
export function hideNames(choices, { project, word }, repoInfo, user) {
  const out = { ...choices };
  for (const [repo, own] of Object.entries(choices)) {
    const info = repoInfo[repo], name = own.name.trim();
    if (info?.private && name && (project ? name === project : fromPrivate(word, { [repo]: { ...info, name } }, user))) out[repo] = { ...own, name: '' };
  }
  return out;
}

// A signed-in year stays in this tab, because phones reload a tab after a visit to another app. The token is not part of it.
const YEAR = 'commit-rewind-year';
export function keepYear({ year, user, note, data: { commits, ...data }, choices, tools, words, signed, shown, end, talks, chats }) {
  const kept = { at: Date.now(), year, user, note, data: { commits: commits.map(({ repo, date, subject, by, with: helper }) => ({ repo, date, subject, by, with: helper })), ...data }, choices, tools, words, signed, shown, end, talks, chats };
  try { sessionStorage.setItem(YEAR, JSON.stringify(kept)); } catch { forgetYear(); }
}
export function keptYear() {
  try { const kept = JSON.parse(sessionStorage.getItem(YEAR)); if (!kept || Date.now() - kept.at < KEPT) return kept; forgetYear(); } catch { /* storage is blocked */ }
  return null;
}
export function forgetYear() { try { for (const k of [YEAR, 'commit-rewind-pages', 'commit-rewind-extras']) sessionStorage.removeItem(k); } catch { /* storage is blocked, so nothing was kept */ } }
