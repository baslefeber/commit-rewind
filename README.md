# Commit Rewind

Your year in commits, as a story you can tap through and share. Made for phones, with its own music.

## [▶ Open Commit Rewind](https://baslefeber.github.io/commit-rewind/)

**Nothing to download or install.** Open the website, type your GitHub username, tap through your year. Or [see the demo](https://baslefeber.github.io/commit-rewind/?demo) first.

[![Four slides from the demo](screenshot.png)](https://baslefeber.github.io/commit-rewind/)

You get your commit count, top projects, top languages, a month by month race between your projects, your busiest hour, your biggest days, the word you repeat most, your longest break and a builder type. The last slide has up to nine cards to share, like your builder type, a nutrition label of your year and a city with a tower per project. Each comes in six colours.

The link you share opens your year for your friends. They read it as yours ("This was octocat's 2026"), and the last slide has a Make yours button that takes them to the username form.

## What it can read

| Source | How | What it sees |
| --- | --- | --- |
| GitHub | Type a username on the website, no login | Public commits only |
| GitHub, private too | Tap "Sign in with GitHub" | The repos you pick, read-only, plus your public commits |
| Any git repo | Run it on your computer | Private repos too, from GitHub, GitLab or anywhere else |
| ChatGPT or Claude | Tap its button, send the question, paste the answer back, it's optional | The five topics in the answer you paste |
| ChatGPT or Claude export | Add your data export instead | How many chats, when, and one word from the titles |

ChatGPT and Claude don't let other sites read your chats, so there is no real connect button. The website opens them with a question filled in, and you bring the answer back. It is what the assistant remembers, not a count. For exact numbers, ask for an export of your data in their settings.

## Private repos

On the first screen, tap "Sign in with GitHub". You pick the repos it may read, and it can never change them. Your year starts right away, with your real project names. Only you see it. On the last slide, before you share, you can switch the cards to your public projects only, leave projects out, rename them or hide private names.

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
| `--chats export.zip` | Add a ChatGPT or Claude export |
| `--config rewind.json` | Rename things, see below |

## Topics instead of languages

Your top languages come from the main language of each repo. If all your work is TypeScript that gets boring, so you can also give projects a topic, and the slide shows your top topics:

```json
{
  "projects": {
    "tiny-weather-v2": { "name": "Tiny Weather", "topic": "Weather" },
    "client-site": { "hide": true }
  },
  "sideQuests": [
    { "title": "Sourdough", "text": "Eleven loaves, two were good." }
  ]
}
```

Two repos with the same `name` are counted as one project.

## Privacy

There is no tracking and nothing is stored on a server. The website talks to the GitHub API and loads a font from Google Fonts. The page from the command line loads that font too when you open it. Chat exports and pasted answers are read on your device and never uploaded.

If you sign in for private repos:

- It can read the repos you pick and can't change anything. The page asks GitHub for your commits, not for your files.
- One small function swaps GitHub's sign-in code for a token, because GitHub wants a secret for that step. It stores and logs nothing. The code is in `server/index.ts`.
- The token stays in your browser tab and is dropped as soon as your commits are in.
- One card, Project of the year, shows a real project name, also when that project is private, until you change that on the last slide. Your username is on every card unless you turn it off there. The card with ChatGPT and Claude topics shows what you filled in. Look at the card before you share it.
- The link you share is the plain site address. Only the image and the text of your post hold your numbers, with the names you chose.

The page from the command line has your project names and counts in it, but no commit messages apart from your most used word. Check the names before you share it, and use `--hide-names`, `hide` or `name` for anything private.

## Good to know

- GitHub search gives at most 1,000 commits. If you have more public commits, the website uses your latest ones and shows GitHub's total. GitHub counts a commit again in every copy of a repo, so with copies around the total is an estimate (`~3,200`) or a minimum (`800+`).
- GitHub search only looks at default branches, and allows a few lookups per minute.
- On a phone, Share opens your share sheet with only the image, because some apps drop it when text comes along. The address is on the card.
- On a computer, the X and LinkedIn buttons copy the image before they open the site, so you can paste it into your post. If your browser does not allow that, the image is saved instead.
- Instagram gets 1080 x 1920, the size of a story. X and LinkedIn get the middle 1080 x 1350, because a tall image is cut off or tiny there. If you change a card, keep everything to read between 340 and 1600 from the top.

## Turning on the sign-in

1. Register a [GitHub App](https://github.com/settings/apps/new). Repository permission: Contents, read-only. No webhook. Use the address of the site as both callback URL and setup URL, and tick "Redirect on update". Let any account install it.
2. Run `server/index.ts` on Supabase Edge Functions or anything else with Deno, with your client ID and site address (like `https://you.github.io`, no slash at the end) at the top of the file, and the client secret in `COMMIT_REWIND_GITHUB_SECRET`. It has to be open to requests without a login.
3. Fill in `src/config.js`. All three values are public. While one is empty, the website shows the command instead.

## Working on it

No build step and no dependencies.

```sh
npm start   # http://localhost:8080
npm test
```

To host your own copy, change `SITE`, `REPO` and `AUTHOR` in `src/share.js`, the command in `src/links.js`, and the links in `src/app.js` and `index.html`.

MIT licensed. Not connected to GitHub, OpenAI or Anthropic.
