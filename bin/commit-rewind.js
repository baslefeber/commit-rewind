#!/usr/bin/env node
// Reads your local git repos and writes one HTML file. Your commits stay on your computer. The file loads its font from Google.
import { execFile } from 'node:child_process';
import { existsSync, lstatSync, openAsBlob, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { chatStats, readExport } from '../src/chats.js';
import { defaultYear } from '../src/links.js';
import { applyChoices, withoutTools } from '../src/private.js';
import { buildStats } from '../src/stats.js';
import { coAuthors, isApp, loginIn, toolOf } from '../src/tools.js';

const run = promisify(execFile), root = join(dirname(fileURLToPath(import.meta.url)), '..');
// A repo can bring its own git settings, and this one would start a program from there.
const git = async (dir, ...args) => (await run('git', ['-c', 'log.showSignature=false', '-C', dir, ...args], { maxBuffer: 1 << 30, env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' } })).stdout;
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
  --skip-ai         leave out what AI tools like Claude or Cursor committed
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

const lines = (text) => text.split('\n').filter(Boolean).map((l) => l.split('\x1f'));
/** The people who committed here, as { you: how many commits, others: { address: how many } }. Tools and apps are not people, and your own name with another email is still you. */
async function peopleOf(dir, isYou) {
  let you = 0; const others = {};
  for (const [name, email] of lines(await git(dir, 'log', ...ALL, '--no-merges', '--format=%aN%x1f%aE'))) if (isYou({ name, email })) you++; else if (!isApp({ name, email }) && !toolOf({ name, email })) others[email] = (others[email] || 0) + 1;
  return { you, others };
}

/**
 * Your commits, and those of AI tools. In your own repo that is all of them, apart from the ones that name somebody else and not you. Elsewhere only the ones
 * with you as co-author or committer. A repo is yours when you made more than half of the commits by people, or when the config says so with mine.
 * lost says how many commits by tools were left out, and why.
 */
async function readRepo(dir, year, emails, me, mine) {
  const id = resolve(dir), name = basename(id).replace(/\.git$/, ''), isYou = (p) => emails.has(p.email.toLowerCase()) || (!!me && p.name.toLowerCase() === me.toLowerCase());
  const log = await git(dir, 'log', ...ALL, '--no-merges', `--since=${year - 1}-12-30`, '--format=%H%x1f%aI%x1f%aN%x1f%aE%x1f%cN%x1f%cE%x1f%(trailers:key=Co-authored-by,unfold,separator=%x1e)%x1f%s');
  const found = lines(log).filter(([, date]) => date.startsWith(`${year}-`)).flatMap(([, date, author, email, by, committer, trailers, subject]) => {
    const commit = { repo: id, date, subject }, others = coAuthors((trailers || '').replaceAll('\x1e', '\n'));
    if (emails.has(email.toLowerCase())) { const helper = others.map(toolOf).find(Boolean); return [{ ...commit, ...(helper && { with: helper }) }]; }
    const tool = toolOf({ name: author, email }), last = { name: by, email: committer }, people = [...others, last].filter((p) => !toolOf(p) && !isApp(p));
    // A co-author with an ordinary address can be you with another email. One from GitHub, or whoever committed it, is somebody.
    return tool ? [{ ...commit, by: tool, sure: people.some(isYou), other: people.some((p) => p === last || loginIn(p.email)) }] : [];
  });
  const shallow = (await git(dir, 'rev-parse', '--is-shallow-repository')).trim() === 'true';
  let people; const who = async () => (people ||= await peopleOf(dir, isYou)), sum = (o) => Object.values(o).reduce((n, x) => n + x, 0);
  const yours = async () => mine || (!shallow && (await who()).you > sum(people.others));
  const own = found.some((c) => c.by && !c.sure && !c.other) && await yours(), commits = found.filter((c) => !c.by || c.sure || (own && !c.other)).map(({ sure, other, ...c }) => c);
  const left = own ? 0 : found.filter((c) => c.by && !c.sure && !c.other).length, top = left && Object.entries((await who()).others).sort((a, b) => b[1] - a[1])[0];
  const lost = left ? { name, left, you: people.you, shallow, top: top?.[0] } : null;
  if (!commits.length) return { lost };
  const [language, roots] = await Promise.all([mainLanguage(dir).catch(() => null), git(dir, 'log', ...ALL, '--max-parents=0', '--format=%aI%x1f%aE%x1f%aN')]);
  const first = roots.split('\n').filter(Boolean).map((l) => l.split('\x1f')).sort((a, b) => Date.parse(a[0]) - Date.parse(b[0]))[0];
  return { id, commits, lost, info: { name, language, created: first && !shallow && (emails.has(first[1].toLowerCase()) || (toolOf({ name: first[2], email: first[1] }) && await yours())) ? first[0] : null } };
}

/** Folds the ES modules into one inline script, since a page opened from disk may not import files. */
function page(w) {
  const read = (f) => readFileSync(join(root, 'src', f), 'utf8');
  const code = ['art.js', 'types.js', 'pairs.js', 'music.js', 'share.js', 'cards.js', 'player.js'].map(read).join('\n').replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const json = JSON.stringify(w).replace(/</g, '\\u003c');
  return readFileSync(join(root, 'index.html'), 'utf8')
    .replace(/<link rel="stylesheet" href="src\/style\.css[^>]*>/, () => `<style>\n${read('style.css')}</style>`)
    .replace(/<title>.*/, `<title>Commit Rewind ${w.year}</title>`).replace(/<(meta property="og:|meta name="(twitter|description)|link rel="(canonical|modulepreload)).*\n/g, '')
    .replace(/<!-- npm run pages.*\n/, '').replace(/<script (id="heal"|type="importmap").*\n/g, '').replace(/<script type="module" src="src\/app\.js[^>]*><\/script>/, () => `<script type="module">\n${code}\nconst w = ${json};\nplay(document.getElementById('stage'), w, { home: SITE, local: true, badge: true, note: 'Counted from local git history, merges left out.' });\n</script>`);
}

/** Text from a repo for in a terminal, without the codes that a terminal acts on. */
const plain = (text) => String(text).replace(/\p{C}/gu, '');

/** Says which commits by AI tools are not in the year, and what to do when they should be. */
function leftOut(lost) {
  const some = (n) => `${n} ${n === 1 ? 'commit' : 'commits'} by AI tools`, strange = lost.filter((r) => !r.you);
  for (const r of lost.filter((x) => x.you)) console.warn(`Left out ${some(r.left)} in ${plain(r.name)}. ${r.shallow ? 'It is a shallow clone, so nobody can tell whose repo it is. Run git fetch --unshallow there.'
    : `Other people made at least as many commits there as you. ${/^[\w.+@-]+$/.test(r.top) ? `If ${r.top} is you too, add --author ${r.top}` : 'If one of them is you too, add that address with --author.'}`}`);
  if (strange.length) console.warn(`Left out ${some(strange.reduce((n, r) => n + r.left, 0))} in ${strange.length === 1 ? plain(strange[0].name) : `${strange.length} repos (${strange.slice(0, 5).map((r) => plain(r.name)).join(', ')}${strange.length > 5 ? ' and more' : ''})`}, because you have no commits of your own there. Is it yours? Put "mine": true for it in the config, see the readme.`);
}

async function main() {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { year: { type: 'string' }, author: { type: 'string', multiple: true }, name: { type: 'string' }, config: { type: 'string' }, chats: { type: 'string' }, 'hide-names': { type: 'boolean' }, 'skip-ai': { type: 'boolean' }, out: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help) return console.log(HELP);
  const now = new Date(), year = Number(o.year || defaultYear(now));
  const fromGit = (key) => run('git', ['config', key]).then((r) => r.stdout.trim(), () => '');
  const emails = new Set([...(o.author || []), await fromGit('user.email')].filter(Boolean).map((e) => e.toLowerCase()));
  if (!emails.size) throw new Error('Git does not know your email. Pass it with --author you@example.com');
  if (!(year >= 1970 && year <= now.getFullYear() && Number.isInteger(year))) throw new Error('--year has to be a year like 2025.');
  let config = {};
  if (o.config) { const text = readFileSync(o.config, 'utf8'); try { config = JSON.parse(text) || {}; } catch (e) { throw new Error(`${o.config} is not valid JSON: ${e.message}`); } }
  const configFor = (name) => (Object.hasOwn(config.projects || {}, name) && config.projects[name]) || {};
  const sideQuests = (config.sideQuests || []).filter(Boolean).map((q) => (typeof q === 'string' ? { title: q, text: '' } : { title: String(q.title || ''), text: String(q.text || '') }));
  // Some shells hand over ~ as it is.
  const folders = (positionals.length ? positionals : ['.']).map((d) => resolve(d.replace(/^~(?=$|[\\/])/, () => homedir())));
  for (const d of folders) if (!existsSync(d)) throw new Error(`There is no folder ${d}`);

  const dirs = await withoutWorktrees([...new Set(folders.flatMap((d) => findRepos(d)))]);
  if (!dirs.length) throw new Error('No git repos found there.');
  console.log(`Reading ${dirs.length} ${dirs.length === 1 ? 'repo' : 'repos'}...`);
  const read = [], me = await fromGit('user.name'), asMine = (d) => !!configFor(basename(d).replace(/\.git$/, '')).mine;
  for (let i = 0; i < dirs.length; i += 6) read.push(...(await Promise.all(dirs.slice(i, i + 6).map((d) => readRepo(d, year, emails, me, asMine(d)).catch((e) => (console.warn(`Skipped ${d}: ${(e.stderr || e.message).trim().split('\n')[0]}`), null))))).filter(Boolean));

  const repos = read.filter((r) => r.commits), lost = o['skip-ai'] ? [] : read.map((r) => r.lost).filter(Boolean);
  // The folders above a repo can name a client too, so they count as part of the name when names are hidden.
  const inRoot = (id) => folders.map((r) => [basename(r), relative(r, id)]).find(([, p]) => p && !p.startsWith('..'))?.join('/') || basename(id);
  const ownFor = (r) => configFor(r.info.name);

  // A second clone, or a rebased branch, holds the same work again. Same moment and same message is the same commit.
  const seen = new Set(), commits = [], info = {}, choices = {};
  for (const r of repos.sort((a, b) => !!ownFor(a).hide - !!ownFor(b).hide)) {
    const own = ownFor(r);
    info[r.id] = { ...r.info, path: inRoot(r.id), private: !!o['hide-names'], ...(own.language && { language: String(own.language) }) };
    choices[r.id] = { use: !own.hide, name: own.name && String(own.name) };
    for (const c of r.commits) { const key = `${c.date}\x1f${c.subject}`; if (!seen.has(key)) { seen.add(key); commits.push(c); } }
  }
  const kept = applyChoices((o['skip-ai'] ? withoutTools : (x) => x)({ commits, repoInfo: info }), choices);
  const w = buildStats(kept.commits, { year, name: String(o.name || config.name || me || 'You'), repoInfo: kept.repoInfo, hideWords: kept.hideWords, sideQuests });
  leftOut(lost);
  if (!w) throw new Error(`No commits in ${year} by ${[...emails].join(', ')}. Used another email? Add it with --author.`);
  if (o.chats) { const blob = await openAsBlob(o.chats); w.chats = chatStats(await readExport(new File([blob], basename(o.chats))), year); }
  const out = resolve(o.out || `rewind-${year}.html`);
  if (!o.out && lstatSync(out, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${out} is a link to another file. Remove it, or choose a file with --out.`);
  writeFileSync(out, page(w));
  console.log(`${w.total} ${w.total === 1 ? 'commit' : 'commits'} in ${w.repos} ${w.repos === 1 ? 'repo' : 'repos'}${w.typed ? `, ${w.typed} of them by AI tools` : ''}. Open this in your browser:\n${out}`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
