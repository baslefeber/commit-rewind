// Reads one person's public commits from GitHub, straight from the browser, without a login.
const API = 'https://api.github.com';
const UNKNOWN = 'GitHub does not know that username, or the profile is private.';

async function get(path) {
  const res = await fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } });
  if (res.ok) return res.json();
  if (res.status === 403 || res.status === 429) throw new Error('GitHub only allows a few lookups per minute. Wait a minute and try again.');
  if (res.status === 422 || res.status === 404) throw new Error(UNKNOWN);
  throw new Error(`GitHub answered with an error (${res.status}). Try again in a bit.`);
}

export const validUser = (u) => /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(u);

/** GitHub search hands out at most 1,000 commits, so for busier people this is their latest 1,000. */
export async function fetchCommits(user, year, onProgress = () => {}) {
  const q = `author:${user}+author-date:${year}-01-01..${year}-12-31`;
  const page = (n) => get(`/search/commits?q=${q}&sort=author-date&order=desc&per_page=100&page=${n}`);
  const theirs = (list) => list.filter((it) => it.author?.login?.toLowerCase() === user.toLowerCase());
  const first = await page(1);
  // For a name it does not know, GitHub may drop the author filter and answer with commits of strangers.
  if (first.items.length && !theirs(first.items).length) throw new Error(UNKNOWN);
  const pages = Math.min(10, Math.ceil(first.total_count / 100));
  const items = [...first.items];
  for (let n = 2; n <= pages; n += 3) {
    onProgress(items.length, first.total_count);
    const batch = await Promise.all([n, n + 1, n + 2].filter((x) => x <= pages).map(page));
    batch.forEach((b) => items.push(...b.items));
  }
  const seen = new Set(), commits = [];
  for (const it of theirs(items)) {
    if (seen.has(it.sha)) continue;
    seen.add(it.sha);
    commits.push({ sha: it.sha, repo: it.repository.full_name, date: it.commit.author.date, subject: it.commit.message.split('\n')[0] });
  }

  const count = {}, repoInfo = {};
  commits.forEach((c) => (count[c.repo] = (count[c.repo] || 0) + 1));
  const remember = (r) => (repoInfo[r.full_name] = { language: r.language, created: r.fork ? null : r.created_at });
  // Languages and start dates are extras. The year still works without them.
  try { (await get(`/users/${user}/repos?per_page=100&sort=pushed`)).forEach(remember); } catch {}
  const missing = Object.keys(count).filter((r) => !repoInfo[r]).sort((a, b) => count[b] - count[a]).slice(0, 8);
  await Promise.all(missing.map((r) => get(`/repos/${r}`).then(remember).catch(() => {})));
  // A repo someone else started is not this person's new repo.
  for (const [r, info] of Object.entries(repoInfo)) if (r.split('/')[0].toLowerCase() !== user.toLowerCase()) info.created = null;
  return { commits, repoInfo, ...realTotal(first, commits.length, items.length) };
}

/** Over 1,000 commits only GitHub knows the total, and it counts a commit again in every copy of a repo. about is '~' for an estimate and '+' for at least. */
export function realTotal(first, unique, fetched) {
  if (first.total_count <= 1000) return {};
  if (first.incomplete_results) return { total: unique, about: '+' };
  if (unique === fetched) return { total: first.total_count };
  return { total: Math.max(unique, Math.round(first.total_count * unique / fetched / 100) * 100), about: '~' };
}
