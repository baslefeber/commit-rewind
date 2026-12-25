// The website: reads the public commits of a username, or the repos somebody picks after signing in, and starts the show.
import { esc } from './art.js';
import { askUrl, chatQuestion, chatStats, parseAnswer, readExport, talkTopics } from './chats.js';
import { DESIGNS, drawCard } from './cards.js';
import { SIGN_IN } from './config.js';
import { demo } from './demo.js';
import { fetchCommits } from './github.js';
import { defaultYear, formUrl, friendFrom, friendQuery, inAppHint, localCommand, nameFirstUrl, openedFromLink, readUser } from './links.js';
import { coverRows, play } from './player.js';
import { tally } from './count.js';
import { addPublic, applyChoices, fetchPrivate, finishSignIn, firstChoices, forgetYear, hasRepos, hideNames, installUrl, isPicking, keepYear, keptYear, nameWords, signIn, signOut, startAgain, startPicking, startedHere, withoutTools } from './private.js';
import { copyText, fmt, openSheet } from './share.js';
import { buildStats } from './stats.js';
import { TYPE_ART } from './types.js';

const stage = document.getElementById('stage'), $ = (s) => stage.querySelector(s);
const params = new URLSearchParams(location.search), now = new Date();
const validYear = (y) => (Number.isInteger(y) && y >= 2008 && y <= now.getFullYear() ? y : defaultYear(now));
const linked = params.get('u') || '', canSignIn = Object.values(SIGN_IN).every(Boolean);
const told = Object.keys(TYPE_ART).find((t) => t === params.get('type')); // the builder type of a friend, from the link
let year = validYear(Number(params.get('year')));
let chats = null; // the counts from a ChatGPT or Claude export
const talks = {}; // topics somebody brought back from ChatGPT or Claude
let from = ''; // whose public year was on screen before the sign-in

// Who sent this visitor here. It stays in the tab, so it is still there after the trip to GitHub and after a reload.
const FRIEND = 'commit-rewind-friend';
let sender = friendFrom(params);
try { if (sender) sessionStorage.setItem(FRIEND, friendQuery(sender)); else sender = friendFrom(new URLSearchParams(sessionStorage.getItem(FRIEND) || '')); } catch { /* storage is blocked, so it lasts until a reload */ }
/** The friend for the pair card, but not when somebody opened a link of their own. */
const pairFor = (user) => (sender?.name.toLowerCase() === user.toLowerCase() ? null : sender);

const home = () => formUrl(location.pathname, year, now), makeYours = (type, name) => nameFirstUrl(location.pathname, year, now, type && { type, name });
const explain = (e) => (e instanceof TypeError ? 'Something went wrong here. Try again.' : e.message);
const count = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

/** Tells a screen reader that there is something new. The first screen of a visit is read from the top by itself. */
let shown = false;
function announce() {
  const title = $('.plate :is(h1,h2)');
  if (shown) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  shown = true;
}

/** Puts a panel over the moving cover. */
function screen(html) {
  stage.innerHTML = `<section class="intro on" style="--bg:#0b0b0b">${coverRows(year)}<div class="plate">${html}</div></section>`;
  announce();
}

/** The same with a line that can change, for while GitHub is answering. */
function waiting(title, line) {
  screen(`<h2>${esc(title)}</h2><p class="small" id="busy" role="status">${esc(line)}</p>`);
  const busy = $('#busy');
  return (text) => (busy.textContent = text);
}

/** Somebody saw their own year to the end. */
const finished = (w) => { tally('story'); if (w.pair) tally('story_friend'); };

function start(w, user, extra) {
  const friend = !!user && openedFromLink(linked, user, history.state);
  if (user) history.replaceState({ ...history.state, mine: !friend }, '', `?u=${user}&year=${year}${friend && told ? `&type=${encodeURIComponent(told)}` : ''}`);
  if (!friend) from = user || '';
  const note = !user ? 'This is a made-up person. Try it with your own year.' : friend ? `${told && told !== w.type.name ? `The link said ${told}, but the numbers now say` : `${user.length > 24 ? 'This' : user} was`} ${w.type.name}. Make yours and see what you two are.`
    : ['Public commits only, merges left out.', extra].filter(Boolean).join(' ');
  const { go, count: slides } = play(stage, w, { tally, end: () => { history.replaceState({ ...history.state, end: true }, ''); if (user && !friend) finished(w); }, byName: !!user, badge: !!user && !friend, note, friend, home: friend ? makeYours(w.type.name, user) : user ? null : makeYours(), addPrivate: canSignIn && user && !friend ? signInNow : null });
  if (history.state?.end) go(slides - 1); else announce(); // back from another app, so go on with the cards
}

const commandBox = () => `<div class="cmd"><code>${esc(localCommand(year, now))}</code><button type="button" class="btn" id="copy">Copy</button></div><p class="small" id="copied" role="status"></p>`;
function wireCopy() {
  $('#copy').onclick = async () => {
    const ok = await copyText(localCommand(year, now));
    if (!ok) getSelection().selectAllChildren($('.cmd code'));
    $('#copied').textContent = ok ? 'Copied. Paste it in your terminal.' : 'Copying did not work here. The command is selected, so copy it by hand.';
  };
}

const chatButton = '<div id="ai"><p class="small"><button type="button" class="inline" id="more">Add what you asked ChatGPT or Claude</button></p></div><input type="file" id="chats" accept=".zip,.json" hidden>';
/** One tap opens ChatGPT or Claude with the question filled in, one more tap brings the answer back. */
function wireChats(err) {
  const box = $('#ai'), file = $('#chats'), names = ['ChatGPT', 'Claude'];
  const buttons = (note = '') => {
    box.innerHTML = `<p class="small">${Object.keys(talks).length ? 'Added. It stays on this device.' : 'For one extra slide. You send a question there and paste the answer back here. We never see your chats.'}</p>
      <div class="two">${names.map((n) => `<a class="soft" target="_blank" rel="noopener" data-ask="${n}" href="${esc(askUrl(n, year))}">${n}${talks[n] ? ' ✓' : ''}</a>`).join('')}</div>${note ? `<p class="small" role="status">${esc(note)}</p>` : ''}`;
    // The link opens by itself. The question is copied too, for apps that open without it.
    box.querySelectorAll('[data-ask]').forEach((a) => (a.onclick = () => { copyText(chatQuestion(year)); setTimeout(() => paste(a.dataset.ask), 300); }));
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
  if (chats || Object.keys(talks).length) buttons(); else $('#more').onclick = () => { buttons(); box.querySelector('a').focus({ preventScroll: true }); };
  file.onchange = async () => {
    if (!file.files[0]) return;
    err.textContent = '';
    try {
      chats = chatStats(await readExport(file.files[0]), year);
      buttons(chats ? `Added ${count(chats.chats, 'chat')}. They stay on this device.` : `No chats from ${year} in that export.`);
    } catch (e) { chats = null; err.textContent = e.message; }
    file.value = '';
  };
}

/** Back to the first screen, without a username or a token left behind. */
function restart(tab, error) {
  takeExtras(); signOut(); forgetYear(); history.replaceState(null, '', home()); form({ tab, error, user: error ? from : '' });
}
/** The same, and what came from ChatGPT or Claude goes too. */
function forget() {
  for (const k of Object.keys(talks)) delete talks[k];
  chats = sender = null; from = ''; try { sessionStorage.removeItem(FRIEND); } catch { /* nothing kept */ } forgetYear(); restart('public');
}

/** Nothing public to show, which mostly means that everything is in private repos. */
function empty(user, mine) {
  if (!mine) return nothing(`${user} has no public commits in ${year}.`);
  from = user;
  screen(`<h2>No public commits in ${year}</h2>
    <p class="small">There are no public commits by <b>${esc(user)}</b>. ${canSignIn ? 'If your work is in private repos, sign in and pick the ones to count.' : 'Private repos never show up here.'}</p>
    ${canSignIn ? '<button class="btn" id="private">Count private repos too</button>' : `<p class="small">You can still make this year on a computer, private repos included. You need git and Node 20 or newer. Change ~/code to the folder with your projects.</p>${commandBox()}`}
    <button class="link" id="back">Try another username</button>`);
  if (canSignIn) $('#private').onclick = signInNow; else wireCopy();
  $('#back').onclick = () => { restart('public'); $('#user').focus(); };
}

/** A friend's link that shows no year. The buttons are for the visitor. */
function nothing(text, again, title = 'No story here') {
  screen(`<h2>${title}</h2><p class="small" id="why" role="status" style="overflow-wrap:anywhere">${esc(text)}</p><a class="btn" href="${esc(makeYours(told, linked))}">Make yours</a>${again ? '<button class="link" id="again">Try again</button>' : ''}`);
  if (again) $('#again').onclick = again;
}

const PRIVATE = () => `<p class="small">This runs on your own computer, so your code stays there. You need git and Node 20 or newer. Change ~/code to the folder with your projects.</p>${commandBox()}
    <p class="small">It makes one page you can open or send to your phone. <a href="https://github.com/baslefeber/commit-rewind#private-repos">How it works</a></p>`;

const EXTRAS = 'commit-rewind-extras';
const keepExtras = () => { try { sessionStorage.setItem(EXTRAS, JSON.stringify({ talks, chats, from })); } catch { /* storage is blocked */ } };
function takeExtras() {
  try { const kept = JSON.parse(sessionStorage.getItem(EXTRAS)); sessionStorage.removeItem(EXTRAS); if (kept) { Object.assign(talks, kept.talks); chats ||= kept.chats || null; from = kept.from || ''; } } catch { /* nothing kept */ }
}
const signInNow = () => { keepExtras(); return signInFrom(); };
const signInFrom = () => signIn(SIGN_IN, year).catch((e) => { const err = $('.err'); if (err) err.textContent = explain(e); });
const INPUT = (user, label) => `<input id="user" name="user" value="${esc(user)}" placeholder="GitHub username"${label ? ' aria-label="Your GitHub username"' : ''} autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">`;
const PUBLIC = (user, error) => `<form><label for="user" class="small">Your GitHub username. No login needed.</label>${INPUT(user)}
    <p class="small err" role="alert">${esc(error)}</p><button class="btn">Show my year</button></form>${chatButton}`;
/** With the sign-in on, both ways are on one screen, the one that sees everything first. With ?public in the address the username comes first. */
const SIGN = (look) => `<button type="button" class="${look}" id="signin">Sign in with GitHub</button>
    <p class="small">Free. GitHub asks you to sign in, and then which repos to count, private ones too. It can only read.</p>
    <details class="small"><summary>What we read, and what GitHub says</summary><p>We read dates, commit messages and project names. The permission on GitHub covers your code too, but this page never asks for it. We do count how many people visit, finish and share, as totals per day, without anything about you. A commit is one saved change. The ones that AI tools like Claude or Lovable made for you count too. It all goes from GitHub to this tab. It is gone when you close the tab, unless your browser reopens it within two hours. GitHub may say that the app can act on your behalf. That is its standard text for apps like this. All this one can do is read.</p></details>`;
const NAME = (user, error, look) => `<form class="one">${INPUT(user, true)}<button class="${look}" id="public">Show</button><p class="small err" role="alert">${esc(error)}</p></form>`;
const BOTH = (user, error) => `${params.has('public') ? `<p class="small">Type your GitHub username. No login needed.</p>${NAME(user, error, 'btn')}<p class="or small"><span>or count private repos too</span></p>${SIGN('soft pill')}`
    : `${SIGN('btn')}<p class="or small"><span>or only public commits, no login</span></p>${NAME(user, error, 'soft')}`}
    ${chatButton}<p class="small mouse"><a href="https://github.com/baslefeber/commit-rewind#private-repos">Run it on your computer</a> instead</p>`;

/** The first card of the demo, so people see what they get. It is drawn when the screen is already there. */
let sample;
async function peek() {
  const box = $('.peek');
  try { sample ||= await drawCard(DESIGNS[0], 0, demo(year), false, 0.3); box.prepend(sample); } catch { /* the link still works without the picture */ }
}

/** The first screen. tab is public or private, for when the sign-in is off. */
function form({ tab = 'public', error = '', user = '' } = {}) {
  const hint = inAppHint(navigator.userAgent, !!navigator.share);
  screen(`<div class="hello"><div><h1>Your ${year} in commits</h1><p>${sender ? `${sender.name && sender.name.length < 25 ? esc(sender.name) : 'Your friend'} is ${sender.type}. Make yours and see what you two are.` : 'What you built, as a story to tap through and share.'}</p></div><a class="peek" href="?demo"><span>See a demo</span></a></div>
    ${hint ? `<p class="small">${hint}</p>` : ''}${canSignIn ? BOTH(user, error) : `<div class="pickone" role="group" aria-label="Which commits to count">${[['public', 'Public only'], ['private', 'Private too']].map(([k, t]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${t}</button>`).join('')}</div>
    ${tab === 'public' ? PUBLIC(user, error) : PRIVATE()}`}`);
  setTimeout(peek, 50);
  if (canSignIn) $('#signin').onclick = signInNow;
  else $('.pickone').onclick = (e) => {
    const to = e.target.closest('button')?.dataset.tab;
    if (to && to !== tab) { form({ tab: to }); $(`[data-tab=${to}]`).focus(); }
  };
  if (!canSignIn && tab === 'private') return wireCopy();
  const err = $('.err');
  wireChats(err);
  $('form').onsubmit = (e) => { e.preventDefault(); const typed = readUser($('#user').value); if (typed.error) err.textContent = typed.error; else load(typed.user); };
}

/** When GitHub wants a break, the line on the screen says so for as long as it takes. It does not try again by itself, because everybody on the same network would do that at the same moment. */
const LIMIT = ` It only answers a few questions a minute, for everybody on your network together.${canSignIn ? ' Signing in has its own limit.' : ''}`;
function whenOver(line, e) {
  const text = line.textContent;
  setTimeout(() => { if (line.isConnected && line.textContent === text) line.textContent = 'The wait is over. You can try again now.'; }, e.wait * 1000);
}

/** Reads somebody's public commits and starts the story. */
async function load(user) {
  const mine = !openedFromLink(linked, user, history.state), say = waiting(mine ? 'Counting your commits' : `Counting ${user}'s commits`, 'Asking GitHub...');
  try {
    const { commits, note, ...rest } = await fetchCommits(user, year, (n) => say(`${fmt(n)} commits so far...`), mine);
    const w = buildStats(commits, { year, name: user, ...rest, told });
    if (!w) return empty(user, mine);
    w.chats = mine ? chats : null;
    w.talks = mine ? talkTopics(talks) : null;
    w.pair = mine ? pairFor(user) : null;
    start(w, user, note);
  } catch (e) {
    const unknown = e.status === 404 || e.status === 422, text = explain(e) + (e.wait ? LIMIT : '');
    if (mine) form({ user, error: text });
    else if (unknown) nothing(`GitHub does not know ${user}, or the profile is private.`, () => load(user));
    else nothing(text, () => load(user), e.wait ? 'GitHub needs a break' : 'That did not work');
    if (e.wait) whenOver($(mine ? '.err' : '#why'), e);
  }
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

async function loadPrivate({ token, picking = false }, before) {
  const say = waiting(before ? 'Reading the rest' : 'Reading your repos', 'This can take a minute.');
  let mine;
  try { mine = await fetchPrivate(token, year, (n) => say(`${count(n, 'commit')} so far...`), before); } catch (e) {
    // The sign-in is still good, unless GitHub says that it is not.
    if (e.status === 401) restart('private', explain(e)); else stoppedAt(token, before, explain(e));
    return;
  }
  if (!mine) {
    pickRepos(token, params.get('setup_action') === 'request');
    // The first time, go straight to GitHub's list of repos. Whoever comes back without picking stays on this screen.
    if (!picking && !params.has('setup_action')) { startPicking(); location.assign(installUrl(SIGN_IN)); }
    return;
  }
  if (mine.left.length) stoppedAt(token, mine, mine.stopped.message); else await addUp(mine);
}

/** GitHub did not hand out everything. The token stays until the person says how to go on. */
function stoppedAt(token, mine, message) {
  const read = mine ? mine.repos - mine.left.length : 0;
  screen(`<h2>${read ? `GitHub stopped at ${read} of ${mine.repos} repos` : 'GitHub did not answer'}</h2><p class="small">${esc(message)}</p>
    <button class="btn" id="retry">${read ? 'Try the rest again' : 'Try again'}</button>${read ? '<button class="soft pill" id="on">Go on with these</button>' : ''}<button class="link" id="back">Back to the start</button>`);
  $('#retry').onclick = () => loadPrivate({ token }, mine);
  if (read) $('#on').onclick = () => addUp(mine);
  $('#back').onclick = () => restart('public');
}

async function addUp(mine) {
  signOut(); takeExtras(); // the token is not needed any more
  waiting('Reading your repos', 'Adding your public commits...');
  const pub = await fetchCommits(mine.user, year).catch(() => null), data = addPublic(mine, pub, year);
  const notes = [
    mine.skipped.length && `${count(mine.skipped.length, 'repo')} could not be read.`,
    !pub && 'Your public commits could not be read just now, so only the repos you picked are here.',
    // What is missing by tools is only in repos that were not picked, and a reload does not ask GitHub again here.
    pub?.onlyTools ? '' : pub?.note?.replace(/ Reload this page.*/, '') || (data.recent && `GitHub only hands out your latest ${fmt(data.recent)} public commits.`),
  ].filter(Boolean);
  // Whoever only added repos keeps the names as they were.
  const before = keptYear(), same = before?.user === mine.user && before.year === year;
  story({ ...(same && { choices: before.choices, words: before.words, signed: before.signed, shown: before.shown, tools: before.tools }), user: mine.user, data: { ...data, unnamed: mine.unnamed }, note: notes.join(' ') });
}

/** The whole year with every project by its real name. What others get to see is decided on the last slide. kept is what a reload brings back. */
function story(kept) {
  const { user, data, note } = kept, total = {}, hand = {};
  data.commits.forEach((c) => (total[c.repo] = (total[c.repo] || 0) + 1));
  const repos = Object.keys(total).sort((a, b) => total[b] - total[a] || a.localeCompare(b));
  if (!repos.length) {
    screen(`<h2>No commits in ${year}</h2><p class="small">There are none by <b>${esc(user)}</b> in the repos you picked, and no public ones. ${data.unnamed ? `There ${data.unnamed === 1 ? 'is one commit' : `are ${count(data.unnamed, 'commit')}`} by AI tools, but without your name on ${data.unnamed === 1 ? 'it' : 'them'}, so we cannot tell if ${data.unnamed === 1 ? 'it is' : 'they are'} yours.` : ''} ${esc(note)}</p><p class="small"><a href="${esc(installUrl(SIGN_IN))}">Pick other repos</a> on GitHub, or go back.</p><button class="link" id="back">Back to the start</button>`);
    $('#back').onclick = () => restart('public');
    return;
  }
  data.commits.forEach((c) => c.by || (hand[c.repo] = (hand[c.repo] || 0) + 1));
  const isPrivate = (r) => !!data.repoInfo[r]?.private, everything = firstChoices(repos);
  // tools: whether the AI tools count. signed: the username is on the cards until somebody takes it off. words: the ones somebody took off.
  const now = { signed: true, shown: 'all', end: false, words: [], ...kept, tools: kept.tools !== false, choices: Object.fromEntries(repos.map((r) => [r, kept.choices?.[r] || everything[r]])) };
  const missing = now.tools && data.apart ? ' If AI tools committed in public repos that you did not pick, some of that is missing. Pick other repos under Choose adds it.' : '';
  const keep = (changes) => keepYear(Object.assign(now, changes, { year, talks, chats }));
  const live = now.tools ? data : withoutTools(data), there = repos.filter((r) => (now.tools ? total : hand)[r]);
  const make = (choices, words = []) => {
    const some = applyChoices(live, choices);
    some.hideWords.push(...words, ...(now.signed ? [] : nameWords(user)));
    return Object.assign(buildStats(some.commits, { year, name: user, ...some }), { chats, talks: talkTopics(talks, some.hideWords, some.repoInfo, user), unsigned: !now.signed, pair: pairFor(user) });
  };
  const mixed = there.some(isPrivate) && !there.every(isPrivate);
  const publicOnly = Object.fromEntries(repos.map((r) => [r, { ...everything[r], use: !isPrivate(r) }])), open = mixed ? make(publicOnly) : null, whole = make(everything);
  const sign = () => { Object.assign(whole, make(everything)); if (open) Object.assign(open, make(publicOnly)); };
  keep();
  const { go, count: slides } = play(stage, whole, { byName: false, badge: true, friend: false, home: null, note: `Tap Choose to leave out projects or your username.${note ? ` ${note}` : ''}${missing}`, open,
    chosen: () => make(now.choices, now.words), shown: now.shown, use: (k) => keep({ shown: k }), tally, end: () => { keep({ end: true }); finished(whole); }, forget,
    hide: (names) => { keep(names.said ? { words: [...now.words, names.word] } : { choices: hideNames(now.choices, names, data.repoInfo, user) }); return make(now.choices, now.words); },
    choose: (box, done) => chooser(box, { repos, total, hand, data, choices: now.choices, isPrivate, user, signed: now.signed, tools: now.tools }, (choices, signed, tools) => {
      // The tools are in every number of the story, so with this the slides are made again too.
      if (tools !== now.tools) { keep({ choices, signed, tools, shown: 'choose', end: true }); return story({ ...now }); }
      keep({ choices, signed }); sign(); done(make(choices, now.words));
    }) });
  if (now.end) go(slides - 1); else announce(); // back from another app, so go on with the cards
}

/** The list on the last slide: leave a project out, rename it or hide its name. done gets the new choices, and whether the username stays on and the AI tools count. */
function chooser(box, { repos, total, hand, data, choices, isPrivate, user, signed, tools }, done) {
  const typed = data.commits.some((c) => c.by), helped = data.commits.some((c) => c.with);
  const hiddenOnes = repos.filter(isPrivate), everything = firstChoices(repos);
  const close = openSheet(box, 'Choose what to share', `<div><h2>What to share</h2><p class="small"><span id="hint" role="status"></span> <a id="others" href="${esc(installUrl(SIGN_IN))}">Pick other repos</a></p></div>
    ${hiddenOnes.length ? '<button type="button" class="soft" id="all"></button>' : ''}
    <ul class="repos">${repos.map((r, i) => `<li data-i="${i}"><input type="checkbox" ${choices[r].use ? 'checked' : ''} aria-label="Count ${esc(r)}"><input class="name" type="text" maxlength="40" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="Name on your cards for ${esc(r)}" value="${esc(choices[r].name)}">${isPrivate(r) ? '<button type="button" class="soft one"></button>' : ''}
      <small><span class="cut">${esc(r)}</span><span class="many"></span></small></li>`).join('')}</ul>
    <label class="small sign"><input type="checkbox" id="sign" ${signed ? 'checked' : ''}><span class="cut">Show my username, ${esc(user)}</span></label>
    ${typed || helped ? `<label class="small sign"><input type="checkbox" id="tools" ${tools ? 'checked' : ''}><span>${typed ? 'Count what AI tools committed' : 'Show where AI tools helped'}</span></label>` : ''}
    <button type="button" class="btn" id="done">Done</button><button type="button" class="link" id="cancel">Cancel</button>`);
  const find = (q) => box.querySelector(q);
  const rows = [...box.querySelectorAll('.repos li')].map((li, i) => ({ li, repo: repos[i], use: li.querySelector('[type=checkbox]'), name: li.querySelector('.name'), one: li.querySelector('.one'), many: li.querySelector('.many') }));
  const counts = () => find('#tools')?.checked ?? tools;
  const secret = rows.filter((r) => r.one), picked = () => Object.fromEntries(rows.map((r) => [r.repo, { use: r.use.checked, name: r.name.value }]));
  const refresh = () => {
    const { repoInfo } = applyChoices(data, picked()), ai = counts();
    for (const r of rows) {
      r.li.classList.toggle('off', !r.use.checked); r.name.disabled = !r.use.checked;
      const n = (ai ? total : hand)[r.repo] || 0; r.many.textContent = (n ? count(n, 'commit') : 'all by AI tools') + (isPrivate(r.repo) ? ', private' : '');
      r.name.placeholder = r.use.checked ? repoInfo[r.repo].name : 'Left out';
      if (r.one) { r.one.textContent = r.name.value.trim() ? 'Hide' : 'Show'; r.one.disabled = !r.use.checked; r.one.setAttribute('aria-label', `${r.one.textContent} the name of ${r.repo}`); }
    }
    if (secret.length) find('#all').textContent = secret.every((r) => !r.name.value.trim()) ? 'Show all names' : `Hide all ${secret.length > 2 ? `${secret.length} ` : ''}private names`;
    const kept = rows.filter((r) => r.use.checked), none = !kept.some((r) => ai || hand[r.repo]);
    find('#done').disabled = none; find('#hint').textContent = none ? (kept.length ? 'Without the AI tools there is nothing left to count.' : 'Keep at least one project.') : `${repos.length > 3 ? `${repos.length} projects. Untick one` : 'Untick a project'} to leave it out, or hide its name.`;
  };
  // The bottom of the list fades for as long as there is more below.
  const list = find('.repos'), fade = () => list.classList.toggle('more', list.scrollHeight - list.scrollTop - list.clientHeight > 8);
  list.onscroll = fade; new ResizeObserver(fade).observe(list);
  find('.repos').oninput = refresh; if (find('#tools')) find('#tools').onchange = refresh;
  find('.repos').onclick = (e) => {
    const r = rows.find((x) => x.one && x.one === e.target.closest('button'));
    if (r) { r.name.value = r.name.value.trim() ? '' : everything[r.repo].name; refresh(); }
  };
  if (secret.length) find('#all').onclick = () => {
    const show = secret.every((r) => !r.name.value.trim());
    secret.forEach((r) => (r.name.value = show ? everything[r.repo].name : ''));
    refresh();
  };
  find('#others').onclick = () => { keepExtras(); startAgain(); };
  find('#cancel').onclick = close;
  find('#done').onclick = () => { const all = picked(), sign = find('#sign').checked, ai = counts(); close(); done(all, sign, ai); };
  refresh();
}

async function comeBack() {
  const back = ['code', 'error', 'setup_action'].some((k) => params.has(k)) || (isPicking() && !linked);
  if (!canSignIn || !back) { if (canSignIn) signOut(); return false; }
  // The code and state leave the address bar before anything else happens.
  history.replaceState(null, '', location.pathname);
  screen('<h2>Signing you in</h2><p class="small" role="status">One moment.</p>');
  try {
    const session = await finishSignIn(SIGN_IN, params);
    // Repos were picked in another tab, or changed later. GitHub knows this person by now, so signing in goes by without a question.
    // But anybody can make a link that looks like this, so without a start in this tab it takes a tap.
    if (!session && params.has('setup_action')) {
      if (startedHere()) { await signIn(SIGN_IN, year); return true; }
      screen('<h2>Your repos are picked</h2><p class="small">Go on to see your year with them.</p><p class="small err" role="alert"></p><button class="btn" id="on">Go on with GitHub</button><button class="link" id="back">Back to the start</button>');
      $('#on').onclick = signInNow; $('#back').onclick = () => restart('public');
      return true;
    }
    if (!session) { restart('private', 'That sign-in was not started here. Try again.'); return true; }
    year = validYear(session.year);
    await loadPrivate(session);
  } catch (e) { restart('private', explain(e)); }
  return true;
}

// Back from the first screen to a story that is not there any more.
addEventListener('popstate', () => { if (!$('#top')) location.reload(); });

tally('visit');
if (params.has('demo')) { signOut(); if (canSignIn) keptYear(); start(demo(year)); }
else if (!await comeBack()) {
  const kept = canSignIn && keptYear(); // always asked for, because that drops a year that is too old
  if (kept && !linked && !params.has('year')) { ({ year } = kept); Object.assign(talks, kept.talks); chats = kept.chats || null; story(kept); }
  else if (linked) { const { user, error } = readUser(linked); if (user) load(user); else form({ user: linked, error }); }
  else form();
}
