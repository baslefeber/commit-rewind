// The share buttons and what they say.

export const SITE = 'https://baslefeber.github.io/commit-rewind/';
export const REPO = 'https://github.com/baslefeber/commit-rewind';
export const AUTHOR = { name: 'Bas Lefeber', url: 'https://github.com/baslefeber' };
export const hourLabel = (h) => `${h % 12 || 12}\u00a0${h < 12 ? 'am' : 'pm'}`;
export const fmt = (n) => n.toLocaleString('en-US');

/** The total as people should read it, like ~3,200 or 796+. */
export const totalText = (w) => (w.about === '~' ? '~' : '') + fmt(w.total) + (w.about === '+' ? '+' : '');

export function shareText(w, friend = false) {
  return `${friend ? `${w.name}'s` : 'My'} ${w.year} in code: ${totalText(w)} ${w.total === 1 ? 'commit' : 'commits'}${/^Private project \d+$/.test(w.projects[0].name) ? '' : `, mostly on ${w.projects[0].name}`}.${w.languages[0] ? ` Top ${w.byTopic ? 'topic' : 'language'}: ${w.languages[0].name}.` : ''} Busiest hour: ${hourLabel(w.peakHour)}.`;
}

/** The image with the text and link if this device takes them together, else only the image, or null if it takes no files. */
export function sheetData(file, text, url, can) {
  return [{ files: [file], text, url }, { files: [file], url }, { files: [file] }].find((d) => can(d)) || null;
}

/** One short sentence for the status line. done is the button, or 'post' when Instagram got a saved file instead of the share sheet. */
export function nextStep(done, friend = false) {
  if (done === 'x' || done === 'linkedin') return 'Tap Save too, so you can add the image to your post.';
  if (friend) return `${done === 'instagram' ? 'Shared.' : 'Image saved.'} Now tap Make yours to see your own year.`;
  return { instagram: 'Shared. Now ask a friend to make theirs.', save: 'Image saved. Now post it and tag a friend.', post: 'Image saved. Now post it from the Instagram app.' }[done];
}

const ICON = {
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h4l12 16h-4ZM19.5 4l-6.6 7.4M4.5 20l6.6-7.4"/></svg>',
  linkedin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 9.5V20M5 4.5v.1M10.5 20V9.5M10.5 14c0-6 8.5-6 8.5 0v6"/></svg>',
  save: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
};

/** Fills row with the four buttons. link is what a shared post points to, picker holds the card that is chosen. */
export function shareRow(row, link, say, friend, picker) {
  row.innerHTML = [['instagram', 'Instagram'], ['x', 'X'], ['linkedin', 'LinkedIn'], ['save', 'Save']].map(([k, n]) => `<button data-to="${k}">${ICON[k]}<span>${n}</span></button>`).join('');
  // Made ahead of time: phones only open the share sheet straight after a tap, with no waiting in between.
  let blob, busy = 0;
  const draw = () => {
    const mine = ++busy; blob = null;
    picker.image().then((b) => { if (mine === busy) blob = b; }).catch((e) => { if (mine === busy) { busy = 0; say(`${e.message} Tap again to retry.`); } });
  };
  picker.onchange = draw; draw();
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `rewind-${picker.w.year}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  row.onclick = async (e) => {
    const to = e.target.closest('button')?.dataset.to;
    if (!to) return;
    if (to === 'x') { open(`https://x.com/intent/post?text=${encodeURIComponent(shareText(picker.w, friend))}&url=${encodeURIComponent(link)}`, '_blank', 'noopener'); return say(nextStep(to)); }
    if (to === 'linkedin') { open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`, '_blank', 'noopener'); return say(nextStep(to)); }
    if (!blob && !busy) draw();
    if (!blob) return say('The image is almost ready. Tap again in a second.');
    if (to === 'save') { save(); return say(nextStep(to, friend)); }
    // Instagram has no share link for websites. On a phone the share sheet can hand it the image, on a computer it has to be a file.
    const file = new File([blob], `rewind-${picker.w.year}.png`, { type: 'image/png' });
    const data = sheetData(file, shareText(picker.w, friend), link, (d) => !!navigator.canShare?.(d));
    if (data) {
      try { await navigator.share(data); return say(nextStep(to, friend)); } catch (err) { if (err.name === 'AbortError') return; }
    }
    save(); say(nextStep('post', friend));
  };
}
