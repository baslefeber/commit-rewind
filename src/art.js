// Cover art. Every repo gets its own drawing and colours, picked from its name, so it looks the same each time.
export const C = { ink: '#0b0b0b', red: '#ff4a2b', lime: '#d2f94f', blue: '#3d12ff', pink: '#ff9fd0', mag: '#f02d9b', mint: '#98f2de', yel: '#ffc53d', paper: '#fff6e9' };
export const range = (n) => Array.from({ length: n }, (_, i) => i);
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const PALETTES = [[C.blue, C.lime, C.paper], [C.mag, C.yel, C.paper], [C.ink, C.red, C.lime], [C.lime, C.ink, C.blue], [C.mint, C.blue, C.red],
  [C.yel, C.red, C.ink], [C.paper, C.ink, C.pink], [C.pink, C.ink, C.yel], [C.red, C.paper, C.ink], ['#1c0650', C.yel, C.pink]];

const SHAPES = [
  (a, b) => range(9).map((i) => { const h = [18, 40, 64, 34, 82, 52, 70, 30, 14][i]; return `<rect x="${7 + i * 10}" y="${50 - h / 2}" width="6.5" height="${h}" rx="3.2" fill="${i % 3 === 1 ? a : b}"/>`; }).join(''),
  (a, b, bg) => range(5).map((i) => `<circle cx="50" cy="50" r="${45 - i * 9}" fill="${i % 2 ? bg : a}"/>`).join('') + `<circle cx="50" cy="50" r="9" fill="${b}"/>`,
  (a, b) => `<path d="M50 8S82 44 82 62a32 32 0 0 1-64 0C18 44 50 8 50 8Z" fill="${a}"/><circle cx="50" cy="62" r="15" fill="${b}"/>`,
  (a, b) => `<circle cx="50" cy="50" r="40" fill="${a}"/>` + range(6).map((i) => `<path d="M50 50V13A37 37 0 0 1 82 31.5Z" fill="${i % 2 ? b : a}" transform="rotate(${i * 60} 50 50)"/>`).join(''),
  (a, b) => `<path d="M50 4L60 32L88 14L72 42L98 52L70 60L82 90L54 72L40 98L36 68L6 78L26 54L2 38L32 36L22 8L44 28Z" fill="${a}"/><circle cx="50" cy="52" r="11" fill="${b}"/>`,
  (a, b, bg) => range(5).map((i) => `<circle cx="50" cy="100" r="${90 - i * 18}" fill="${[a, bg, b, bg, a][i]}"/>`).join(''),
  (a, b) => range(5).map((i) => `<path d="M${i * 26 - 20} 100L${20 + i * 26} 0h13L${i * 26 - 7} 100Z" fill="${i % 2 ? a : b}"/>`).join(''),
  (a, b, bg) => `<circle cx="46" cy="50" r="34" fill="${a}"/><circle cx="60" cy="42" r="30" fill="${bg}"/><circle cx="76" cy="26" r="5" fill="${b}"/><circle cx="66" cy="58" r="3.5" fill="${b}"/>`,
  (a, b) => `<path d="M50 8L78 44H64L86 76H14L36 44H22Z" fill="${a}"/><rect x="43" y="76" width="14" height="18" fill="${b}"/>`,
  (a, b) => range(16).map((i) => `<circle cx="${17 + (i % 4) * 22}" cy="${17 + (i >> 2) * 22}" r="${(i * 7) % 5 + 5}" fill="${i % 3 ? a : b}"/>`).join(''),
];

function hash(text) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619); return h >>> 0; }

/** The three colours of a name's cover, background first. */
export const coverColors = (name) => PALETTES[(hash(name) >>> 8) % PALETTES.length];

/** One cover per name. Two projects only share a drawing once every drawing has been used. */
export function covers(names) {
  const taken = new Set(), out = { __proto__: null }; // a repo can be called __proto__ too
  for (const n of names) {
    const h = hash(n);
    let shape = h % SHAPES.length;
    for (let i = 0; i < SHAPES.length && taken.has(shape); i++) shape = (shape + 1) % SHAPES.length;
    taken.add(shape);
    if (taken.size === SHAPES.length) taken.clear();
    const [bg, a, b] = coverColors(n);
    out[n] = `<svg viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill="${bg}"/>${SHAPES[shape](a, b, bg)}</svg>`;
  }
  return out;
}
