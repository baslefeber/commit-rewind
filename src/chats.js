// Optional: adds chat stats from a ChatGPT or Claude data export. The file is read on this device and goes nowhere.

import { givesAway } from './stats.js';

/** Lists a zip's entries and unpacks the ones whose name matches. Enough zip for these exports, without a dependency. */
export async function unzip(blob, match) {
  if (!globalThis.DecompressionStream) throw new Error('This browser cannot open zip files. Unzip it and pick conversations.json instead.');
  const tail = new DataView(await blob.slice(Math.max(0, blob.size - 65557)).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That zip file could not be read.');
  const size = tail.getUint32(e + 12, true), offset = tail.getUint32(e + 16, true);
  if (offset === 0xffffffff) throw new Error('That zip is too big to open here. Unzip it and pick conversations.json instead.');
  const dir = new DataView(await blob.slice(offset, offset + size).arrayBuffer()), out = [];
  for (let p = 0; p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50;) {
    const method = dir.getUint16(p + 10, true), packed = dir.getUint32(p + 20, true), nameLen = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen)), at = dir.getUint32(p + 42, true);
    if (match(name)) {
      const head = new DataView(await blob.slice(at, at + 30).arrayBuffer());
      const start = at + 30 + head.getUint16(26, true) + head.getUint16(28, true), data = blob.slice(start, start + packed);
      out.push(await new Response(method === 8 ? data.stream().pipeThrough(new DecompressionStream('deflate-raw')) : data).text());
    }
    p += 46 + nameLen + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  return out;
}

const isExport = (name) => /(^|\/)conversations[^/]*\.json$/i.test(name);

/** @returns [{ source, title, started: Date, asked: number }], asked being the messages the person sent themselves */
export function parseChats(json) {
  const list = Array.isArray(json) ? json : json?.conversations;
  if (!Array.isArray(list)) throw new Error('That does not look like a ChatGPT or Claude export.');
  return list.flatMap((c) => {
    if (c?.mapping) return [{ source: 'ChatGPT', title: String(c.title || ''), started: new Date(c.create_time * 1000), asked: Object.values(c.mapping).filter((n) => n?.message?.author?.role === 'user').length }];
    if (Array.isArray(c?.chat_messages)) return [{ source: 'Claude', title: String(c.name || ''), started: new Date(c.created_at), asked: c.chat_messages.filter((m) => m.sender === 'human').length }];
    return [];
  });
}

export async function readExport(file) {
  const texts = /\.zip$/i.test(file.name) ? await unzip(file, isExport) : [await file.text()];
  if (!texts.length) throw new Error('There is no conversations.json in that zip.');
  return texts.flatMap((t) => { let j; try { j = JSON.parse(t); } catch { throw new Error('That file could not be read as JSON.'); } return parseChats(j); });
}

const STOP = new Set('the and for with from into how what why when can does your you are not chat new using use about help create make fix add get vs untitled request question explanation overview guide explained een het van voor und der die das les des pour'.split(' '));

/** Only counts and one word from the titles are kept. No title or message ends up in the page. */
export function chatStats(chats, year, hideWords = []) {
  const mine = chats.filter((c) => c.started.getFullYear() === year && c.asked > 0);
  if (!mine.length) return null;
  const hours = Array(24).fill(0), words = new Map();
  for (const c of mine) {
    hours[c.started.getHours()]++;
    for (const w of new Set(c.title.normalize('NFC').toLowerCase().match(/\p{L}{3,}/gu) || [])) if (!STOP.has(w)) words.set(w, (words.get(w) || 0) + 1);
  }
  const top = [...words].sort((a, b) => b[1] - a[1]).find(([word]) => !givesAway(word, hideWords));
  return {
    chats: mine.length,
    asked: mine.reduce((n, c) => n + c.asked, 0),
    longest: Math.max(...mine.map((c) => c.asked)),
    sources: [...new Set(mine.map((c) => c.source))],
    peakHour: hours.indexOf(Math.max(...hours)),
    topic: top && top[1] > 1 ? { word: top[0], count: top[1] } : null,
  };
}
