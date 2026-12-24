// The website: asks for a username, reads the public commits and starts the show.
import { esc } from './art.js';
import { chatStats, readExport } from './chats.js';
import { fetchCommits, validUser } from './github.js';
import { coverRows, play } from './player.js';
import { SITE } from './share.js';
import { buildStats } from './stats.js';
import { demo } from './demo.js';

const stage = document.getElementById('stage'), $ = (s) => stage.querySelector(s);
const params = new URLSearchParams(location.search), now = new Date();
const asked = Number(params.get('year'));
// In January people still want to look back at the year that just ended.
const year = asked >= 2008 && asked <= now.getFullYear() ? asked : now.getFullYear() - (now.getMonth() === 0 ? 1 : 0);

function start(w, user) {
  const link = user ? `${SITE}?u=${user}&year=${year}` : SITE;
  if (user) history.replaceState(null, '', `?u=${user}&year=${year}`);
  play(stage, w, { link, note: user ? 'Counted from public commits on GitHub.' : 'This is a made-up person. Try it with your own username.' });
}

function form(error = '', user = '') {
  stage.innerHTML = `<section class="intro on" style="--bg:#0b0b0b">${coverRows(year)}<div class="plate"><h2>Your ${year} in commits</h2>
    <form><label for="user" class="small">Your GitHub username. No login, only public commits.</label><input id="user" name="user" value="${esc(user)}" placeholder="octocat" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go">
    <p class="small err" role="alert">${esc(error)}</p><button class="btn">Show my year</button></form>
    <input type="file" id="chats" accept=".zip,.json" hidden><button class="link" id="pick">Add your ChatGPT or Claude export</button>
    <p class="small">Want your private repos in it too? <a href="https://github.com/baslefeber/commit-rewind#private-repos">Run it on your computer</a>, or <a href="?demo">see a demo</a>.</p></div></section>`;
  let chats = null;
  const err = $('.err'), pick = $('#pick'), file = $('#chats'), btn = $('form .btn');
  pick.onclick = () => file.click();
  file.onchange = async () => {
    if (!file.files[0]) return;
    err.textContent = ''; pick.textContent = 'Reading your export...';
    try { chats = chatStats(await readExport(file.files[0]), year); pick.textContent = chats ? `Added ${chats.chats} chats. They stay on this device.` : `No chats from ${year} in that export`; }
    catch (e) { chats = null; pick.textContent = 'Add your ChatGPT or Claude export'; err.textContent = e.message; }
  };
  const load = async (u) => {
    if (!validUser(u)) { err.textContent = 'That is not a GitHub username.'; return; }
    err.textContent = ''; btn.disabled = true; btn.textContent = 'Counting commits...';
    try {
      const { commits, repoInfo, total } = await fetchCommits(u, year, (n) => (btn.textContent = `${n} commits so far...`));
      const w = buildStats(commits, { year, name: u, total, repoInfo });
      if (!w) throw new Error(`No public commits by ${u} in ${year}. Private repos need the version for your computer.`);
      w.chats = chats; start(w, u);
    } catch (e) { btn.disabled = false; btn.textContent = 'Show my year'; err.textContent = e instanceof TypeError ? 'GitHub could not be reached. Check your connection.' : e.message; }
  };
  $('form').onsubmit = (e) => { e.preventDefault(); load($('#user').value.trim().replace(/^@/, '')); };
  if (user) load(user);
}

if (params.has('demo')) start(demo(year));
else form('', params.get('u') || '');
