// Small rules about whose year is on screen, and where the next visitor goes. No DOM in here, so it can be tested.

import { validUser } from './github.js';

/** The username in what somebody typed or pasted, as { user } or { error }. */
export function readUser(text) {
  const t = text.trim(), user = (t.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]+)/i)?.[1] || t).replace(/^@/, '');
  if (validUser(user)) return { user };
  return { error: !t ? 'Type your GitHub username first.' : user.includes('@') ? 'That is an email address. Your username is on your GitHub profile, after github.com/.' : 'That is not a GitHub username.' };
}

/** Until the end of March people still want to look back at the year that just ended. */
export const defaultYear = (now) => now.getFullYear() - (now.getMonth() < 3 ? 1 : 0);

/**
 * True when the page was opened from a link with ?u=name in it. Someone who typed the name has
 * { mine: true } in the history entry, so their page stays theirs after a reload.
 */
export const openedFromLink = (linked, user, state) => !!linked && !state?.mine && linked.toLowerCase() === user.toLowerCase();

/** The username form. It keeps the year of the story you just watched. */
export const formUrl = (path, year, now) => (year === defaultYear(now) ? path : `${path}?year=${year}`);

/** What to run for private repos. In the first months of a year it always names the year, so it cannot be the wrong one. */
export const localCommand = (year, now) => `npx github:baslefeber/commit-rewind ~/code${year === defaultYear(now) && year === now.getFullYear() ? '' : ` --year ${year}`}`;
