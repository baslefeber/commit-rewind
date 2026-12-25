// A made-up year for the demo. The person, the repos and the numbers do not exist.
import { buildStats } from './stats.js';

export function demo(year) {
  const repos = [['tiny-weather', 'TypeScript', 1, 12, 5], ['bread-timer', 'Swift', 4, 10, 4], ['dotfiles', 'Shell', 1, 12, 1], ['pixel-garden', 'Rust', 8, 12, 5], ['train-delays', 'Python', 2, 6, 2], ['guitar-tabs', 'TypeScript', 10, 12, 2]];
  const subjects = ['Fix the layout on small screens', 'Add a settings page', 'Fix rounding', 'Cache the forecast', 'Fix a crash on start', 'Tidy up the readme', 'Write the first screen', 'Fix the tests'];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, commits = [], repoInfo = {}, pad = (n) => String(n).padStart(2, '0');
  for (const [name, language, from] of repos) repoInfo[name] = { language, created: from > 1 ? `${year}-${pad(from)}-01` : '2020-01-01' };
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) {
    if ((m === 7 && d > 8 && d < 25) || rnd() < 0.4) continue;
    for (const [repo, , from, to, weight] of repos) if (m >= from && m <= to) for (let k = Math.floor(rnd() * weight * (d === 14 && m === 9 ? 6 : 1)); k > 0; k--) {
      commits.push({ repo, date: `${year}-${pad(m)}-${pad(d)}T${pad(Math.min(23, Math.floor(9 + (rnd() + rnd()) * 7.5)))}:00:00+01:00`, subject: subjects[Math.floor(rnd() * subjects.length)] });
    }
  }
  // In the newest projects two AI tools did a good part of the work.
  const tools = { 'pixel-garden': ['Claude', 4, 5], 'guitar-tabs': ['Lovable', 2, 3], 'tiny-weather': ['Claude', 2, 6] }, n = {};
  for (const c of commits) { const t = tools[c.repo]; if (!t || c.date.includes('-08-')) continue; const i = n[c.repo] = (n[c.repo] || 0) + 1; if (i % t[2] < t[1]) c.by = t[0]; else if (i % t[2] === t[1]) c.with = t[0]; }
  return buildStats(commits, { year, name: 'Robin', repoInfo, today: `${year}-12-28` });
}
