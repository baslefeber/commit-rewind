// Reads one person's public commits from GitHub, straight from the browser, without a login.
import { sortOut } from './tools.js';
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
const recent = () => { try { return Object.fromEntries(Object.entries(JSON.parse(sessionStorage.getItem(PAGES)) || {}).filter(([, k]) => Date.now() - k.at < 6e5)); } catch { return {}; } };
const keptPages = (q) => recent()[q]?.saved;
const keepPages = (q, saved) => { try { sessionStorage.setItem(PAGES, JSON.stringify({ ...recent(), [q]: { at: Date.now(), saved } })); } catch { /* storage is blocked or full */ } };

/**
 * The pages of one search, newest commits first. keep turns the items of a page into the commits that count, room is how many times GitHub may be asked,
 * and enough says when the rest is not needed. stopped is true when there is more, but GitHub does not hand it out now.
 */
async function searchAll(q, keep, room, onProgress, enough = () => false) {
  let asked = 0, got = keptPages(q), stopped = false;
  const page = (n) => { asked++; return ask(`/search/commits?q=${q}&sort=author-date&order=desc&per_page=100&page=${n}`); };
  const save = () => got.incomplete_results || keepPages(q, got);
  if (!got) {
    if (room < 1) throw fail('GitHub asks you to wait a minute.', { limited: true });
    let first = await page(1);
    const commits = keep(first.items, true);
    got = { total_count: first.total_count, incomplete_results: !!first.incomplete_results, pages: 1, fetched: first.items.length, commits };
    if (first.incomplete_results) {
      await wait(2000); first = await page(1).catch(() => null);
      if (first) got = { ...got, total_count: first.total_count, incomplete_results: !!first.incomplete_results, fetched: first.items.length, commits: keep(first.items, true) };
    }
    save();
  }
  const pages = Math.min(10, Math.ceil(got.total_count / 100));
  while (got.pages < pages && !stopped && !enough(got)) {
    onProgress(got);
    const next = [1, 2, 3].map((i) => got.pages + i).filter((n) => n <= pages).slice(0, Math.max(0, room - asked));
    if (!next.length) { stopped = true; break; }
    for (const { value } of await Promise.allSettled(next.map(page))) {
      if (!value) { stopped = true; break; } // what comes after a missing page would leave a hole in the year
      got.pages++; got.fetched += value.items.length; got.commits.push(...keep(value.items)); got.incomplete_results ||= !!value.incomplete_results;
    }
    save();
  }
  return { ...got, stopped, asked };
}

export const validUser = (u) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u);

/**
 * GitHub search hands out at most 1,000 commits, so for busier people this is their latest 1,000.
 * What AI tools committed in the person's own repos takes one more search. When that one fails, the rest still stands.
 * own: the person watches their own year, so commits written in UTC can go on the clock of this device.
 * A friend gets them as they are. When that is more than one in five, utc is true: the hours say nothing.
 * @returns { commits, repoInfo }, and when that is not everything also total and about (see realTotal), sampled and since (see buildStats) and maybe a note to show.
 * onlyTools is there when nothing but commits by tools can be missing. mineToo then holds the person's own repos of this year, or null when GitHub did not say.
 */
export async function fetchCommits(user, year, onProgress = () => {}, own = true) {
  // GitHub counts days in UTC. A day more on both sides brings in new year's eve everywhere, the rest is dropped below.
  const when = `merge:false+author-date:${year - 1}-12-31..${year + 1}-01-01`, same = (name) => name?.toLowerCase() === user.toLowerCase();
  const known = new Map(), slim = (list) => list.filter(({ it }) => !(it.parents?.length > 1)).map(({ it, by, with: helper }) => ({ sha: it.sha, repo: it.repository.full_name, date: it.commit.author.date, subject: it.commit.message.split('\n')[0], ...(by && { by }), ...(helper && { with: helper }) }));
  const theirs = (list, first) => {
    const mine = sortOut(list, user, false, known).filter((x) => !x.by);
    // For a name it does not know, GitHub may drop the author filter and answer with commits of strangers.
    if (first && list.length && !mine.length) throw fail(UNKNOWN, { status: 404 });
    return slim(mine);
  };
  const got = await searchAll(`author:${user}+${when}`, theirs, 12, (g) => onProgress(g.fetched, g.total_count));
  if (got.incomplete_results && !got.fetched) throw new Error('GitHub did not finish searching. Try again in a minute.');

  // GitHub only looks at the first author: in a search, so asking for every tool by name would take a search per tool. This asks for everything
  // in the person's own repos, and the tools are picked out here. A copy of somebody else's repo is full of commits that were not made for this person.
  const ours = (list) => slim(sortOut(list.filter((it) => same(it.repository.full_name.split('/')[0])), user, (it) => !it.repository.fork, known));
  // The person's own commits in a copy are in both searches, so they count on both sides here.
  const atHome = got.commits.filter((c) => same(c.repo.split('/')[0])).length;
  // When all that is left was found by the first search already, there is no use in going on.
  const enough = (g) => !got.stopped && got.total_count <= 1000 && g.total_count - atHome <= g.fetched - g.commits.filter((c) => !c.by).length;
  // Without a login GitHub allows ten searches a minute.
  const more = await searchAll(`user:${user}+${when}`, ours, 10 - got.asked, () => onProgress(got.fetched, got.total_count), enough)
    .catch((e) => ({ failed: e.status !== 422 && e, commits: [], total_count: 0 }));

  const clock = own ? ownClock : (iso) => iso, once = (list) => [...new Map(list.map((c) => [c.sha, c])).values()].map((c) => ({ ...c, date: clock(c.date) }));
  const inYear = (c) => c.date.startsWith(`${year}-`), all = once(got.commits), hand = all.filter(inYear), typed = once(more.commits.filter((c) => c.by)).filter(inYear);
  const commits = [...hand, ...typed], utc = !own && hand.filter((c) => isUtc(c.date)).length > hand.length / 5;
  const missed = !!more.failed || (!enough(more) && !!(more.stopped || more.incomplete_results || more.total_count > 1000));
  // Nothing found is not the same as nothing there, when GitHub did not answer everything.
  if (!commits.length && (more.failed || (missed && more.total_count <= 1000) || more.stopped)) throw more.failed || new Error('GitHub did not finish searching. Try again in a minute.');
  // A cut search for the tools says nothing about how many they made before that, so the total is a minimum then.
  const first = realTotal(got, all.length, got.fetched, all.length - hand.length, got.stopped), cut = typed.length > 0 && missed, about = cut ? '+' : first.about || '';
  const lost = got.incomplete_results || (cut && more.incomplete_results);
  // A cut search gives the latest commits, so the two only cover the same days from here on. The share of the tools is worked out over those.
  const oldest = (list) => list.reduce((m, c) => (c.date < m ? c.date : m), `${year}-12-31`).slice(0, 10), since = [first.about && all.length && oldest(all), cut && oldest(more.commits)].filter(Boolean).sort().at(-1);
  // Without a tool in sight the total stays as it is, but somebody who does use them has to know. Asking again does not help past 1,000.
  const unsure = !missed ? '' : more.failed || more.stopped ? 'If AI tools committed in your repos, those are not counted yet. Reload this page in a minute to add them.'
    : more.incomplete_results ? 'GitHub did not finish searching for commits by AI tools, so some may be missing. Reload this page in a minute to try again.'
      : first.about ? '' : 'GitHub only shows the latest 1,000 commits in your repos. If AI tools made older ones, those are not counted.';
  // The person's own repos that got commits this year. After a sign-in this says if the picked ones are all of them.
  let mineToo = null;

  const count = {}, repoInfo = {}, extra = { tries: 1, timeout: 8000 };
  commits.forEach((c) => (count[c.repo] = (count[c.repo] || 0) + 1));
  const remember = (r) => (repoInfo[r.full_name] = { language: r.language, created: r.fork || !r.created_at ? null : clock(r.created_at) });
  // Languages and start dates are extras. The year still works without them.
  // GitHub answers these 60 times an hour, so they are kept for ten minutes too. Else a few reloads would change the languages and the type.
  const extrasKey = `repos:${user}:${year}:${own}`, before = keptPages(extrasKey);
  if (before) { Object.assign(repoInfo, before.repoInfo); mineToo = before.mineToo; } else try { const list = await ask(`/users/${user}/repos?per_page=100&sort=pushed`, extra); list.forEach(remember); mineToo = list.filter((r) => !r.fork && r.pushed_at >= `${year}-01-01`).map((r) => r.full_name); } catch {}
  const missing = before ? [] : Object.keys(count).filter((r) => !repoInfo[r]).sort((a, b) => count[b] - count[a]).slice(0, 8);
  await Promise.all(missing.map((r) => ask(`/repos/${r}`, extra).then(remember).catch(() => {})));
  const anyInfo = Object.keys(count).some((r) => repoInfo[r]);
  if (!before && mineToo && anyInfo) keepPages(extrasKey, { repoInfo, mineToo });
  const bare = commits.length > 0 && !mineToo && !anyInfo && 'GitHub did not give the languages and start dates of your public projects, so slides about those can be missing and your type can be off. Reload this page in an hour.';
  // A repo someone else started is not this person's new repo.
  for (const [r, info] of Object.entries(repoInfo)) if (r.split('/')[0].toLowerCase() !== user.toLowerCase()) info.created = null;
  return {
    commits, repoInfo, ...(utc && { utc }), ...(typed.length > 0 && since && { since }), ...(missed && !first.about && !got.incomplete_results && { onlyTools: true, mineToo }), ...(about && { total: (first.total ?? hand.length) + typed.length, about }),
    ...(lost ? { sampled: 'some', note: 'GitHub did not finish searching, so there may be more commits than these.' }
      : typed.length && about ? { sampled: 'tools', ...((got.stopped || more.stopped) && { note: 'GitHub stopped answering halfway. Reload this page in a minute to count the rest too.' }) }
        : got.stopped ? { sampled: 'latest', note: `GitHub stopped answering, so this counts the latest ${commits.length.toLocaleString('en-US')} commits.` }
          : (unsure || bare) && { note: [unsure, bare].filter(Boolean).join(' ') }),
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
