// The website: reads the public commits of a username, or the repos somebody picks after signing in, and starts the show.
import { esc } from './art.js';
import { askUrl, chatQuestion, chatStats, parseAnswer, readExport, talkTopics } from './chats.js';
import { SIGN_IN } from './config.js';
import { demo } from './demo.js';
import { fetchCommits, validUser } from './github.js';
import { defaultYear, formUrl, localCommand, openedFromLink } from './links.js';
import { coverRows, play } from './player.js';
import { addPublic, applyChoices, fetchPrivate, finishSignIn, hasRepos, installUrl, isPicking, signIn, signOut, startPicking } from './private.js';
import { SITE, fmt } from './share.js';
import { buildStats } from './stats.js';

const stage = document.getElementById('stage'), $ = (s) => stage.querySelector(s);
const params = new URLSearchParams(location.search), now = new Date();
const validYear = (y) => (Number.isInteger(y) && y >= 2008 && y <= now.getFullYear() ? y : defaultYear(now));
const linked = params.get('u') || '', canSignIn = Object.values(SIGN_IN).every(Boolean);
let year = validYear(Number(params.get('year')));
let chats = null; // an opened ChatGPT or Claude export
const talks = {}; // topics somebody brought back from ChatGPT or Claude

const home = () => formUrl(location.pathname, year, now);
const explain = (e) => (e instanceof TypeError ? 'GitHub could not be reached. Check your connection.' : e.message);
const count = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

/** Puts a panel over the moving cover. */
function screen(html, cls = '') {
  stage.innerHTML = `<section class="intro on" style="--bg:#0b0b0b">${coverRows(year)}<div class="plate ${cls}">${html}</div></section>`;
}

function start(w, user) {
  const link = user ? `${SITE}?u=${user}&year=${year}` : SITE;
  const friend = !!user && openedFromLink(linked, user, history.state);
  if (user) history.replaceState({ mine: !friend }, '', `?u=${user}&year=${year}`);
  const note = !user ? 'This is a made-up person. Try it with your own username.'
    : friend ? `This was ${w.name}'s ${year}, counted from public commits on GitHub.` : 'Counted from public commits on GitHub.';
  play(stage, w, { link, note, friend, home: friend || !user ? home() : null, addPrivate: canSignIn && user && !friend ? signInNow : null });
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* no permission, or an older browser */ }
  const box = document.createElement('textarea');
  box.value = text; box.readOnly = true; box.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
  document.body.append(box); box.select(); box.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* the text can still be selected by hand */ }
  box.remove();
  return ok;
}

const commandBox = () => `<div class="cmd"><code>${esc(localCommand(year, now))}</code><button type="button" class="btn" id="copy">Copy</button></div><p class="small" id="copied" role="status"></p>`;
function wireCopy() {
  $('#copy').onclick = async () => {
    const ok = await copy(localCommand(year, now));
    if (!ok) getSelection().selectAllChildren($('.cmd code'));
    $('#copied').textContent = ok ? 'Copied. Paste it in your terminal.' : 'Copying did not work here. The command is selected, so copy it by hand.';
  };
}

const chatButton = '<div id="ai"></div><input type="file" id="chats" accept=".zip,.json" hidden>';
/** One tap opens ChatGPT or Claude with the question filled in, one more tap brings the answer back. */
function wireChats(err) {
  const box = $('#ai'), file = $('#chats'), names = ['ChatGPT', 'Claude'];
  const buttons = (note = '') => {
    box.innerHTML = `<p class="small">${Object.keys(talks).length ? 'Added. It stays on this device.' : 'Add what you talked about, if you like'}</p>
      <div class="two">${names.map((n) => `<a class="soft" target="_blank" rel="noopener" data-ask="${n}" href="${esc(askUrl(n, year))}">${n}${talks[n] ? ' ✓' : ''}</a>`).join('')}</div>${note ? `<p class="small" role="status">${esc(note)}</p>` : ''}`;
    // The link opens by itself. The question is copied too, for apps that open without it.
    box.querySelectorAll('[data-ask]').forEach((a) => (a.onclick = () => { copy(chatQuestion(year)); setTimeout(() => paste(a.dataset.ask), 300); }));
  };
  const paste = (source, byHand) => {
    err.textContent = '';
    box.innerHTML = `<p class="small"><b>Send the question in ${source}, copy the answer and come back.</b> No question there? It is copied, so just paste it.</p>
      ${byHand ? `<textarea id="answer" rows="2" aria-label="The answer from ${source}" placeholder="Paste the answer here"></textarea>` : ''}
      <button type="button" class="soft" id="paste">${byHand ? 'Add it' : 'Paste the answer'}</button>
      <p class="small"><button type="button" class="inline" id="skip">Never mind</button> or <button type="button" class="inline" id="pick">use an export file</button></p>`;
    $('#skip').onclick = () => { err.textContent = ''; buttons(); };
    $('#pick').onclick = () => file.click();
    $('#paste').onclick = async () => {
      let text = byHand && $('#answer').value;
      if (!byHand) try { text = await navigator.clipboard.readText(); } catch { paste(source, true); $('#answer').focus(); return; }
      try { talks[source] = parseAnswer(text); err.textContent = ''; buttons(); } catch (e) { if (!byHand) paste(source, true); err.textContent = e.message; }
    };
  };
  buttons();
  file.onchange = async () => {
    if (!file.files[0]) return;
    err.textContent = '';
    try {
      chats = await readExport(file.files[0]);
      const n = chatStats(chats, year)?.chats;
      buttons(n ? `Added ${count(n, 'chat')}. They stay on this device.` : `No chats from ${year} in that export.`);
    } catch (e) { chats = null; err.textContent = e.message; }
    file.value = '';
  };
}

/** Back to the first screen, without a username or a token left behind. */
function restart(tab, error) {
  signOut(); history.replaceState(null, '', home()); form({ tab, error });
}

/** Nothing public to show, which mostly means that everything is in private repos. */
function empty(user) {
  screen(`<h2>No public commits in ${year}</h2>
    <p class="small">There are no public commits by <b>${esc(user)}</b>. ${canSignIn ? 'If your work is in private repos, sign in and pick the ones to count.' : 'Private repos never show up here.'}</p>
    ${canSignIn ? '<button class="btn" id="private">Count private repos too</button>' : `<p class="small">You can still make this year on a computer, private repos included. You need git and Node 20 or newer. Change ~/code to the folder with your projects.</p>${commandBox()}`}
    <button class="link" id="back">Try another username</button>`);
  if (canSignIn) $('#private').onclick = signInNow; else wireCopy();
  $('#back').onclick = () => { restart('public'); $('#user').focus(); };
}

const PUBLIC = (user, error) => `<form><label for="user" class="small">Your GitHub username. No login needed.</label><input id="user" name="user" value="${esc(user)}" placeholder="octocat" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">
    <p class="small err" role="alert">${esc(error)}</p><button class="btn">Show my year</button></form>
    ${chatButton}<p class="small">Curious first? <a href="?demo">See a demo</a>.</p>`;
const PRIVATE = () => `<p class="small">This runs on your own computer, so your code stays there. You need git and Node 20 or newer. Change ~/code to the folder with your projects.</p>${commandBox()}
    <p class="small">It makes one page you can open or send to your phone. <a href="https://github.com/baslefeber/commit-rewind#private-repos">How it works</a></p>`;

const EXTRAS = 'commit-rewind-extras';
const keepExtras = () => { try { sessionStorage.setItem(EXTRAS, JSON.stringify({ talks, chats })); } catch { try { sessionStorage.setItem(EXTRAS, JSON.stringify({ talks })); } catch { /* storage is blocked or full */ } } };
function takeExtras() {
  try { const kept = JSON.parse(sessionStorage.getItem(EXTRAS)); sessionStorage.removeItem(EXTRAS); if (kept) { Object.assign(talks, kept.talks); chats ||= kept.chats || null; } } catch { /* nothing kept */ }
}
const signInNow = () => { keepExtras(); return signInFrom(); };
const signInFrom = () => signIn(SIGN_IN, year).catch((e) => { const err = $('.err'); if (err) err.textContent = explain(e); });
/** With the sign-in on, both ways are on one screen, the one that sees everything first. */
const BOTH = (user, error) => `<button type="button" class="btn" id="signin">Sign in with GitHub</button>
    <p class="small">Counts your private and public repos. You pick which ones, and it can only read them.</p>
    <p class="or small"><span>or only public commits, no login</span></p>
    <form><input id="user" name="user" value="${esc(user)}" placeholder="GitHub username" aria-label="Your GitHub username" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">
    <button class="soft" id="public">Show public only</button><p class="small err" role="alert">${esc(error)}</p></form>
    ${chatButton}<p class="small"><a href="?demo">See a demo</a> or <a href="https://github.com/baslefeber/commit-rewind#private-repos">run it on your computer</a></p>`;

/** The first screen. tab is public or private, for when the sign-in is off. */
function form({ tab = 'public', error = '', user = '' } = {}) {
  const theirs = validUser(user) && openedFromLink(linked, user, history.state);
  screen(`<h2 style="overflow-wrap:anywhere">${theirs ? `${esc(user)}'s` : 'Your'} ${year} in commits</h2>
    ${canSignIn ? BOTH(user, error) : `<div class="pickone" role="group" aria-label="Which commits to count">${[['public', 'Public only'], ['private', 'Private too']].map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>
    ${tab === 'public' ? PUBLIC(user, error) : PRIVATE()}`}`);
  if (canSignIn) $('#signin').onclick = signInNow;
  else $('.pickone').onclick = (e) => {
    const to = e.target.closest('button')?.dataset.tab;
    if (to && to !== tab) { form({ tab: to }); $(`[data-tab=${to}]`).focus(); }
  };
  if (!canSignIn && tab === 'private') return wireCopy();
  const err = $('.err'), btn = $('form button:not([type=button])'), label = btn.textContent, other = $('.pickone') || $('#signin');
  wireChats(err);
  const load = async (u) => {
    if (!validUser(u)) { err.textContent = 'That is not a GitHub username.'; return; }
    err.textContent = ''; btn.disabled = other.inert = true; btn.textContent = 'Counting commits...';
    try {
      const { commits, repoInfo, total, about } = await fetchCommits(u, year, (n) => (btn.textContent = `${n} commits so far...`));
      const w = buildStats(commits, { year, name: u, total, about, repoInfo });
      if (!w) return empty(u);
      const mine = !openedFromLink(linked, u, history.state);
      w.chats = chats && mine ? chatStats(chats, year) : null;
      w.talks = mine ? talkTopics(talks) : null;
      start(w, u);
    } catch (e) { btn.disabled = other.inert = false; btn.textContent = label; $('h2').textContent = `Your ${year} in commits`; err.textContent = explain(e); }
  };
  $('form').onsubmit = (e) => { e.preventDefault(); load($('#user').value.trim().replace(/^@/, '')); };
  if (user) load(user);
}

/** Signed in, but GitHub has no repos for us yet. Looks every few seconds and carries on as soon as there are some. */
function pickRepos(token, waiting) {
  screen(`<h2>Pick your repos</h2>
    <p class="small">${waiting ? 'Somebody who runs that organisation has to say yes first. You can pick other repos in the meantime.' : 'Choose all or a few on GitHub. This page carries on by itself when you are done.'}</p>
    <a class="btn" href="${esc(installUrl(SIGN_IN))}">Pick repos on GitHub</a><button class="link" id="back">Back to the start</button>`);
  const mine = $('.plate');
  let busy = false;
  const look = async () => {
    if (!mine.isConnected) return stop();
    if (busy || document.hidden) return;
    busy = true;
    try {
      if (await hasRepos(token) && mine.isConnected) { stop(); loadPrivate({ token }); }
    } catch (e) { if (mine.isConnected) { stop(); restart('private', explain(e)); } }
    busy = false;
  };
  const timer = setInterval(look, 2500), stop = () => { clearInterval(timer); removeEventListener('pageshow', look); document.removeEventListener('visibilitychange', look); };
  addEventListener('pageshow', look); document.addEventListener('visibilitychange', look);
  $('#back').onclick = () => { stop(); restart('public'); };
}

async function loadPrivate({ token, picking = false }) {
  screen('<h2>Reading your repos</h2><p class="small" id="busy" role="status">This can take a minute.</p>');
  let mine;
  try { mine = await fetchPrivate(token, year, (n) => ($('#busy').textContent = `${count(n, 'commit')} so far...`)); } catch (e) { return restart('private', explain(e)); }
  if (!mine) {
    pickRepos(token, params.get('setup_action') === 'request');
    // The first time, go straight to GitHub's list of repos. Whoever comes back without picking stays on this screen.
    if (!picking && !params.has('setup_action')) { startPicking(); location.assign(installUrl(SIGN_IN)); }
    return;
  }
  signOut(); takeExtras(); // the token is not needed any more
  $('#busy').textContent = 'Adding your public commits...';
  const pub = await fetchCommits(mine.user, year).catch(() => null);
  const data = addPublic(mine, pub, year);
  const notes = [
    mine.skipped.length && `${count(mine.skipped.length, 'repo')} could not be read.`,
    !pub && 'Your public commits could not be read just now, so only the repos you picked are here.',
    pub?.total && 'GitHub only hands out your latest 1,000 public commits.',
  ].filter(Boolean);
  story(mine.user, data, notes.join(' '));
}

const realName = (r) => r.split('/').pop();

/** The whole year with every project by its real name. What others get to see is decided on the last slide. */
function story(user, data, note) {
  const total = {};
  data.commits.forEach((c) => (total[c.repo] = (total[c.repo] || 0) + 1));
  const repos = Object.keys(total).sort((a, b) => total[b] - total[a] || a.localeCompare(b));
  if (!repos.length) {
    screen(`<h2>No commits in ${year}</h2><p class="small">There are none by <b>${esc(user)}</b> in the repos you picked, and no public ones. ${esc(note)}</p><p class="small"><a href="${esc(installUrl(SIGN_IN))}">Pick other repos</a> on GitHub, or go back.</p><button class="link" id="back">Back to the start</button>`);
    $('#back').onclick = () => restart('public');
    return;
  }
  const isPrivate = (r) => !!data.repoInfo[r]?.private;
  let signed = true; // the username is on the cards until somebody takes it off
  const make = (choices) => {
    const kept = applyChoices(data, choices), w = buildStats(kept.commits, { year, name: user, repoInfo: kept.repoInfo, hideWords: kept.hideWords });
    w.chats = chats && chatStats(chats, year, kept.hideWords);
    w.talks = talkTopics(talks, kept.hideWords);
    w.unsigned = !signed;
    return w;
  };
  const choices = Object.fromEntries(repos.map((r) => [r, { use: true, name: realName(r) }]));
  const some = repos.some(isPrivate) && !repos.every(isPrivate);
  const open = some ? make(Object.fromEntries(repos.map((r) => [r, { use: !isPrivate(r), name: realName(r) }]))) : null, whole = make(choices);
  // The link is the plain site: nobody else can open this story.
  play(stage, whole, { link: SITE, friend: false, home: null, note: `Tap Choose to leave out projects or your username.${note ? ` ${note}` : ''}`, named: { project: 'This card shows a real project name. Tap Choose to hide it.', word: 'This word may come from a private project name. Tap Choose to hide that name.' }, open,
    choose: (box, done) => chooser(box, { repos, total, data, choices, isPrivate, user, signed }, (name) => { signed = name; for (const w of [whole, open]) if (w) w.unsigned = !name; done(make(choices)); }) });
}

/** The list on the last slide: leave a project out, rename it or hide its name. It changes choices when Done is tapped. */
function chooser(box, { repos, total, data, choices, isPrivate, user, signed }, done) {
  const hiddenOnes = repos.filter(isPrivate);
  box.innerHTML = `<div class="plate tall" role="dialog" aria-label="Choose what to share"><div><h2>What to share</h2><p class="small">Untick a project to leave it out, or hide its name.</p></div>
    ${hiddenOnes.length ? '<button type="button" class="soft" id="all"></button>' : ''}
    <ul class="repos">${repos.map((r, i) => `<li data-i="${i}"><input type="checkbox" ${choices[r].use ? 'checked' : ''} aria-label="Count ${esc(r)}"><input class="name" type="text" maxlength="40" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Name on your cards for ${esc(r)}" value="${esc(choices[r].name)}">${isPrivate(r) ? '<button type="button" class="soft one"></button>' : ''}
      <small><span class="cut">${esc(r)}</span><span>${count(total[r], 'commit')}${isPrivate(r) ? ', private' : ''}</span></small></li>`).join('')}</ul>
    <label class="small sign"><input type="checkbox" id="sign" ${signed ? 'checked' : ''}><span class="cut">Show my username, ${esc(user)}</span></label>
    <button type="button" class="btn" id="done">Done</button><button type="button" class="link" id="cancel">Cancel</button></div>`;
  const find = (q) => box.querySelector(q);
  const rows = [...box.querySelectorAll('.repos li')].map((li, i) => ({ li, repo: repos[i], use: li.querySelector('[type=checkbox]'), name: li.querySelector('.name'), one: li.querySelector('.one') }));
  const secret = rows.filter((r) => r.one), picked = () => Object.fromEntries(rows.map((r) => [r.repo, { use: r.use.checked, name: r.name.value }]));
  const refresh = () => {
    const { repoInfo } = applyChoices(data, picked());
    for (const r of rows) {
      r.li.classList.toggle('off', !r.use.checked); r.name.disabled = !r.use.checked;
      r.name.placeholder = r.use.checked ? repoInfo[r.repo].name : 'Left out';
      if (r.one) { r.one.textContent = r.name.value.trim() ? 'Hide' : 'Show'; r.one.disabled = !r.use.checked; r.one.setAttribute('aria-label', `${r.one.textContent} the name of ${r.repo}`); }
    }
    if (secret.length) find('#all').textContent = secret.every((r) => !r.name.value.trim()) ? 'Show all names' : 'Hide all private names';
    find('#done').disabled = !rows.some((r) => r.use.checked);
  };
  find('.repos').oninput = refresh;
  find('.repos').onclick = (e) => {
    const r = rows.find((x) => x.one && x.one === e.target.closest('button'));
    if (r) { r.name.value = r.name.value.trim() ? '' : realName(r.repo); refresh(); }
  };
  if (secret.length) find('#all').onclick = () => {
    const show = secret.every((r) => !r.name.value.trim());
    secret.forEach((r) => (r.name.value = show ? realName(r.repo) : ''));
    refresh();
  };
  const close = () => (box.innerHTML = '');
  find('#cancel').onclick = close;
  find('#done').onclick = () => { const name = find('#sign').checked; Object.assign(choices, picked()); close(); done(name); };
  refresh(); find('#done').focus({ preventScroll: true });
}

async function comeBack() {
  const back = ['code', 'error', 'setup_action'].some((k) => params.has(k)) || (isPicking() && !linked);
  if (!canSignIn || !back) { if (canSignIn) signOut(); return false; }
  // The code and state leave the address bar before anything else happens.
  history.replaceState(null, '', location.pathname);
  screen('<h2>Signing you in</h2><p class="small" role="status">One moment.</p>');
  try {
    const session = await finishSignIn(SIGN_IN, params);
    // Repos were picked in another tab, or changed later. GitHub knows this person by now, so this goes by without a question.
    if (!session && params.has('setup_action')) { await signIn(SIGN_IN, year); return true; }
    if (!session) { restart('private', 'That sign-in was not started here. Try again.'); return true; }
    year = validYear(session.year);
    await loadPrivate(session);
  } catch (e) { restart('private', explain(e)); }
  return true;
}

if (params.has('demo')) { signOut(); start(demo(year)); }
else if (!await comeBack()) form({ user: linked });
