// The share image (1080 x 1920, the size of an Instagram story) and the share buttons.
import { C, range } from './art.js';

export const SITE = 'https://baslefeber.github.io/commit-rewind/';
export const REPO = 'https://github.com/baslefeber/commit-rewind';
export const AUTHOR = { name: 'Bas Lefeber', url: 'https://github.com/baslefeber' };
export const hourLabel = (h) => `${h % 12 || 12}\u00a0${h < 12 ? 'am' : 'pm'}`;
export const fmt = (n) => n.toLocaleString('en-US');

/** The total as people should read it, like ~3,200 or 796+. */
export const totalText = (w) => (w.about === '~' ? '~' : '') + fmt(w.total) + (w.about === '+' ? '+' : '');

export function summary(w) {
  const right = w.sideQuests?.length ? { label: 'Side quests', rows: w.sideQuests.map((q) => q.title) }
    : { label: w.byTopic ? 'Top topics' : 'Top languages', rows: w.languages.slice(0, 5).map((g) => g.name) };
  return {
    projects: w.projects.slice(0, 5).map((p, i) => `${i + 1} ${p.name}`), right,
    facts: [['Commits', totalText(w)], ['Busiest hour', hourLabel(w.peakHour)], ['Builder type', w.type.name],
      w.languages.length && w.sideQuests?.length ? [w.byTopic ? 'Top topic' : 'Top language', w.languages[0].name] : ['Active days', fmt(w.activeDays)]],
  };
}

export async function drawCard(w, footer = SITE.replace(/^https:\/\/|\/$/g, '')) {
  await Promise.all(['900 90px Archivo', '700 40px Archivo'].map((f) => document.fonts.load(f).catch(() => {})));
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  cv.width = 1080; cv.height = 1920;
  const face = 'Archivo, "Helvetica Neue", Arial, sans-serif';
  const text = (t, px, py, size, weight, color, max, align = 'left') => {
    x.fillStyle = color; x.textAlign = align; x.letterSpacing = `${-size * (weight > 800 ? 0.03 : 0)}px`;
    x.font = `${weight} ${size}px ${face}`;
    let s = String(t);
    while (s.length > 1 && x.measureText(s === String(t) ? s : `${s}…`).width > max) s = [...s].slice(0, -1).join('');
    x.fillText(s === String(t) ? s : `${s.trimEnd()}…`, px, py);
  };
  x.fillStyle = C.ink; x.fillRect(0, 0, 1080, 1920);
  // Instagram covers roughly the top and bottom 250 px of a story with its own buttons, so the card stays clear of them.
  x.save(); x.beginPath(); x.roundRect(80, 230, 920, 1340, 64); x.clip();
  x.fillStyle = C.paper; x.fillRect(80, 230, 920, 1340); x.fillStyle = C.mag; x.fillRect(80, 230, 920, 590);
  x.save(); x.beginPath(); x.rect(80, 230, 920, 590); x.clip();
  range(9).forEach((i) => { x.fillStyle = [C.mag, C.red, C.yel, C.lime, C.mint, C.blue, C.pink, C.mag, C.ink][i]; x.beginPath(); x.ellipse(540, 820, 850 - i * 84, 650 - i * 68, 0, 0, 7); x.fill(); });
  x.font = `900 330px ${face}`; x.letterSpacing = '-16px'; x.textAlign = 'center'; x.lineJoin = 'round'; x.lineWidth = 56; x.strokeStyle = C.ink; x.strokeText(w.year, 532, 776, 800); x.fillStyle = '#fff'; x.fillText(w.year, 532, 776, 800);
  x.restore();
  const s = summary(w), L = 136, R = 610;
  text('Top projects', L, 890, 30, 600, '#5d5850', 430);
  s.projects.forEach((p, i) => text(p, L, 942 + i * 53, 42, 900, C.ink, 450));
  if (s.right.rows.length) { text(s.right.label, R, 890, 30, 600, '#5d5850', 340); s.right.rows.slice(0, 5).forEach((p, i) => text(p, R, 942 + i * 53, 42, 900, C.ink, 340)); }
  s.facts.forEach(([k, v], i) => { const px = i % 2 ? R : L, py = 1240 + (i >> 1) * 160, big = i < 2; text(k, px, py, 30, 600, '#5d5850', 340); text(v, px, py + (big ? 84 : 56), big ? 90 : 44, 900, C.ink, i % 2 ? 340 : 450); });
  text(`${w.name}, rewind`, L, 1520, 30, 700, '#5d5850', 800);
  x.restore();
  text(footer, 540, 1650, 34, 700, '#ffffff', 900, 'center');
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('The image could not be made.'))), 'image/png'));
}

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

/** Fills row with the four buttons. link is what a shared post points to. */
export function shareRow(row, w, link, say, friend = false) {
  row.innerHTML = [['instagram', 'Instagram'], ['x', 'X'], ['linkedin', 'LinkedIn'], ['save', 'Save']].map(([k, n]) => `<button data-to="${k}">${ICON[k]}<span>${n}</span></button>`).join('');
  // Made ahead of time: phones only open the share sheet straight after a tap, with no waiting in between.
  let blob, busy;
  const draw = () => { busy = true; drawCard(w).then((b) => (blob = b)).catch((e) => say(`${e.message} Tap again to retry.`)).finally(() => (busy = false)); };
  draw();
  const save = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `rewind-${w.year}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  row.onclick = async (e) => {
    const to = e.target.closest('button')?.dataset.to;
    if (!to) return;
    if (to === 'x') { open(`https://x.com/intent/post?text=${encodeURIComponent(shareText(w, friend))}&url=${encodeURIComponent(link)}`, '_blank', 'noopener'); return say(nextStep(to)); }
    if (to === 'linkedin') { open(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`, '_blank', 'noopener'); return say(nextStep(to)); }
    if (!blob && !busy) draw();
    if (!blob) return say('The image is almost ready. Tap again in a second.');
    if (to === 'save') { save(); return say(nextStep(to, friend)); }
    // Instagram has no share link for websites. On a phone the share sheet can hand it the image, on a computer it has to be a file.
    const file = new File([blob], `rewind-${w.year}.png`, { type: 'image/png' });
    const data = sheetData(file, shareText(w, friend), link, (d) => !!navigator.canShare?.(d));
    if (data) {
      try { await navigator.share(data); return say(nextStep(to, friend)); } catch (err) { if (err.name === 'AbortError') return; }
    }
    save(); say(nextStep('post', friend));
  };
}
