import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askUrl, chatQuestion, parseAnswer, talkTopics } from '../src/chats.js';

test('the links open with the whole question filled in', () => {
  assert.equal(new URL(askUrl('ChatGPT', 2026)).searchParams.get('q'), chatQuestion(2026));
  assert.equal(new URL(askUrl('Claude', 2026)).origin, 'https://claude.ai');
});
test('reads an answer however it is dressed up', () => {
  const want = ['CSS grids', 'Sourdough'];
  for (const a of ['```\nCSS grids | you centred it in the end\nSourdough | it was the oven\n```', 'Here you go!\n\n1. **CSS grids** | you centred it\n2. **Sourdough** | the oven\n\nWant more?', '| Topic | Line |\n|---|---|\n| CSS grids | you centred it |\n| Sourdough | the oven |', '- CSS grids | a\r\n- Sourdough | b\r\n']) assert.deepEqual(parseAnswer(a).map((t) => t.title), want, a);
});
test('refuses the question itself and unrelated text, and cuts long answers', () => {
  assert.throws(() => parseAnswer(chatQuestion(2026)), /That is the question/);
  assert.throws(() => parseAnswer('I have no memory of that.'), /does not look like/);
  const long = parseAnswer(Array(9).fill(`${'a'.repeat(80)} | ${'b '.repeat(90)}`).join('\n'));
  assert.equal(long.length, 5); assert.ok(long[0].title.length <= 26 && long[0].text.length <= 70);
});
test('mixes both sources and drops topics that name a hidden project', () => {
  const t = talkTopics({ ChatGPT: [{ title: 'Acme shop', text: 'x' }, { title: 'CSS', text: 'y' }], Claude: [{ title: 'Bread', text: 'z' }] }, ['acme']);
  assert.deepEqual(t, { sources: ['ChatGPT', 'Claude'], topics: [{ title: 'CSS', text: 'y' }, { title: 'Bread', text: 'z' }] });
  assert.equal(talkTopics({}), null);
});
