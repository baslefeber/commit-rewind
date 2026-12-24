// Small rules about whose year is on screen, and where the next visitor goes. No DOM in here, so it can be tested.

/** In January people still want to look back at the year that just ended. */
export const defaultYear = (now) => now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);

/**
 * True when the page was opened from a link with ?u=name in it. Someone who typed the name has
 * { mine: true } in the history entry, so their page stays theirs after a reload.
 */
export const openedFromLink = (linked, user, state) => !!linked && !state?.mine && linked.toLowerCase() === user.toLowerCase();

/** The username form. It keeps the year of the story you just watched. */
export const formUrl = (path, year, now) => (year === defaultYear(now) ? path : `${path}?year=${year}`);

/** What to run for private repos. */
export const localCommand = (year, now) => `npx github:baslefeber/commit-rewind ~/code${year === defaultYear(now) ? '' : ` --year ${year}`}`;
