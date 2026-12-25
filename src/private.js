// Optional sign-in, for people who want their private repos in the story.
// The GitHub App may only read, and only the repos the person picks. The token lives in this tab and is dropped after use.
const API = 'https://api.github.com';
const KEY = 'commit-rewind-signin';

const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)));
const store = { get: () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } }, set: (v) => sessionStorage.setItem(KEY, JSON.stringify(v)), clear: () => { try { sessionStorage.removeItem(KEY); } catch { /* storage is blocked, so nothing was kept */ } } };

/** config: { clientId, slug, exchange }, exchange being the address of server/index.ts */
export async function signIn(config, year) {
  const state = random(), verifier = random();
  const challenge = b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  store.set({ state, verifier, year });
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
    const res = await fetch(config.exchange, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: params.get('code'), verifier: saved.verifier }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.token) { store.clear(); throw new Error('GitHub did not accept the sign-in. Try again.'); }
    store.set({ token: data.token, year: saved.year });
    return { token: data.token, year: saved.year };
  }
  return null;
}

/** Remembers that somebody is off to GitHub to pick repos, so any way back to this page carries on from there. */
export const startPicking = () => store.set({ ...store.get(), picking: true });
export const isPicking = () => { const s = store.get(); return !!(s.token && s.picking); };

/** Whether GitHub has repos for us by now. A hiccup counts as not yet, an expired sign-in does not. */
export async function hasRepos(token) {
  const res = await fetch(`${API}/user/installations?per_page=1`, { cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` } }).catch(() => null);
  if (res?.status === 401) throw new Error('Your sign-in expired. Sign in again.');
  return !!res?.ok && (await res.json()).installations?.length > 0;
}

export const signOut = () => store.clear();

const pad = (n) => String(n).padStart(2, '0');
/** This endpoint answers in UTC, so the hours are put on the clock of the person watching. */
export function localIso(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** @returns null when the person has not picked any repos yet, so the page can send them to installUrl */
export async function fetchPrivate(token, year, onProgress = () => {}) {
  const get = async (path) => {
    const res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` } });
    if (res.status === 409) return []; // an empty repo
    if (res.status === 401) throw new Error('Your sign-in expired. Sign in again.');
    if (!res.ok) throw Object.assign(new Error(`GitHub answered with an error (${res.status}). Try again in a bit.`), { status: res.status });
    return res.json();
  };
  const all = async (path, pick = (x) => x) => {
    const out = [];
    for (let n = 1; ; n++) { const page = pick(await get(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${n}`)); out.push(...page); if (page.length < 100) return out; }
  };
  const [me, installs] = await Promise.all([get('/user'), all('/user/installations', (x) => x.installations || [])]);
  if (!installs.length) return null;
  const found = (await Promise.all(installs.map((i) => all(`/user/installations/${i.id}/repositories`, (x) => x.repositories || [])))).flat();
  const repos = [...new Map(found.map((r) => [r.full_name, r])).values()].filter((r) => r.pushed_at >= `${year}-01-01`);
  const since = new Date(year, 0, 1).toISOString(), until = new Date(year + 1, 0, 1).toISOString();
  const commits = [], repoInfo = {}, skipped = [], seen = new Set();
  const queue = [...repos];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let r; (r = queue.shift());) {
      try {
        const list = await all(`/repos/${r.full_name}/commits?author=${encodeURIComponent(me.login)}&since=${since}&until=${until}`);
        const mine = list.filter((c) => c.parents.length < 2 && !seen.has(c.sha));
        mine.forEach((c) => { seen.add(c.sha); commits.push({ sha: c.sha, repo: r.full_name, date: localIso(c.commit.author.date), subject: c.commit.message.split('\n')[0] }); });
        if (mine.length) repoInfo[r.full_name] = { language: r.language, private: r.private, created: !r.fork && r.owner.login === me.login ? localIso(r.created_at) : null };
      } catch (e) { if (e.status === undefined) throw e; skipped.push(r.full_name); }
      onProgress(commits.length);
    }
  }));
  return { user: me.login, commits, repoInfo, skipped };
}

/** Adds the public commits that the picked repos do not cover. pub comes from fetchCommits, or is null when that failed. */
export function addPublic(mine, pub, year) {
  const seen = new Set(mine.commits.map((c) => c.sha));
  const extra = (pub?.commits || []).filter((c) => !mine.repoInfo[c.repo] && !seen.has(c.sha));
  return { commits: [...mine.commits, ...extra].filter((c) => c.date.startsWith(`${year}-`)), repoInfo: { ...pub?.repoInfo, ...mine.repoInfo } };
}

/** The words in a name. Short parts are joined first, so "ac-me" gives "acme". */
const nameWords = (s) => s.normalize('NFC').toLowerCase().split(/[\\/\s]+/).flatMap((part) => [
  ...(part.match(/\p{L}{3,}/gu) || []), ...part.replace(/\p{L}{3,}/gu, ' ').split(' ').map((x) => x.replace(/\P{L}/gu, '')).filter((x) => x.length > 2)]);

/**
 * choices: { [repo]: { use: boolean, name: string } }. A blank name on a private repo becomes "Private project 1", and so on.
 * repoInfo may hold a name and a path, for repos that are known by a folder instead of owner/repo.
 * hideWords are the parts of real names that are not on screen, so the "most repeated word" slide cannot give them away.
 */
export function applyChoices({ commits, repoInfo }, choices) {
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
  return { commits: commits.filter((c) => info[c.repo]), repoInfo: info, hideWords: [...hideWords] };
}
