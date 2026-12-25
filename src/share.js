// The share buttons and what they say.
import { typeSlug } from './pairs.js';

export const SITE = 'https://baslefeber.github.io/commit-rewind/';
export const REPO = 'https://github.com/baslefeber/commit-rewind';
export const AUTHOR = { name: 'Bas Lefeber', url: 'https://github.com/baslefeber' };
export const hourLabel = (h) => `${h % 12 || 12}\u00a0${h < 12 ? 'am' : 'pm'}`;
export const fmt = (n) => n.toLocaleString('en-US');

/** The total as people should read it, like ~3,200 or 796+. */
export const totalText = (w) => (w.about === '~' ? '~' : '') + fmt(w.total) + (w.about === '+' ? '+' : '');

/** A share of the whole as a round number. It is 0 for a little bit, and only 100 when it is everything. */
export const percent = (n, all) => (n === all ? 100 : Math.min(99, Math.round(n / all * 100)));

/** The page about the builder type of w. byName: anybody can open this year with the username, so the link may lead there. Otherwise it holds no name.
 * back: the link goes back to the friend who started it, so their type is in it too, and the page shows the two together. It never holds the name of that friend. */
export function typeLink(w, byName, back) {
  const about = [...(byName && !w.unsigned ? [`u=${encodeURIComponent(w.name)}`, `year=${w.year}`] : []), ...(back ? [`with=${typeSlug(w.pair.type)}`] : [])];
  return `${SITE}type/${typeSlug(w.type.name)}/${about.length ? '?' : ''}${about.join('&')}`;
}

/** A picture with a link, for the readme of a GitHub profile. */
export const badgeCode = (w, byName) => `[![${w.type.name}, my builder type on Commit Rewind](${SITE}badge/${typeSlug(w.type.name)}.svg)](${typeLink(w, byName)})`;

/** One or two short sentences for the status line. done is what just happened. */
export function nextStep(done, friend = false) {
  const text = { shared: 'Done.', saved: 'Image saved.', held: 'Got it in your photos?', taken: 'Image copied.', copied: 'Image copied. Paste it into your post.', attach: 'Image saved. Add it to your post.' }[done];
  if (done === 'copied' || done === 'attach') return text;
  return `${text} ${friend ? 'Now tap Make yours and see what you two are.' : 'Copy the link too, and send it to somebody to see what you two are.'}`;
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no permission, or an older browser */ }
  const box = document.createElement('textarea'), before = document.activeElement;
  box.value = text; box.readOnly = true; box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
  document.body.append(box); box.select(); box.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* the text can still be selected by hand */ }
  box.remove(); before?.focus({ preventScroll: true });
  return ok;
}

/** Adds a step to the history without changing the address. */
export function addStep(more) { try { history.pushState({ ...history.state, ...more }, ''); } catch { /* not allowed here, so back leaves the page */ } }

/** Puts a panel over the last slide. What is behind it cannot be reached until the function that comes back closes it.
 * It is a step in the history too, so the back button of a phone closes it. src/player.js listens to that, and presses #cancel. */
export function openSheet(sheet, label, html) {
  const slide = sheet.parentElement, before = document.activeElement, behind = [...slide.children, ...document.querySelectorAll('#top,#turn')].filter((x) => x !== sheet);
  sheet.innerHTML = `<div class="plate tall" role="dialog" aria-modal="true" aria-label="${label}" tabindex="-1">${html}</div>`;
  slide.scrollTop = 0; behind.forEach((x) => (x.inert = true));
  const title = sheet.querySelector('h2'); title.tabIndex = -1; title.focus({ preventScroll: true });
  addStep({ sheet: true });
  return () => { if (history.state?.sheet) history.back(); sheet.innerHTML = ''; behind.forEach((x) => (x.inert = false)); before?.focus({ preventScroll: true }); };
}

const icon = (width, inner) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON = {
  x: icon(2, '<path d="M4 4h4l12 16h-4ZM19.5 4l-6.6 7.4M4.5 20l6.6-7.4"/>'),
  linkedin: icon(2.4, '<path d="M5 9.5V20M10.5 20V9.5M10.5 14c0-6 8.5-6 8.5 0v6"/><circle cx="5" cy="4.8" r="1.7" fill="currentColor" stroke="none"/>'),
  copy: icon(2.2, '<rect x="8.5" y="8.5" width="12" height="12" rx="3"/><path d="M15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5"/>'),
  link: icon(2.2, '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.4l1-1"/>'),
  save: icon(2.2, '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
};

/**
 * Fills row with the buttons. A phone gets one big Share, because its share sheet hands the image to any app, and X and LinkedIn for a quick post with the link. Elsewhere those two bring the image along.
 * byName is for typeLink, picker holds the card that is chosen, say shows a line under the buttons, with a link when it gets one, and clears it when it gets nothing. done is true when it worked.
 */
export function shareRow(row, byName, say, friend, picker) {
  const phone = matchMedia('(pointer: coarse)').matches;
  row.classList.toggle('phone', phone);
  row.innerHTML = (phone ? [['share', 'Share image'], ['x', 'X'], ['linkedin', 'LinkedIn'], ['save', 'Save'], ['link', 'Copy link']] : [['x', 'X'], ['linkedin', 'LinkedIn'], ['copy', 'Copy image'], ['save', 'Save'], ['link', 'Copy link']])
    .map(([k, n]) => `<button type="button" data-to="${k}">${ICON[k] || ''}<span>${n}</span></button>`).join('');
  // Made ahead of time: phones only open the share sheet straight after a tap, with no waiting in between.
  let story, post, turn = 0, failed = false, asked = false; // asked: somebody tapped before the image was there
  const clear = () => { story = post = null; failed = asked = false; return ++turn; };
  const draw = () => {
    const mine = clear();
    Promise.all([picker.image(), phone ? null : picker.image(true)]).then((made) => { if (mine === turn) { [story, post] = made; if (asked) { asked = false; say(''); } } }).catch((e) => { if (mine === turn) { failed = true; say(`${e.message} Tap again to retry.`); } });
  };
  // The old image goes at once, so a quick tap after a swipe never sends the card before it. The new one is drawn when the swiping stops.
  picker.onturn = () => { clear(); say(''); };
  picker.onchange = () => { say(''); draw(); }; draw();
  const did = (line, link) => say(line, link, true);
  const save = (blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `rewind-${picker.w.year}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  // A download on an iPhone ends up in the Files app, and inside another app it may do nothing. Pressing and holding the picture works everywhere.
  const hold = (blob) => {
    const src = URL.createObjectURL(blob), sheet = row.parentElement.querySelector('.sheet');
    const close = openSheet(sheet, 'Save your card', `<h2>Press and hold the card</h2><p class="small">Then save it to your photos. <a href="${src}" download="rewind-${picker.w.year}.png">Download it instead</a>${navigator.share ? '' : '. Nothing happens? Open this page in your normal browser.'}</p><img src="${src}" alt="Your card, ${picker.card()}"><button type="button" class="btn" id="cancel">Close</button>`);
    sheet.querySelector('#cancel').onclick = () => { close(); setTimeout(() => URL.revokeObjectURL(src), 10000); did(nextStep('held', friend)); };
  };
  // Some browsers never answer when they do not allow it, so there is an end to the waiting.
  const copyImage = (blob) => Promise.race([(async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return true; } catch { return false; } })(), new Promise((ok) => setTimeout(ok, 1500, false))]);
  row.onclick = async (e) => {
    const to = e.target.closest('button')?.dataset.to;
    if (!to) return;
    if (to === 'link') {
      const url = typeLink(picker.w, byName), ok = await copyText(url);
      if (!ok) return say(`Copying did not work here. The link is ${url}`);
      return did(`Copied. ${friend ? '' : 'Send this to somebody and see what you two are. '}${url.includes('?u=') ? 'It shows the builder type and leads to this public year.' : 'It only shows the builder type, no name or numbers.'}`);
    }
    const page = encodeURIComponent(typeLink(picker.w, byName));
    const url = { x: `https://x.com/intent/post?text=${encodeURIComponent(picker.text())}&url=${page}`, linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${page}` }[to], name = to === 'x' ? 'X' : 'LinkedIn';
    // A phone only opens another app straight after a tap, so there is no time to copy the image first. The link brings its own picture.
    if (phone && url) { open(url, '_blank', 'noopener'); return did('Your link shows the builder type. Want this card in the post? Use Share image.', { url, text: `Open ${name}` }); }
    if (failed) draw();
    if (!story) { asked = true; return say('The image is almost ready. Tap again in a second.'); }
    if (to === 'save') { if (phone) return hold(story); save(story); return did(nextStep('saved', friend)); }
    if (to === 'share') {
      // Only the image: some apps drop it when text comes along, and the address is on the card.
      try { await navigator.share({ files: [new File([story], `rewind-${picker.w.year}.png`, { type: 'image/png' })] }); return did(nextStep('shared', friend)); } catch (err) { if (err.name === 'AbortError' || err.name === 'InvalidStateError') return; } // closed, or still open from an earlier tap
      return hold(story);
    }
    // X and LinkedIn take no image from a website, so it goes on the clipboard, and into a file where that is not allowed.
    const image = post, copied = await copyImage(image);
    if (!copied) save(image);
    did(nextStep(!copied ? 'attach' : url ? 'copied' : 'taken', friend), url && { url, text: `Open ${name}` }); // the link is for a browser that stops the new tab
    if (url) setTimeout(() => open(url, '_blank', 'noopener'), 600); // long enough to read the line above, short enough for the browser to allow it
  };
}
