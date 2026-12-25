// The share buttons and what they say.

export const SITE = 'https://baslefeber.github.io/commit-rewind/';
export const REPO = 'https://github.com/baslefeber/commit-rewind';
export const AUTHOR = { name: 'Bas Lefeber', url: 'https://github.com/baslefeber' };
export const hourLabel = (h) => `${h % 12 || 12}\u00a0${h < 12 ? 'am' : 'pm'}`;
export const fmt = (n) => n.toLocaleString('en-US');

/** The total as people should read it, like ~3,200 or 796+. */
export const totalText = (w) => (w.about === '~' ? '~' : '') + fmt(w.total) + (w.about === '+' ? '+' : '');

/** A share of the whole as a round number. It is 0 for a little bit, and only 100 when it is everything. */
export const percent = (n, all) => (n === all ? 100 : Math.min(99, Math.round(n / all * 100)));

/** One short sentence for the status line. done is what just happened. */
export function nextStep(done, friend = false) {
  const text = { shared: 'Done. Swipe for another card.', saved: 'Image saved. Now post it and tag a friend.', copied: 'Image copied. Paste it into your post.', attach: 'Image saved. Add it to your post.' }[done];
  return friend && (done === 'shared' || done === 'saved') ? `${text.split('.')[0]}. Now tap Make yours to see your own year.` : text;
}

const icon = (width, inner) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const ICON = {
  instagram: icon(2, '<rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/>'),
  x: icon(2, '<path d="M4 4h4l12 16h-4ZM19.5 4l-6.6 7.4M4.5 20l6.6-7.4"/>'),
  linkedin: icon(2.4, '<path d="M5 9.5V20M10.5 20V9.5M10.5 14c0-6 8.5-6 8.5 0v6"/><circle cx="5" cy="4.8" r="1.7" fill="currentColor" stroke="none"/>'),
  copy: icon(2.2, '<rect x="8.5" y="8.5" width="12" height="12" rx="3"/><path d="M15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5"/>'),
  save: icon(2.2, '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>'),
};

/**
 * Fills row with the buttons. A phone gets one big Share, because its share sheet hands the image to any app. Elsewhere there is a button per site.
 * link is what a post points to, picker holds the card that is chosen, say shows a line under the buttons and clears it when it gets nothing.
 */
export function shareRow(row, link, say, friend, picker) {
  const phone = matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
  row.classList.toggle('phone', phone);
  row.innerHTML = phone ? `<button type="button" data-to="share"><b>Share</b>${ICON.instagram}${ICON.x}${ICON.linkedin}</button><button type="button" data-to="save">${ICON.save}<span>Save</span></button>`
    : [['x', 'X'], ['linkedin', 'LinkedIn'], ['copy', 'Copy'], ['save', 'Save']].map(([k, n]) => `<button type="button" data-to="${k}">${ICON[k]}<span>${n}</span></button>`).join('');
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
  const save = (blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `rewind-${picker.w.year}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  // Some browsers never answer when they do not allow it, so there is an end to the waiting.
  const copyImage = (blob) => Promise.race([(async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); return true; } catch { return false; } })(), new Promise((ok) => setTimeout(ok, 1500, false))]);
  row.onclick = async (e) => {
    const to = e.target.closest('button')?.dataset.to;
    if (!to) return;
    if (failed) draw();
    if (!story) { asked = true; return say('The image is almost ready. Tap again in a second.'); }
    if (to === 'save') { save(story); return say(nextStep('saved', friend)); }
    if (to === 'share') {
      // Only the image: some apps drop it when text comes along, and the address is on the card.
      try { await navigator.share({ files: [new File([story], `rewind-${picker.w.year}.png`, { type: 'image/png' })] }); return say(nextStep('shared', friend)); } catch (err) { if (err.name === 'AbortError' || err.name === 'InvalidStateError') return; } // closed, or still open from an earlier tap
      save(story); return say(nextStep('saved', friend));
    }
    // X and LinkedIn take no image from a website, so it goes on the clipboard, and into a file where that is not allowed.
    const url = { x: `https://x.com/intent/post?text=${encodeURIComponent(picker.text())}&url=${encodeURIComponent(link)}`, linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}` }[to], image = post;
    const copied = await copyImage(image);
    if (!copied) save(image);
    say(nextStep(copied ? 'copied' : 'attach'));
    if (url) setTimeout(() => open(url, '_blank', 'noopener'), 600); // long enough to read the line above, short enough for the browser to allow it
  };
}
