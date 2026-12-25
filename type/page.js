// A type page with ?u=name&year=2026 in its address tells whose type it is. Without it, or without JavaScript, the page is about the type alone.
import { validUser } from '../src/github.js';

/** { user, year } from the address, or null when one of the two is not real. */
export function whose(search, now) {
  const params = new URLSearchParams(search), user = params.get('u') || '', year = params.get('year') || '';
  return validUser(user) && /^\d{4}$/.test(year) && year >= 2008 && year <= now.getFullYear() ? { user, year } : null;
}

const them = typeof document === 'object' && whose(location.search, new Date());
if (them) {
  const put = (id, text) => { document.getElementById(id).textContent = text; return document.getElementById(id); };
  const { user, year } = them, type = document.querySelector('[data-type]').dataset.type;
  put('who', `${user} was`); put('when', `in ${year}`);
  const link = put('year', `See ${user}’s year`);
  link.href = `../../?u=${encodeURIComponent(user)}&year=${year}&type=${encodeURIComponent(type)}`; link.hidden = false;
  document.title = `${user} was ${type} in ${year}`;
}
