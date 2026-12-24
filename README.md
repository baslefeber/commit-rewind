# Commit Rewind

Your year in commits, as a story you can tap through and share. Made for phones, with its own music.

## [▶ Open Commit Rewind](https://baslefeber.github.io/commit-rewind/)

**Nothing to download or install.** Open the website, type your GitHub username, tap through your year. Or [see the demo](https://baslefeber.github.io/commit-rewind/?demo) first.

[![Four slides from the demo](screenshot.png)](https://baslefeber.github.io/commit-rewind/)

You get your commit count, top projects, top languages, a month by month race between your projects, your busiest hour, your biggest days, the word you repeat most, your longest break and a builder type. The last slide has a 1080 x 1920 image for Instagram, X and LinkedIn.

## What it can read

| Source | How | What it sees |
| --- | --- | --- |
| GitHub | Type a username on the website, no login | Public commits only |
| Any git repo | Run it on your computer | Private repos too, from GitHub, GitLab or anywhere else |
| ChatGPT or Claude | Add your data export, it's optional | How many chats, when, and one word from the titles |

ChatGPT and Claude don't let other sites read your chats, so there is no connect button. Both let you ask for an export of your data in their settings.

## Private repos

You need Node 20 or newer and git.

```sh
npx github:baslefeber/commit-rewind ~/code
```

It looks for git repos in that folder and writes `rewind-2026.html`. Open it in a browser, or send it to your phone.

| Option | What it does |
| --- | --- |
| `--year 2025` | Pick a year |
| `--author me@work.com` | Also count this email, repeat it for more |
| `--name Robin` | The name on the cover |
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

There is no server and no tracking. The website talks to the GitHub API and loads a font from Google Fonts. Chat exports are read on your device and never uploaded.

The page from the command line has your project names and counts in it, but no commit messages apart from your most used word. Check the names before you share it, and use `hide` or `name` for anything private.

## Good to know

- GitHub search gives at most 1,000 commits. If you have more public commits, the website shows your real total and uses the latest ones for the rest.
- GitHub search only looks at default branches, and allows a few lookups per minute.
- Instagram has no share link for websites. On a phone the button opens your share sheet, on a computer it saves the image.
- LinkedIn only takes a link, so save the image first if you want it in your post.

## Working on it

No build step and no dependencies.

```sh
npm start   # http://localhost:8080
npm test
```

To host your own copy, change `SITE` in `src/share.js` and the links in `index.html`.

MIT licensed. Not connected to Spotify, GitHub, OpenAI or Anthropic.
