// Small rules about whose year is on screen, and where the next visitor goes. No DOM in here, so it can be tested.

import { validUser } from './github.js';
import { typeOfSlug, typeSlug } from './pairs.js';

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

/** The same for whoever comes from a friend or the demo. They were told that no login is needed, so the username comes first there. friend goes along, so their year can end with the two of them. */
export const nameFirstUrl = (path, year, now, friend) => { const url = formUrl(path, year, now); return `${url}${url.includes('?') ? '&' : '?'}public${friend ? `&${friendQuery(friend)}` : ''}`; };

/** The friend whose link somebody opened, as { type, name }, or null. Anybody can write such an address, so the type has to be one of the eight. name is '' when the link holds none, or no real username. */
export function friendFrom(params) {
  const type = typeOfSlug(params.get('with') || ''), name = params.get('from') || '';
  return type ? { type, name: validUser(name) ? name : '' } : null;
}
/** The same friend for in an address. */
export const friendQuery = ({ type, name }) => `with=${typeSlug(type)}${name ? `&from=${encodeURIComponent(name)}` : ''}`;

/** A line for people who opened the site inside another app, or nothing. In such an app on Android a picture cannot be shared or saved. */
export function inAppHint(agent, canShare) {
  if (!/; wv\)|Instagram|LinkedInApp|FBAN|FBAV/.test(agent)) return '';
  return `${/Android/.test(agent) && !canShare ? 'To save your card later, open this page in your normal browser first.' : 'Signing in works best in your normal browser.'} Look for it in the menu of this app.`;
}

/** What to run for private repos. In the first months of a year it always names the year, so it cannot be the wrong one. */
export const localCommand = (year, now) => `npx github:baslefeber/commit-rewind ~/code${year === defaultYear(now) && year === now.getFullYear() ? '' : ` --year ${year}`}`;
