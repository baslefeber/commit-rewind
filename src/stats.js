// Turns a list of commits into everything the slides need.
// A commit is { repo, date, subject }, where date is ISO 8601 with the author's own offset,
// so hours are the hours on the author's clock, not UTC.

const DAY = 86400000;
const STOP = new Set(('the and for with from into that this when not are but can its has was all out per via use uses ' +
  'add adds added update updates updated remove removed make change changes new now one two more only also instead ' +
  'merge branch pull request commit commits main master feat chore docs test tests refactor style build bump version ' +
  'release deps dependencies com https http www github of to in on is it as at by be or an if no so up do').split(' '));

/** True for a word that is part of a hidden name, or the other way around, so "acme" cannot slip past "acmeshop". */
export const givesAway = (word, hideWords) => hideWords.some((h) => h.includes(word) || word.includes(h));

const localDay = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export function dayIndex(isoDay) {
  const [y, m, d] = isoDay.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / DAY);
}

export function isoDay(year, index) {
  return new Date(Date.UTC(year, 0, 1) + index * DAY).toISOString().slice(0, 10);
}

/** Longest run of days for which test(count) is true, as { from, to, days } or null. */
function longestRun(days, test) {
  let best = null, start = -1;
  for (let i = 0; i <= days.length; i++) {
    if (i < days.length && test(days[i])) { if (start < 0) start = i; continue; }
    if (start >= 0 && (!best || i - start > best.days)) best = { from: start, to: i - 1, days: i - start };
    start = -1;
  }
  return best;
}

/** line talks to the person, about is the same thing for a friend who is watching. */
export function builderType(s) {
  const share = (n) => n / s.total;
  const hours = (list) => list.reduce((sum, h) => sum + s.hours[h], 0);
  const pct = (n) => `${Math.round(share(n) * 100)}%`;
  const night = hours([22, 23, 0, 1, 2, 3]), early = hours([5, 6, 7]);
  if (s.firsts.length >= 5) return { name: 'The Starter', fact: `${s.firsts.length} new repos in one year`, line: 'Some people finish a coffee before they start something new. You do not.', about: 'Some people finish a coffee before they start something new. Not this one.' };
  if (share(night) >= 0.25) return { name: 'The Night Owl', fact: `${pct(night)} of commits after 10 pm`, line: 'Your best ideas show up when everybody else has gone to bed.', about: 'Their best ideas show up when everybody else has gone to bed.' };
  if (share(early) >= 0.2) return { name: 'The Early Bird', fact: `${pct(early)} of commits before 8 am`, line: 'By the time the first meeting starts, you have already shipped something.', about: 'By the time the first meeting starts, they have already shipped something.' };
  if (share(s.weekend) >= 0.38) return { name: 'The Weekender', fact: `${pct(s.weekend)} of commits on weekends`, line: 'Monday to Friday is for work. Saturday is for your own thing.', about: 'Monday to Friday is for work. Saturday is for their own thing.' };
  if (s.streak && s.streak.days >= 21) return { name: 'The Regular', fact: `${s.streak.days} days in a row`, line: 'You just kept showing up, one day after the other.', about: 'They just kept showing up, one day after the other.' };
  if (s.projects.length >= 2 && share(s.projects[0].commits) >= 0.7) return { name: 'The Loyalist', fact: `${pct(s.projects[0].commits)} of commits in one repo`, line: 'You found the one project you care about and you stuck with it.', about: 'They found the one project they care about and stuck with it.' };
  if (s.repos >= 10) return { name: 'The Explorer', fact: `${s.repos} repos in one year`, line: 'You like a lot of things at once, and your repo list shows it.', about: 'They like a lot of things at once, and their repo list shows it.' };
  return { name: 'The Builder', fact: `${s.total.toLocaleString('en-US')} commits`, line: 'You sit down, you make the thing, you move on to the next one.', about: 'They sit down, make the thing and move on to the next one.' };
}

/**
 * @param commits  [{ repo, date, subject }]
 * @param options  year, name,
 *                 total: the real total, when commits is only part of it,
 *                 about: '~' when that total is an estimate, '+' when it is at least that,
 *                 repoInfo: { [repo]: { name, language, topic, created } }, created being an ISO date,
 *                 hideWords: parts of names that may not show up as the most repeated word
 */
export function buildStats(commits, { year, name, total, about = '', repoInfo = {}, today = localDay(new Date()), sideQuests = [], hideWords = [] }) {
  const inYear = commits.filter((c) => c.date.startsWith(`${year}-`));
  if (!inYear.length) return null;
  const last = inYear.reduce((m, c) => (c.date.slice(0, 10) > m ? c.date.slice(0, 10) : m), '');
  const end = today.startsWith(`${year}-`) ? (today > last ? today : last) : `${year}-12-31`;
  const days = Array(dayIndex(end) + 1).fill(0), hours = Array(24).fill(0);
  const byName = new Map(), words = new Map();
  let weekend = 0;

  for (const c of inYear) {
    const day = c.date.slice(0, 10), i = dayIndex(day);
    days[i]++;
    hours[Number(c.date.slice(11, 13))]++;
    if ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) weekend++;
    const info = repoInfo[c.repo] || {}, label = info.name || c.repo.split('/').pop();
    if (!byName.has(label)) byName.set(label, { name: label, commits: 0, months: Array(12).fill(0), language: info.topic || info.language || null });
    const p = byName.get(label);
    p.commits++;
    p.months[Number(day.slice(5, 7)) - 1]++;
    p.language = p.language || info.topic || info.language || null;
    for (const w of new Set((c.subject || '').toLowerCase().match(/[a-z]{3,}/g) || [])) if (!STOP.has(w)) words.set(w, (words.get(w) || 0) + 1);
  }

  const projects = [...byName.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
  for (const p of projects) { let sum = 0; p.cumulative = p.months.map((n) => (sum += n)); delete p.months; }

  const languageCount = new Map();
  for (const c of inYear) {
    const g = repoInfo[c.repo]?.topic || repoInfo[c.repo]?.language;
    if (g) languageCount.set(g, (languageCount.get(g) || 0) + 1);
  }
  const languages = [...languageCount].map(([n, count]) => ({ name: n, commits: count })).sort((a, b) => b.commits - a.commits);

  const top = days.map((n, i) => ({ day: isoDay(year, i), commits: n })).sort((a, b) => b.commits - a.commits || a.day.localeCompare(b.day)).slice(0, 2);
  const topWord = [...words].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).find(([word]) => !givesAway(word, hideWords));

  // Only silences with a commit on both sides count. The weeks before you started are not a break.
  const first = days.findIndex((n) => n > 0), lastActive = days.findLastIndex((n) => n > 0);
  const quiet = longestRun(days.slice(first, lastActive + 1), (n) => n === 0);
  const run = longestRun(days, (n) => n > 0);
  const dated = (r, offset = 0) => r && { from: isoDay(year, r.from + offset), to: isoDay(year, r.to + offset), days: r.days };

  const used = new Set(inYear.map((c) => c.repo));
  const s = {
    year, name, end, sideQuests, weekend, days, hours, projects, languages, byTopic: Object.values(repoInfo).some((r) => r.topic),
    total: total || inYear.length, about,
    counted: inYear.length,
    activeDays: days.filter(Boolean).length,
    repos: used.size,
    peakHour: hours.indexOf(Math.max(...hours)),
    topDays: top,
    word: topWord && { word: topWord[0], count: topWord[1] },
    quiet: dated(quiet, first),
    streak: dated(run),
    firsts: [...new Set([...used].filter((r) => repoInfo[r]?.created?.startsWith(`${year}-`))
      .sort((a, b) => repoInfo[a].created.localeCompare(repoInfo[b].created)).map((r) => repoInfo[r].name || r.split('/').pop()))],
  };
  s.type = builderType({ ...s, total: s.counted });
  return s;
}
