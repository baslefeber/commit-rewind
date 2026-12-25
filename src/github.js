// Reads one person's public commits from GitHub, straight from the browser, without a login.
const API = 'https://api.github.com';
const UNKNOWN = 'GitHub does not know that username, or the profile is private.';
const TIMEOUT = 15000;

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const fail = (message, extra) => Object.assign(new Error(message), extra);

/** How long GitHub wants us to wait, in seconds. The clock of a phone can be off, so odd answers count as a minute. */
function waitTime(headers) {
  const after = Number(headers.get('retry-after')), reset = Number(headers.get('x-ratelimit-reset')) - Date.now() / 1000;
  const seconds = Math.ceil(after || (headers.get('x-ratelimit-remaining') === '0' ? reset : 0));
  return seconds > 0 && seconds <= 3700 ? seconds : 60;
}
const waitText = (s) => (s > 90 ? `${Math.ceil(s / 60)} minutes` : s === 60 ? 'a minute' : `${s} second${s === 1 ? '' : 's'}`);

async function once(url, { token, timeout = TIMEOUT, ...options }) {
  const stop = new AbortController(), headers = { Accept: 'application/vnd.github+json', ...(token && { Authorization: `Bearer ${token}` }), ...options.headers };
  let timer = setTimeout(() => stop.abort(), timeout), res, data;
  try {
    res = await fetch(url, { ...options, headers, signal: stop.signal });
    // There is an answer. A slow phone gets more time to bring it in.
    clearTimeout(timer); timer = setTimeout(() => stop.abort(), timeout * 2);
    const text = await res.text();
    try { data = JSON.parse(text); } catch (e) { if (res.ok) throw e; }
  } catch {
    if (stop.signal.aborted) throw fail('GitHub is taking too long. Try again.', { slow: true });
    throw fail('GitHub could not be reached. Check your connection.', { again: true });
  } finally { clearTimeout(timer); }
  if (res.ok) return data;
  const { status } = res;
  if (status === 401) throw fail('Your sign-in expired. Sign in again.', { status });
  if (status === 429 || (status === 403 && (!token || res.headers.has('retry-after') || res.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(data?.message)))) {
    const seconds = waitTime(res.headers);
    throw fail(`GitHub asks you to wait ${waitText(seconds)}. Then try again.`, { status, limited: true, wait: seconds });
  }
  if (!token && (status === 422 || status === 404)) throw fail(UNKNOWN, { status });
  throw fail(`GitHub answered with an error (${status}). Try again in a bit.`, { status, again: status >= 500 });
}

/**
 * One question to GitHub, asked again when the connection drops or GitHub trips. Every error has a message to show, and
 * may have: status, limited with wait in seconds, slow when no answer came, again when it was worth another try.
 */
export async function ask(path, { tries = 2, ...options } = {}) {
  for (let turn = 1; ; turn++) {
    try { return await once(path.startsWith('/') ? API + path : path, options); } catch (e) { if (!e.again || turn >= tries) throw e; }
    await wait(turn === 1 ? 1000 : 3000);
  }
}

const pad = (n) => String(n).padStart(2, '0');
/** Puts a moment on the clock of the person watching. */
export function localIso(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
/** A coding agent in the cloud writes UTC, which says nothing about the hour it was for the person. */
const isUtc = (iso) => /(Z|[+-]00:?00)$/.test(iso), ownClock = (iso) => (isUtc(iso) ? localIso(iso) : iso);

// The pages that are in, for ten minutes and in this tab only. A second try then asks for the rest instead of running into the limit again.
const PAGES = 'commit-rewind-pages';
const keepPages = (q, saved) => { try { sessionStorage.setItem(PAGES, JSON.stringify({ q, at: Date.now(), saved })); } catch { /* storage is blocked or full */ } };
function keptPages(q) {
  try { const k = JSON.parse(sessionStorage.getItem(PAGES)); return k?.q === q && Date.now() - k.at < 6e5 ? k.saved : null; } catch { return null; }
}

export const validUser = (u) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u);

/**
 * GitHub search hands out at most 1,000 commits, so for busier people this is their latest 1,000.
 * own: the person watches their own year, so commits written in UTC can go on the clock of this device.
 * A friend gets them as they are. When that is more than one in five, utc is true: the hours say nothing.
 * @returns { commits, repoInfo }, and when that is not everything also total and about (see realTotal), sampled (see buildStats) and maybe a note to show
 */
export async function fetchCommits(user, year, onProgress = () => {}, own = true) {
  // GitHub counts days in UTC. A day more on both sides brings in new year's eve everywhere, the rest is dropped below.
  const q = `author:${user}+merge:false+author-date:${year - 1}-12-31..${year + 1}-01-01`;
  const page = (n) => ask(`/search/commits?q=${q}&sort=author-date&order=desc&per_page=100&page=${n}`);
  const theirs = (list) => list.filter((it) => it.author?.login?.toLowerCase() === user.toLowerCase());
  const slim = (list) => theirs(list).filter((it) => !(it.parents?.length > 1)).map((it) => ({ sha: it.sha, repo: it.repository.full_name, date: it.commit.author.date, subject: it.commit.message.split('\n')[0] }));

  let got = keptPages(q);
  if (!got) {
    let first = await page(1);
    // For a name it does not know, GitHub may drop the author filter and answer with commits of strangers.
    if (first.items.length && !theirs(first.items).length) throw new Error(UNKNOWN);
    if (first.incomplete_results) { await wait(2000); first = await page(1).catch(() => first); }
    if (first.incomplete_results && !first.items.length) throw new Error('GitHub did not finish searching. Try again in a minute.');
    got = { total_count: first.total_count, incomplete_results: !!first.incomplete_results, pages: 1, fetched: first.items.length, commits: slim(first.items) };
  }
  const pages = Math.min(10, Math.ceil(got.total_count / 100));
  let stopped = false;
  while (got.pages < pages && !stopped) {
    onProgress(got.fetched, got.total_count);
    const batch = await Promise.allSettled([1, 2, 3].map((i) => got.pages + i).filter((n) => n <= pages).map(page));
    for (const { value } of batch) {
      if (!value) { stopped = true; break; } // what comes after a missing page would leave a hole in the year
      got.pages++; got.fetched += value.items.length; got.commits.push(...slim(value.items)); got.incomplete_results ||= !!value.incomplete_results;
    }
    if (!got.incomplete_results) keepPages(q, got);
  }

  const clock = own ? ownClock : (iso) => iso, all = [...new Map(got.commits.map((c) => [c.sha, c])).values()].map((c) => ({ ...c, date: clock(c.date) }));
  const commits = all.filter((c) => c.date.startsWith(`${year}-`)), utc = !own && commits.filter((c) => isUtc(c.date)).length > commits.length / 5;

  const count = {}, repoInfo = {}, extra = { tries: 1, timeout: 8000 };
  commits.forEach((c) => (count[c.repo] = (count[c.repo] || 0) + 1));
  const remember = (r) => (repoInfo[r.full_name] = { language: r.language, created: r.fork || !r.created_at ? null : clock(r.created_at) });
  // Languages and start dates are extras. The year still works without them.
  try { (await ask(`/users/${user}/repos?per_page=100&sort=pushed`, extra)).forEach(remember); } catch {}
  const missing = Object.keys(count).filter((r) => !repoInfo[r]).sort((a, b) => count[b] - count[a]).slice(0, 8);
  await Promise.all(missing.map((r) => ask(`/repos/${r}`, extra).then(remember).catch(() => {})));
  // A repo someone else started is not this person's new repo.
  for (const [r, info] of Object.entries(repoInfo)) if (r.split('/')[0].toLowerCase() !== user.toLowerCase()) info.created = null;
  return {
    commits, repoInfo, ...(utc && { utc }), ...realTotal(got, all.length, got.fetched, all.length - commits.length, stopped),
    ...(got.incomplete_results ? { sampled: 'some', note: 'GitHub did not finish searching, so there may be more commits than these.' }
      : stopped && { sampled: 'latest', note: `GitHub stopped answering, so this counts the latest ${commits.length.toLocaleString('en-US')} commits.` }),
  };
}

/**
 * Over 1,000 commits only GitHub knows the total. It counts a commit again in every copy of a repo, and the last day of the year before too.
 * unique holds the outside commits, which are from another year. about is '~' for an estimate and '+' for at least.
 */
export function realTotal(first, unique, fetched, outside = 0, stopped = false) {
  const counted = unique - outside;
  if (stopped || first.incomplete_results) return { total: counted, about: '+' };
  if (first.total_count <= 1000) return {};
  const step = unique === fetched ? 10 : 100;
  return { total: Math.max(counted, Math.round((first.total_count * unique / fetched - outside) / step) * step), about: '~' };
}
