# Commit Rewind

Your year in commits, as a story you can tap through and share. Made for phones, with its own music.

## [▶ Open Commit Rewind](https://baslefeber.github.io/commit-rewind/)

**Nothing to download or install.** Open the website, sign in with GitHub to count your private repos too, or just type your username for the public ones. Or [see the demo](https://baslefeber.github.io/commit-rewind/?demo) first.

[![Four slides from the demo](screenshot.png)](https://baslefeber.github.io/commit-rewind/)

You get your commit count, your languages, your busiest hour and day, your new repos, your top project, a month by month race between your projects, the word you repeat most, what your AI tools made, your longest break, the projects that are still waiting for you and a builder type. The last slide has up to ten cards to share, eleven after a friend's link, like your builder type, a nutrition label of your year and a city with a tower per project. Each comes in six colours.

Copy link gives you a link to the page about your builder type, where friends can start their own. Whoever comes in that way ends their year with a card of the two of you, both types and one line about them, and can send it back. What it says about you depends on how you made your year, see [what a link reveals](#what-a-link-reveals). Copy profile badge gives you a small picture of your type for the README of your GitHub profile.

## What it can read

| Source | How | What it sees |
| --- | --- | --- |
| GitHub | Type a username on the website, no login | Public commits only, yours and those of AI tools in your own repos |
| GitHub, private too | Tap "Sign in with GitHub" | The repos you pick, read-only, plus your public commits |
| Any git repo | Run it on your computer | Private repos too, from GitHub, GitLab or anywhere else |
| ChatGPT or Claude | Tap its button, send the question, paste the answer back, it's optional | The five topics in the answer you paste |
| ChatGPT or Claude export | Add your data export instead | How many chats, how long and when. Titles and messages are dropped right away |

ChatGPT and Claude don't let other sites read your chats, so there is no real connect button. The website opens them with a question filled in, and you bring the answer back. It is what the assistant remembers, not a count. For exact numbers, ask for an export of your data in their settings.

## Commits by AI tools

Claude, Lovable, Cursor, Copilot, Codex, Replit, v0, Bolt, Devin, Jules and a few more often commit under their own account. If you build with them, those commits are your work too, so they count:

- In repos you own, all of them count, unless a commit names another GitHub user and not you. In a fork they don't, because that is full of commits made for somebody else.
- In repos of others and of organisations, only the ones with your name in them: you are the co-author, or the one who committed it. With just a username these are not found, because that takes a search per tool. Signed in, all of them count when you are the only person who ever committed there, which helps if you work alone in your own organisation. That takes at least one commit this year with your name on it.
- On your own computer nobody can tell who owns a repo. There a repo is yours when you made more than half of the commits by people. When commits are left out, the command says how many and why. If you edit files on github.com, those commits may have another address, so add it with `--author`. Did a tool make every commit? Put `"mine": true` for that project in the config.

A tool's commit counts for the total, the day, the project and the language. It does not count for your busiest hour, your most used word or your builder type when that is about hours, weekends or days in a row, because a tool can work while you sleep. Commits by you with a tool as co-author are yours in every way, and one slide says how many of those there are.

Signed in, you can switch it off with "Count what AI tools committed" under Choose on the last slide. The command has `--skip-ai`. The list of accounts is in `src/tools.js`. A tool that uses your own account and leaves no co-author line cannot be told apart from you.

## Private repos

On the first screen, tap "Sign in with GitHub". GitHub first asks you to sign in, and the first time also which repos it may read. It can never change them. Your year starts right away, with your real project names. Only you see it. On the last slide, before you share, you can switch the cards to your public projects only, leave projects out, rename them or hide private names. A card says it when it shows a private name, or a word that is only in your private commits, with a button to hide it right there. Once a private name is hidden, the most used word no longer comes from what that project's commits say. If you picked too few repos, "Pick other repos" under Choose brings you back to GitHub's list.

When you came in through a friend's link, their builder type, and their username if it was in the link, stay in the tab too, so your year can end with a card of the two of you.

Phones like to reload a tab after you have been in another app, so your year stays in that tab, with the project names and commit messages in it. It is gone when you tap "Forget this year" or close the tab, unless your browser reopens that tab within two hours. After that it is dropped the next time you open the start page or the demo. The token is not kept.

Rather not sign in? You can also run it on your own computer, so nothing leaves it.

You need Node 20 or newer and git.

```sh
npx github:baslefeber/commit-rewind ~/code
```

It looks for git repos in that folder and writes `rewind-2026.html`. Open it in a browser, or send it to your phone. The last slide has small links to the website and this repo, for whoever you send it to.

| Option | What it does |
| --- | --- |
| `--year 2025` | Pick a year |
| `--author me@work.com` | Also count this email, repeat it for more |
| `--name Robin` | The name on the cover |
| `--hide-names` | Call every project "Private project 1" and so on, unless you gave it a name in the config |
| `--skip-ai` | Leave out what AI tools committed |
| `--chats export.zip` | Add a ChatGPT or Claude export |
| `--config rewind.json` | Rename things, see below |

## Topics instead of languages

Your top languages come from the main language of each repo. If all your work is TypeScript that gets boring, so you can also give projects a topic, and the slide shows your top topics:

```json
{
  "projects": {
    "tiny-weather-v2": { "name": "Tiny Weather", "topic": "Weather" },
    "client-site": { "hide": true },
    "recipe-box": { "mine": true }
  },
  "sideQuests": [
    { "title": "Sourdough", "text": "Eleven loaves, two were good." }
  ]
}
```

Two repos with the same `name` are counted as one project. What `mine` does is under [Commits by AI tools](#commits-by-ai-tools).

## Privacy

Nothing about you is stored on a server, and there are no cookies. The site only keeps totals per day: how many times it was opened, how many times a builder type page was opened, how many people saw their year to the end and how many of those came from a friend, how many shared, and how many tapped the star. One word goes out for that, like `story`, with no username, no numbers from your year and no ID. A browser that asks not to be tracked is not counted. The code is in `src/count.js` and `server/count.ts`, and like with any request, the host may keep standard logs for a while. Public commits stay in the browser tab too, and are used again for ten minutes, so a second try does not start all over. The website talks to the GitHub API and that counter, and loads a font from Google Fonts. The page from the command line loads that font too when you open it. Chat exports and pasted answers are read on your device and never uploaded.

If you sign in for private repos:

- It can read the repos you pick and can't change anything. The page asks GitHub for the commits in those repos, not for your files. It looks through all of them to find the ones AI tools made for you, and drops the commits of other people right away.
- One small function swaps GitHub's sign-in code for a token, because GitHub wants a secret for that step. Its code stores and logs nothing. The host may keep standard request logs, like the time of a request. The code is in `server/index.ts`.
- The token stays in your browser tab and is dropped as soon as your commits are in. When GitHub stops halfway, it stays until you choose to try the rest again or go on. A tab that is closed before that and reopened later drops it after 15 minutes.
- One card, Project of the year, shows a real project name, also when that project is private, until you change that on the last slide. Two cards show your most used word, which can come from a private project. Your username is on every card unless you turn it off there, and then a project that has your username in its name is not printed either. The card with ChatGPT and Claude topics shows what you filled in. Look at the card before you share it.

### What a link reveals

| Your year | The link you copy | What somebody can see with it |
| --- | --- | --- |
| Made with a username | `/type/night-owl/?u=robin&year=2026` | Your username, the year and your builder type. "See robin's year" opens the whole story of your public commits, with the names of your public repos. When many of those are in UTC, a friend sees nothing about hours, because only your own device knows your clock |
| Signed in with GitHub | `/type/night-owl/` | A builder type, nothing else. No username, no numbers, no project names. Your story cannot be opened by anybody else |
| From the command line | `/type/night-owl/` | The same, a builder type and nothing else |

"Send it back" is only there after you opened a friend's link. It adds the builder type of that friend to your link, like `/type/night-owl/?u=robin&year=2026&with=builder`, or `/type/night-owl/?with=builder` when you signed in. The friend's username is never in it. The card itself does show that username, when their link had it. A friend who taps "Make yours" takes your builder type along to the start page, and your username if your link had it.

The X and LinkedIn buttons use the same link as Copy link, and the profile badge does too. Anybody can type any name into such an address, so the link is not proof of a type. Everything on the card itself is in the picture, so look at that before you share it.

The page from the command line has your project names and counts in it, but no commit messages apart from your most used word. Check the names before you share it, and use `--hide-names`, `hide` or `name` for anything private.

## Good to know

- GitHub search gives at most 1,000 commits. If you have more public commits, the website uses your latest ones and the total is an estimate (`~3,200`), because GitHub counts a commit again in every copy of a repo. With private repos added, or when GitHub stops halfway, it is a minimum (`800+`). Merges are left out.
- GitHub search only looks at default branches, and allows about ten lookups per minute. What AI tools made in your repos takes a few more of those. With many hundreds of commits it may not fit, and then the last slide says so. Reload the page after a minute and it goes on where it stopped.
- On a phone, Share image opens your share sheet with only the image, because some apps drop it when text comes along. The address is on the card, and Copy link gives you one that people can tap. X and LinkedIn open a post with your link, and the picture in that post is your builder type. Save shows the finished card, so you can press and hold it to save it to your photos.
- On a computer, the X and LinkedIn buttons copy the image before they open the site, so you can paste it into your post. If your browser does not allow that, the image is saved instead.
- Instagram gets 1080 x 1920, the size of a story. X and LinkedIn get the middle 1080 x 1350, because a tall image is cut off or tiny there. If you change a card, keep everything to read between 340 and 1600 from the top.

## Turning on the sign-in

1. Register a [GitHub App](https://github.com/settings/apps/new). Repository permission: Contents, read-only. No webhook. Use the address of the site as both callback URL and setup URL, and tick "Redirect on update". Let any account install it.
2. Run `server/index.ts` on Supabase Edge Functions or anything else with Deno, with your client ID and site address (like `https://you.github.io`, no slash at the end) at the top of the file, and the client secret in `COMMIT_REWIND_GITHUB_SECRET`. It has to be open to requests without a login.
3. Fill in `src/config.js`. All three values are public. While one is empty, the website shows the command instead.

## Working on it

No build step and no dependencies.

```sh
npm start       # http://localhost:8080
npm test
npm run pages   # after every change in src, add -- --images for the link previews when the builder types changed
npm run pictures   # og.png and screenshot.png again, needs Playwright
```

To host your own copy, change `SITE`, `REPO` and `AUTHOR` in `src/share.js`, the command in `src/links.js`, and the links in `src/app.js` and `index.html`. Then run `npm run pages -- --images`, which needs Playwright. `npm run pages` also puts the version of `src` in `index.html`, so a browser never mixes files from two releases.

MIT licensed. Not connected to GitHub, OpenAI or Anthropic.
