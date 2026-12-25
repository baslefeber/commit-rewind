// A type page with ?u=name&year=2026 in its address tells whose type it is, and with=night-owl puts the two types of two friends together.
// Without those, or without JavaScript, the page is about the type alone. Whoever came from a friend takes that friend along to the start page.
import { tally } from '../src/count.js';
import { validUser } from '../src/github.js';
import { friendFrom, friendQuery } from '../src/links.js';
import { pairLine, typeSlug } from '../src/pairs.js';
import { SITE, copyText } from '../src/share.js';

/** { user, year } from the address, or null when one of the two is not real. */
export function whose(search, now) {
  const params = new URLSearchParams(search), user = params.get('u') || '', year = params.get('year') || '';
  return validUser(user) && /^\d{4}$/.test(year) && year >= 2008 && year <= now.getFullYear() ? { user, year } : null;
}

/** Whose link somebody opened, as { type, name }. type is what this page is about. Whoever only looks around at the other types still has the friend from before, or none. */
export function sentBy(search, type, now) {
  const params = new URLSearchParams(search);
  return params.has('look') || !type ? friendFrom(params) : { type, name: whose(search, now)?.user || '' };
}

function show() {
  const el = (id) => document.getElementById(id), put = (id, text) => { el(id).textContent = text; return el(id); };
  const { search } = location, now = new Date(), type = document.querySelector('[data-type]')?.dataset.type, looking = new URLSearchParams(search).has('look');
  const them = type && whose(search, now), friend = sentBy(search, type, now), yours = type && !looking && friendFrom(new URLSearchParams(search))?.type;
  if (friend) {
    el('make').href += `&${friendQuery(friend)}`;
    document.querySelectorAll('a[href$="?look"]').forEach((a) => (a.href += `&${friendQuery(friend)}`));
  }
  if (!type) return;
  if (!looking) tally('visit_friend');
  if (looking) el('why').hidden = !friend;
  if (looking && friend) put('why', 'Make yours and see what you and your friend are.');
  if (them) {
    const { user, year } = them, link = put('year', `See ${user}’s year`);
    put('who', `${user} was`); put('when', `in ${year}`); put('why', 'Make yours and see what you two are.');
    link.href = `../../?u=${encodeURIComponent(user)}&year=${year}&type=${encodeURIComponent(type)}`; link.hidden = false;
    document.title = `${user} was ${type} in ${year}`;
  }
  if (!yours) return;
  // The answer to a link this visitor sent before: the two of them, and their own link for the next person.
  const name = them ? them.user : 'a friend', art = document.querySelector('.art'), both = document.createElement('div'), mine = art.cloneNode();
  mine.src = `../${typeSlug(yours)}/art.svg`; both.className = 'art both'; art.replaceWith(both);
  for (const img of [mine, art]) { img.className = ''; both.append(img); }
  document.querySelector('main').classList.add('pair'); document.title = `You and ${name}: ${yours} and ${type}`;
  put('who', `You and ${name}`); put('what', pairLine(yours, type)); put('when', '');
  put('both', `You are ${yours}. ${them ? `${name} was ${type} in ${them.year}` : `Your friend is ${type}`}.`).hidden = false;
  put('why', 'Now the next one. Send your link to somebody and see what you two are.');
  const send = document.createElement('button'), make = el('make');
  send.type = 'button'; send.className = 'btn'; send.textContent = 'Copy your link'; make.before(send);
  send.onclick = async () => { const url = `${SITE}type/${typeSlug(yours)}/`; put('done', await copyText(url) ? 'Copied. It only shows your builder type, no name or numbers.' : `Copying did not work here. The link is ${url}`).hidden = false; };
  make.className = 'text'; make.textContent = `Not ${yours}, or no year yet? Make yours`; el('done').after(make);
}
if (typeof document === 'object') show();
