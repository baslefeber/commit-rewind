// Turns a list of commits into everything the slides need.
// A commit is { repo, date, subject }, where date is ISO 8601 with the author's own offset,
// so hours are the hours on the author's clock, not UTC.

import { percent } from './share.js';

const DAY = 86400000;
const STOP = new Set(('the and for with from into that this when not are but can its has was all out per via use uses ' +
  'add adds added update updates updated remove removed make change changes new now one two more only also instead ' +
  'merge branch pull request commit commits main master feat chore docs test tests refactor style build bump version ' +
  'release deps dependencies com https http www github of to in on is it as at by be or an if no so up do').split(' '));

/** True for a word that is part of a hidden name, or the other way around, so "acme" cannot slip past "acmeshop". */
export const givesAway = (word, hideWords) => hideWords.some((h) => h.includes(word) || word.includes(h));

/** True for a word that may come from the name of a private repo, or of the organisation it belongs to. info is { [owner/repo]: { name, private } }. */
function fromPrivate(word, info, user) {
  return Object.entries(info).some(([repo, r]) => {
    if (!r.private || /^Private project \d+$/.test(r.name)) return false; // the words of a hidden name are already left out
    const owner = repo.includes('/') ? repo.split('/')[0] : '', names = [r.name || repo.split('/').pop(), owner.toLowerCase() === user.toLowerCase() ? '' : owner].map((s) => s.toLowerCase());
    return names.some((s) => s.replace(/[^a-z]/g, '').includes(word) || (s.match(/[a-z]{4,}/g) || []).some((part) => word.includes(part)));
  });
}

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

/** line talks to the person, me is what that person says on their own card, about is the same thing for a friend who is watching.
 * Every trait gets a score against its own bar. The strongest one is the type, the next one is also. */
export function builderType(s) {
  const share = (n) => n / s.total, pct = (n) => `${percent(n, s.total)}%`;
  const hours = (list) => list.reduce((sum, h) => sum + s.hours[h], 0);
  const night = hours([22, 23, 0, 1, 2, 3]), early = hours([5, 6, 7]), best = s.topDays?.[0]?.commits || 0;
  const one = s.projects.length >= 2 ? s.projects[0].commits : 0;
  const habit = (n) => (s.total < 10 ? 0 : share(n)); // a few commits are not a habit
  const kinds = [
    [Math.min(2.5, s.firsts.length / 5), { name: 'The Starter', fact: `${s.firsts.length} new projects in one year`, line: 'Some people finish a coffee before they start something new. You do not.', me: 'Some people finish a coffee before they start something new. I do not.', about: 'Some people finish a coffee before they start something new. Not this one.' }],
    [habit(night) / 0.25, { name: 'The Night Owl', fact: `${pct(night)} of commits after 10 pm`, line: 'Your best ideas show up when everybody else has gone to bed.', me: 'My best ideas show up when everybody else has gone to bed.', about: 'Their best ideas show up when everybody else has gone to bed.' }],
    [habit(early) / 0.2, { name: 'The Early Bird', fact: `${pct(early)} of commits before 8 am`, line: 'By the time the first meeting starts, you have already shipped something.', me: 'By the time the first meeting starts, I have already shipped something.', about: 'By the time the first meeting starts, they have already shipped something.' }],
    [habit(s.weekend) / 0.38, { name: 'The Weekender', fact: `${pct(s.weekend)} of commits on weekends`, line: 'Monday to Friday is for work. Saturday is for your own thing.', me: 'Monday to Friday is for work. Saturday is for my own thing.', about: 'Monday to Friday is for work. Saturday is for their own thing.' }],
    [(s.streak?.days || 0) / 21, { name: 'The Regular', fact: `${s.streak?.days} days in a row`, line: 'You just kept showing up, one day after the other.', me: 'I just kept showing up, one day after the other.', about: 'They just kept showing up, one day after the other.' }],
    [habit(one) / 0.7, { name: 'The Loyalist', fact: `${pct(one)} of commits in one repo`, line: 'You found the one project you care about and you stuck with it.', me: 'I found the one project I care about and I stuck with it.', about: 'They found the one project they care about and stuck with it.' }],
    [Math.min(2, s.repos / 10), { name: 'The Explorer', fact: `${s.repos} repos in one year`, line: 'You like a lot of things at once, and your repo list shows it.', me: 'I like a lot of things at once, and my repo list shows it.', about: 'They like a lot of things at once, and their repo list shows it.' }],
  ].filter(([score]) => score >= 1).sort((a, b) => b[0] - a[0]);
  const type = kinds[0]?.[1] || { name: 'The Builder', fact: s.activeDays >= 100 ? `${s.activeDays} days with a commit` : best > 4 ? `${best} commits in one day` : `${s.total.toLocaleString('en-US')} commit${s.total === 1 ? '' : 's'}`, line: 'You sit down, you make the thing, you move on to the next one.', me: 'I sit down, I make the thing, I move on to the next one.', about: 'They sit down, make the thing and move on to the next one.' };
  return { ...type, also: kinds[1]?.[1].name.slice(4) || '' };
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
    word: topWord && { word: topWord[0], count: topWord[1], fromPrivate: fromPrivate(topWord[0], Object.fromEntries([...used].map((r) => [r, repoInfo[r] || {}])), name) }, // fromPrivate: show a warning before it is shared
    quiet: dated(quiet, first),
    streak: dated(run),
    firsts: [...new Set([...used].filter((r) => repoInfo[r]?.created?.startsWith(`${year}-`))
      .sort((a, b) => repoInfo[a].created.localeCompare(repoInfo[b].created)).map((r) => repoInfo[r].name || r.split('/').pop()))],
  };
  s.type = builderType({ ...s, total: s.counted });
  return s;
}
