#!/usr/bin/env node
// Reads your local git repos and writes one HTML file. Nothing leaves your computer.
import { execFile } from 'node:child_process';
import { existsSync, openAsBlob, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { chatStats, readExport } from '../src/chats.js';
import { defaultYear } from '../src/links.js';
import { applyChoices } from '../src/private.js';
import { buildStats } from '../src/stats.js';

const run = promisify(execFile), root = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = async (dir, ...args) => (await run('git', ['-C', dir, ...args], { maxBuffer: 1 << 30, env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' } })).stdout;
// Every branch, but not the stash or notes: git keeps those as commits too.
const ALL = ['--exclude=refs/stash', '--exclude=refs/notes/*', '--all'];
const HELP = `commit-rewind [folder ...]

Looks for git repos in the folders you give it (default: this folder) and
writes your year to rewind-<year>.html.

  --year <year>     which year (default: this year, or last year until the end of March)
  --author <email>  count this email too, repeat for more (default: your git user.email)
  --name <name>     the name on the cover (default: your git user.name)
  --config <file>   rename projects, sort them by topic, add side quests, see the readme
  --hide-names      call every project "Private project 1" and so on, unless the config names it
  --chats <file>    a ChatGPT or Claude data export, .zip or .json
  --out <file>      where to write the page`;

const LANG = { __proto__: null, ts: 'TypeScript', tsx: 'TypeScript', mts: 'TypeScript', js: 'JavaScript', jsx: 'JavaScript', mjs: 'JavaScript', py: 'Python', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java', kt: 'Kotlin', swift: 'Swift', c: 'C', h: 'C', cpp: 'C++', cc: 'C++', hpp: 'C++', cs: 'C#', php: 'PHP', liquid: 'Liquid', vue: 'Vue', svelte: 'Svelte', html: 'HTML', css: 'CSS', scss: 'CSS', sh: 'Shell', lua: 'Lua', dart: 'Dart', ex: 'Elixir', exs: 'Elixir', scala: 'Scala', hs: 'Haskell', clj: 'Clojure', zig: 'Zig', r: 'R', jl: 'Julia', sql: 'SQL', tf: 'Terraform', nix: 'Nix', ipynb: 'Jupyter' };

function findRepos(dir, depth = 4, found = []) {
  if (existsSync(join(dir, '.git')) || (existsSync(join(dir, 'HEAD')) && existsSync(join(dir, 'objects')))) return found.push(dir), found;
  if (depth) for (const e of readdirSync(dir, { withFileTypes: true })) if (e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules') { try { findRepos(join(dir, e.name), depth - 1, found); } catch { /* a folder we may not read */ } }
  return found;
}

async function mainLanguage(dir) {
  const size = {};
  // Partial clones do not know file sizes. There, every file counts the same.
  const list = await git(dir, 'ls-tree', '-r', '-l', 'HEAD').catch(() => git(dir, 'ls-tree', '-r', 'HEAD'));
  for (const line of list.split('\n')) {
    const m = line.match(/^\d+ blob \S+ *(\d*)\t(.*)$/);
    if (!m || /(^|\/)(node_modules|vendor|dist|build|third_party)\/|\.min\./.test(m[2])) continue;
    const lang = LANG[extname(m[2]).slice(1).toLowerCase()];
    if (lang) size[lang] = (size[lang] || 0) + Number(m[1] || 1);
  }
  return Object.entries(size).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

/** A worktree is the same repo in a second folder. The main folder stands for it, so its name, language and hide in the config count. */
async function withoutWorktrees(dirs) {
  const main = new Map(), isMain = (d) => !existsSync(join(d, '.git')) || statSync(join(d, '.git')).isDirectory();
  for (const d of dirs) {
    const key = await git(d, 'rev-parse', '--git-common-dir').then((x) => resolve(d, x.trim()), () => d);
    if (!main.has(key) || (isMain(d) && !isMain(main.get(key)))) main.set(key, d);
  }
  return [...main.values()];
}

async function readRepo(dir, year, emails) {
  const id = resolve(dir);
  const log = await git(dir, 'log', ...ALL, '--no-merges', `--since=${year - 1}-12-30`, '--format=%H%x1f%aI%x1f%aE%x1f%s');
  const commits = log.split('\n').filter(Boolean).map((l) => l.split('\x1f')).filter(([, date, mail]) => date.startsWith(`${year}-`) && emails.has(mail.toLowerCase())).map(([, date, , subject]) => ({ repo: id, date, subject }));
  if (!commits.length) return null;
  const [language, shallow, roots] = await Promise.all([mainLanguage(dir).catch(() => null), git(dir, 'rev-parse', '--is-shallow-repository'), git(dir, 'log', ...ALL, '--max-parents=0', '--format=%aI%x1f%aE')]);
  const first = roots.split('\n').filter(Boolean).map((l) => l.split('\x1f')).sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))[0];
  return { id, commits, info: { name: basename(id).replace(/\.git$/, ''), language, created: first && shallow.trim() !== 'true' && emails.has(first[1].toLowerCase()) ? first[0] : null } };
}

/** Folds the ES modules into one inline script, since a page opened from disk may not import files. */
function page(w) {
  const read = (f) => readFileSync(join(root, 'src', f), 'utf8');
  const code = ['art.js', 'types.js', 'music.js', 'share.js', 'cards.js', 'player.js'].map(read).join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const json = JSON.stringify(w).replace(/</g, '\\u003c');
  return readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<link rel="stylesheet" href="src/style.css">', () => `<style>\n${read('style.css')}</style>`)
    .replace(/<title>.*/, `<title>Commit Rewind ${w.year}</title>`).replace(/<(meta property="og:|meta name="(twitter|description)|link rel="(canonical|modulepreload)).*\n/g, '')
    .replace('<script type="module" src="src/app.js"></script>', () => `<script type="module">\n${code}\nconst w = ${json};\nplay(document.getElementById('stage'), w, { home: SITE, local: true, badge: true, note: 'Counted from local git history, merges left out.' });\n</script>`);
}

async function main() {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { year: { type: 'string' }, author: { type: 'string', multiple: true }, name: { type: 'string' }, config: { type: 'string' }, chats: { type: 'string' }, 'hide-names': { type: 'boolean' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help) return console.log(HELP);
  const now = new Date(), year = Number(o.year || defaultYear(now));
  const fromGit = (key) => run('git', ['config', key]).then((r) => r.stdout.trim(), () => '');
  const emails = new Set([...(o.author || []), await fromGit('user.email')].filter(Boolean).map((e) => e.toLowerCase()));
  if (!emails.size) throw new Error('Git does not know your email. Pass it with --author you@example.com');
  if (!(year >= 1970 && year <= now.getFullYear() && Number.isInteger(year))) throw new Error('--year has to be a year like 2025.');
  let config = {};
  if (o.config) { const text = readFileSync(o.config, 'utf8'); try { config = JSON.parse(text) || {}; } catch (e) { throw new Error(`${o.config} is not valid JSON: ${e.message}`); } }
  const sideQuests = (config.sideQuests || []).filter(Boolean).map((q) => (typeof q === 'string' ? { title: q, text: '' } : { title: String(q.title || ''), text: String(q.text || '') }));
  // Some shells hand over ~ as it is.
  const folders = (positionals.length ? positionals : ['.']).map((d) => resolve(d.replace(/^~(?=$|[\\/])/, () => homedir())));
  for (const d of folders) if (!existsSync(d)) throw new Error(`There is no folder ${d}`);

  const dirs = await withoutWorktrees([...new Set(folders.flatMap((d) => findRepos(d)))]);
  if (!dirs.length) throw new Error('No git repos found there.');
  console.log(`Reading ${dirs.length} ${dirs.length === 1 ? 'repo' : 'repos'}...`);
  const repos = [];
  for (let i = 0; i < dirs.length; i += 6) repos.push(...(await Promise.all(dirs.slice(i, i + 6).map((d) => readRepo(d, year, emails).catch((e) => (console.warn(`Skipped ${d}: ${(e.stderr || e.message).trim().split('\n')[0]}`), null))))).filter(Boolean));

  // The folders above a repo can name a client too, so they count as part of the name when names are hidden.
  const inRoot = (id) => folders.map((r) => [basename(r), relative(r, id)]).find(([, p]) => p && !p.startsWith('..'))?.join('/') || basename(id);
  const ownFor = (r) => (Object.hasOwn(config.projects || {}, r.info.name) && config.projects[r.info.name]) || {};

  // A second clone, or a rebased branch, holds the same work again. Same moment and same message is the same commit.
  const seen = new Set(), commits = [], info = {}, choices = {};
  for (const r of repos.sort((a, b) => !!ownFor(a).hide - !!ownFor(b).hide)) {
    const own = ownFor(r);
    info[r.id] = { ...r.info, path: inRoot(r.id), private: !!o['hide-names'], ...(own.language && { language: String(own.language) }) };
    choices[r.id] = { use: !own.hide, name: own.name && String(own.name) };
    for (const c of r.commits) { const key = `${c.date}\x1f${c.subject}`; if (!seen.has(key)) { seen.add(key); commits.push(c); } }
  }
  const kept = applyChoices({ commits, repoInfo: info }, choices);
  const w = buildStats(kept.commits, { year, name: String(o.name || config.name || await fromGit('user.name') || 'You'), repoInfo: kept.repoInfo, hideWords: kept.hideWords, sideQuests });
  if (!w) throw new Error(`No commits in ${year} by ${[...emails].join(', ')}. Used another email? Add it with --author.`);
  if (o.chats) { const blob = await openAsBlob(o.chats); w.chats = chatStats(await readExport(new File([blob], basename(o.chats))), year); }
  const out = resolve(o.out || `rewind-${year}.html`);
  writeFileSync(out, page(w));
  console.log(`${w.total} ${w.total === 1 ? 'commit' : 'commits'} in ${w.repos} ${w.repos === 1 ? 'repo' : 'repos'}. Open this in your browser:\n${out}`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
