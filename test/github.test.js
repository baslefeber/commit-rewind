import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchCommits } from '../src/github.js';

const item = (login, sha) => ({ sha, author: login && { login }, repository: { full_name: `${login}/app` }, commit: { author: { date: '2026-05-01T10:00:00Z' }, message: 'fix it\n\nmore' } });
const answer = (items, total = items.length) => { globalThis.fetch = async (u) => new Response(JSON.stringify(u.includes('/search/') ? { total_count: total, items } : u.includes('/users/') ? [] : { full_name: 'x/y', language: 'Go' })); };

test('a username GitHub does not know never shows the commits of strangers', async () => {
  answer([item('someone', 'a'), item(null, 'b')], 1932650377);
  await assert.rejects(fetchCommits('nobody-here', 2026), /does not know that username/);
});
test('a known username works in any letter case', async () => {
  answer([item('Robin', 'a'), item('Robin', 'b')]);
  assert.equal((await fetchCommits('robin', 2026)).commits.length, 2);
});
test('a known person without commits is empty, not an error', async () => {
  answer([]);
  assert.equal((await fetchCommits('robin', 2026)).commits.length, 0);
});
