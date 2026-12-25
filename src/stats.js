// Turns a list of commits into everything the slides need.
// A commit is { repo, date, subject }, where date is ISO 8601 with the author's own offset,
// so hours are the hours on the author's clock, not UTC.
// by is there when an AI tool committed it, with when the person did and named a tool as co-author. Both hold the name of the tool.

import { percent } from './share.js';

const DAY = 86400000;
const STOP = new Set(('the and for with from into that this when not are but can its has was all out per via use uses ' +
  'now one two more only also instead don doesn didn isn you your ' +
  'merge branch pull request commit commits main master feat chore docs refactor style build bump version ' +
  'release deps dependencies com https http www github ' +
  'para por con los las del una que les des pour dans avec sur une und der die das den mit für von ein eine een het van voor met naar для при что как это').split(' '));

/** The words of three letters or more in a text, in any language. */
export const wordsIn = (text) => text.normalize('NFC').toLowerCase().match(/\p{L}[\p{L}\p{M}]{2,}/gu) || [];

/** The same without the words that everybody uses. */
export const tellingWords = (text) => wordsIn(text).filter((w) => !STOP.has(w));

/** Coding words that give nobody away, also when they come from a private commit. */
const PLAIN = new Set('fix fixed fixes bug bugs add added adds update updated updates remove removed test tests wip final change changes initial setup page pages button error code file files make new work clean cleanup improve better'.split(' '));

/** True for a word that is part of a hidden name, or the other way around, so "acme" cannot slip past "acmeshop". */
export const givesAway = (word, hideWords) => hideWords.some((h) => h.includes(word) || word.includes(h));

/** True for a word that may come from the name of a private repo, or of the organisation it belongs to. info is { [owner/repo]: { name, private } }. */
export function fromPrivate(word, info, user) {
  return Object.entries(info).some(([repo, r]) => {
    if (!r.private || /^Private project \d+$/.test(r.name)) return false; // the words of a hidden name are already left out
    const owner = repo.includes('/') ? repo.split('/')[0] : '', names = [r.name || repo.split('/').pop(), owner.toLowerCase() === user.toLowerCase() ? '' : owner].map((s) => s.normalize('NFC').toLowerCase());
    return names.some((s) => s.replace(/[^\p{L}\p{M}]/gu, '').includes(word) || wordsIn(s).some((part) => part.length > 3 && word.includes(part)));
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

/** How the top project got there. since is the first month from which it stayed ahead, 0 for the whole year, and behind says that another one led before that. */
export function raceOf([top, ...rest], months) {
  let since = 0, behind = false;
  for (let m = 0; m <= months; m++) {
    const other = Math.max(0, ...rest.map((p) => p.cumulative[m]));
    if (other && other >= top.cumulative[m]) { since = m + 1; behind ||= other > top.cumulative[m]; }
  }
  return { since, behind };
}

/** line talks to the person, me is what that person says on their own card, about is the same thing for a friend who is watching.
 * Every trait gets a score against its own bar. The strongest one is the type, the next one is also.
 * told is the type a link gave, for a year without hours. It only counts when it is a type that is about hours. */
export function builderType(s) {
  const share = (n) => n / s.total, pct = (n) => `${percent(n, s.total)}%`;
  // A tool may work while the person sleeps or has a day off, so the hours and weekends only look at what somebody committed by hand. When that is a small part of the year, they are no habit.
  const hand = s.hand ?? s.total, awake = (n) => (hand < Math.max(10, s.total / 5) ? 0 : n / hand), typed = (n) => `${percent(n, hand)}% of ${hand < s.total ? 'own ' : ''}commits`;
  const hours = (list) => list.reduce((sum, h) => sum + s.hours[h], 0);
  const night = hours([22, 23, 0, 1, 2, 3]), early = hours([5, 6, 7]), best = s.topDays?.[0]?.commits || 0;
  const one = s.projects.length >= 2 || s.total >= 20 ? s.projects[0].commits : 0;
  const habit = (n) => (s.total < 10 ? 0 : share(n)), streak = s.streak?.days || 0; // a few commits are not a habit
  const kinds = [
    [Math.min(2.5, s.firsts.length / 5), { name: 'The Starter', fact: `${s.firsts.length} new projects in one year`, line: 'Some people finish a coffee before they start something new. You do not.', me: 'Some people finish a coffee before they start something new. I do not.', about: 'Some people finish a coffee before they start something new. Not this one.' }],
    [s.told === 'The Night Owl' ? 9 : awake(night) / 0.25, { name: 'The Night Owl', fact: s.told ? 'Lots of commits after 10 pm' : `${typed(night)} after 10 pm`, line: 'Your best ideas show up when everybody else has gone to bed.', me: 'My best ideas show up when everybody else has gone to bed.', about: 'Their best ideas show up when everybody else has gone to bed.' }],
    [s.told === 'The Early Bird' ? 9 : awake(early) / 0.2, { name: 'The Early Bird', fact: s.told ? 'Lots of commits before 8 am' : `${typed(early)} before 8 am`, line: 'By the time the first meeting starts, you have already shipped something.', me: 'By the time the first meeting starts, I have already shipped something.', about: 'By the time the first meeting starts, they have already shipped something.' }],
    [awake(s.weekend) / 0.38, { name: 'The Weekender', fact: `${typed(s.weekend)} on weekends`, line: 'Monday to Friday is for work. Saturday is for your own thing.', me: 'Monday to Friday is for work. Saturday is for my own thing.', about: 'Monday to Friday is for work. Saturday is for their own thing.' }],
    [streak / 21, { name: 'The Regular', fact: `${streak} days in a row${s.allStreak > streak ? ' by hand' : ''}`, line: 'You just kept showing up, one day after the other.', me: 'I just kept showing up, one day after the other.', about: 'They just kept showing up, one day after the other.' }],
    [habit(one) / 0.7, { name: 'The Loyalist', fact: `${pct(one)} of commits in one repo`, line: 'You found the one project you care about and you stuck with it.', me: 'I found the one project I care about and I stuck with it.', about: 'They found the one project they care about and stuck with it.' }],
    [Math.min(2, s.repos / 10), { name: 'The Explorer', fact: `${s.repos} repos in one year`, line: 'You like a lot of things at once, and your repo list shows it.', me: 'I like a lot of things at once, and my repo list shows it.', about: 'They like a lot of things at once, and their repo list shows it.' }],
  ].filter(([score]) => score >= 1).sort((a, b) => b[0] - a[0]);
  const type = kinds[0]?.[1] || { name: 'The Builder', fact: s.activeDays >= 100 ? `${s.activeDays} days with a commit` : best > 4 ? `${best} commits in one day` : `${s.total.toLocaleString('en-US')} commit${s.total === 1 ? '' : 's'}`, ...(s.total < 10 || s.allStreak >= 21 ? { line: 'You sit down and you make the thing.', me: 'I sit down and I make the thing.', about: 'They sit down and they make the thing.' }
      : { line: 'No strange hours, no streak to protect. You just get it made.', me: 'No strange hours, no streak to protect. I just get it made.', about: 'No strange hours, no streak to protect. They just get it made.' }) };
  return { ...type, also: kinds[1]?.[1].name.slice(4) || '' };
}

/**
 * @param commits  [{ repo, date, subject }]
 * @param options  year, name,
 *                 total: the real total, when commits is only part of it,
 *                 about: '~' when that total is an estimate, '+' when it is at least that,
 *                 sampled: which part of the year commits is. 'latest', 'some' for whatever GitHub found, or 'public' for
 *                 everything in the picked repos plus the latest public ones, and then recent is how many of those there are,
 *                 repoInfo: { [repo]: { name, language, topic, created } }, created being an ISO date,
 *                 With 'tools' it is what could be read of the person's own commits and of those by AI tools,
 *                 since: the day from which both of those are complete, so their share is worked out from there,
 *                 hideWords: parts of names that may not show up as the most repeated word
 *                 utc: nobody knows what hour it was for the person, so nothing is said about hours. told is for builderType then
 */
export function buildStats(commits, { year, name, total, about = '', sampled, recent, since = '', repoInfo = {}, today = localDay(new Date()), sideQuests = [], hideWords = [], utc = false, told }) {
  const inYear = commits.filter((c) => c.date.startsWith(`${year}-`));
  if (!inYear.length) return null;
  const last = inYear.reduce((m, c) => (c.date.slice(0, 10) > m ? c.date.slice(0, 10) : m), '');
  const end = today.startsWith(`${year}-`) ? (today > last ? today : last) : `${year}-12-31`;
  const days = Array(dayIndex(end) + 1).fill(0), handDays = [...days], hours = Array(24).fill(0);
  const byName = new Map(), words = new Map(), open = new Map(), said = new Map(); // open: outside projects with a hidden name, said: in public commits
  const helpers = new Map(), typedOn = new Set(); // how much each tool did, and the days a tool committed something
  let weekend = 0, handWeekend = 0, hand = 0, together = 0;

  for (const c of inYear) {
    const day = c.date.slice(0, 10), i = dayIndex(day);
    days[i]++;
    // What day it was counts for everything. The hour and the words only count when the person did it: a tool in the cloud works while people sleep.
    if (c.by) { helpers.set(c.by, (helpers.get(c.by) || 0) + 1); typedOn.add(day); } else { hand++; handDays[i]++; if (c.with) together++; if (!utc) hours[Number(c.date.slice(11, 13))]++; }
    if ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) { weekend++; if (!c.by) handWeekend++; }
    const info = repoInfo[c.repo] || {}, label = info.name || c.repo.split('/').pop(), shown = info.private && label === c.repo.split('/').pop();
    if (!byName.has(label)) byName.set(label, { name: label, commits: 0, months: Array(12).fill(0), language: info.topic || info.language || null });
    const p = byName.get(label);
    if (shown) p.secret = true; // its real name is on screen
    p.commits++;
    if (!(p.last > day)) p.last = day;
    p.months[Number(day.slice(5, 7)) - 1]++;
    p.language = p.language || info.topic || info.language || null;
    if (!c.by) for (const w of new Set(tellingWords(c.subject || ''))) for (const list of [words, (!info.private || shown) && open, !info.private && said]) if (list) list.set(w, (list.get(w) || 0) + 1);
  }

  const projects = [...byName.values()].sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
  for (const p of projects) { let sum = 0; p.cumulative = p.months.map((n) => (sum += n)); delete p.months; }

  const languageCount = new Map();
  for (const c of inYear) {
    const g = repoInfo[c.repo]?.topic || repoInfo[c.repo]?.language;
    if (g) languageCount.set(g, (languageCount.get(g) || 0) + 1);
  }
  const languages = [...languageCount].map(([n, count]) => ({ name: n, commits: count })).sort((a, b) => b.commits - a.commits);

  // The biggest day and the runner-up, when there is one. With three days on the same number nobody can say which two.
  const ranked = days.map((n, i) => ({ day: isoDay(year, i), commits: n })).filter((d) => d.commits).sort((a, b) => b.commits - a.commits || a.day.localeCompare(b.day));
  const top = ranked.slice(0, ranked[1]?.commits === ranked[2]?.commits ? 1 : 2), most = Math.max(...hours);
  const topWord = [...open].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).find(([word]) => !givesAway(word, hideWords))?.[0];

  // Only silences with a commit on both sides count. The weeks before you started are not a break.
  const first = days.findIndex((n) => n > 0), lastActive = days.findLastIndex((n) => n > 0);
  // When it stayed quiet for longer after the last commit, the break in between was not the longest. Part of a year has no real streak or break.
  const part = sampled || (total > inYear.length || about ? 'latest' : ''), between = longestRun(days.slice(first, lastActive + 1), (n) => n === 0);
  const quiet = part || days.length - 1 - lastActive > between?.days ? null : between;
  const run = part ? null : longestRun(days, (n) => n > 0), handRun = part ? null : longestRun(handDays, (n) => n > 0);
  const dated = (r, offset = 0) => r && { from: isoDay(year, r.from + offset), to: isoDay(year, r.to + offset), days: r.days };

  // Projects with some real work in them and no commit in the last two months of the year so far, the longest silence first.
  const alive = (p) => dayIndex(end) - dayIndex(p.last) < 60;
  const waiting = part === 'some' ? [] : projects.slice(1).filter((p) => p.commits > 4 && !alive(p)).slice(0, 3).sort((a, b) => a.last.localeCompare(b.last));
  const onTop = inYear.filter((c) => c.date.startsWith(top[0].day)), times = utc || typedOn.has(top[0].day) ? [] : onTop.map((c) => c.date.slice(11, 16)).sort(), at = [...new Set(onTop.map((c) => repoInfo[c.repo]?.name || c.repo.split('/').pop()))];

  const used = new Set(inYear.map((c) => c.repo)), typed = inYear.length - hand;
  // Commits by the person and by the tools can go back to a different day. Their share is about the days that both cover.
  const even = since > `${year}-01-01` ? inYear.filter((c) => c.date.slice(0, 10) >= since) : inYear, cutOff = even.length < inYear.length && { since };
  const share = (test) => { const n = even.filter(test).length / (even.length || 1); return { share: n, ...cutOff }; }, byTools = share((c) => c.by), withTools = share((c) => !c.by && c.with), enough = (n, part) => n >= 10 && part.share >= 0.05;
  const mates = inYear.reduce((m, c) => (!c.by && c.with ? m.set(c.with, (m.get(c.with) || 0) + 1) : m), new Map()), list = (m) => [...m].map(([n, count]) => ({ name: n, commits: count })).sort((a, b) => b.commits - a.commits || a.name.localeCompare(b.name));
  const s = {
    year, name, end, sideQuests, weekend, days, hours, projects, languages, byTopic: Object.values(repoInfo).some((r) => r.topic),
    total: total || inYear.length, about, sampled: part, recent,
    counted: inYear.length, hand, typed,
    // Enough to have something to say about it. typed is what the tools committed, or helped when that is too little: the person's own commits with a tool as co-author.
    // share goes from 0 to 1. With since it is only about the days from there on.
    ai: enough(typed, byTools) ? { commits: typed, tools: list(helpers), together, ...byTools } : enough(together, withTools) ? { commits: together, tools: list(mates), together: 0, helped: true, ...withTools } : null,
    activeDays: days.filter(Boolean).length,
    repos: used.size,
    peakHour: hours.indexOf(most),
    peakHours: hours.flatMap((n, h) => (n === most ? [h] : [])), // more than one is a tie
    topDays: top,
    busiest: { from: times[0], to: times.at(-1), projects: at }, // the first of the top days, with HH:MM of its first and last commit when the hours are known
    waiting, race: raceOf(projects, Number(end.slice(5, 7)) - 1),
    sameDays: ranked.filter((d) => d.commits === ranked[0].commits).length, // how many days share the top spot
    sameProjects: projects.filter((p) => p.commits === projects[0].commits).length, // and how many projects
    // Two reasons for a warning before it is shared: fromPrivate is a word from a private name, inPrivate one that is only in private commits.
    word: topWord && { word: topWord, count: words.get(topWord), fromPrivate: fromPrivate(topWord, Object.fromEntries([...used].map((r) => [r, repoInfo[r] || {}])), name), inPrivate: !said.has(topWord) && !PLAIN.has(topWord) },
    quiet: dated(quiet, first),
    streak: dated(run),
    firsts: [...new Set([...used].filter((r) => repoInfo[r]?.created?.startsWith(`${year}-`))
      .sort((a, b) => repoInfo[a].created.localeCompare(repoInfo[b].created)).map((r) => repoInfo[r].name || r.split('/').pop()))],
  };
  s.firstsAlive = s.firsts.filter((n) => alive(byName.get(n))).length;
  // A type is a habit of the person, so for weekends and days in a row it only looks at what they committed themselves.
  s.type = builderType({ ...s, total: s.counted, weekend: handWeekend, streak: dated(handRun), allStreak: run?.days, told: utc && told });
  return s;
}
