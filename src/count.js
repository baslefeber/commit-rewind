// Counts how often something happens on the site, as totals per day. One word goes out, like story, and nothing about who it is.
import { COUNTER } from './config.js';

const COUNTED = 'commit-rewind-counted';
let counted = [];

/** Adds one to today's total for visit, visit_friend, story, story_friend, share or star, at most once in a tab. Not for somebody whose browser asks not to be tracked. */
export function tally(what) {
  if (!COUNTER || navigator.doNotTrack === '1' || navigator.globalPrivacyControl || navigator.webdriver) return;
  try { counted = sessionStorage.getItem(COUNTED)?.split(' ') || counted; } catch { /* storage is blocked, so it is once per page */ }
  if (counted.includes(what)) return;
  counted = [...counted, what];
  try { sessionStorage.setItem(COUNTED, counted.join(' ')); } catch { /* the same */ }
  try { navigator.sendBeacon(COUNTER, what); } catch { /* a missed count is fine */ }
}
