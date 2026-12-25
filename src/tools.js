// The AI coding tools that commit under an account of their own, and when such a commit counts for somebody.

/**
 * The name people know, the accounts on GitHub and the email addresses. Every account was checked against real commits on GitHub in December 2026.
 * No bots for chores in here, like dependabot. GitHub shows some of these accounts as just Claude, Copilot or Codex, in any letter case.
 */
const AI_TOOLS = [
  ['Claude', ['claude', 'claude[bot]', 'anthropic-code-agent[bot]'], ['noreply@anthropic.com', 'claude@anthropic.com']],
  ['Lovable', ['lovable-dev[bot]', 'gpt-engineer-app[bot]']],
  ['Cursor', ['cursoragent', 'cursor[bot]'], ['cursoragent@cursor.com']],
  ['Copilot', ['copilot', 'copilot-swe-agent[bot]']],
  ['Codex', ['codex', 'openai-code-agent[bot]', 'chatgpt-codex-connector[bot]'], ['codex@openai.com', 'noreply@openai.com']],
  ['Replit', ['replit-agent'], ['agent@replit.com']],
  ['v0', ['v0'], ['it+v0agent@vercel.com']],
  ['Bolt', ['bolt-new-by-stackblitz[bot]']],
  ['Devin', ['devin-ai-integration[bot]']],
  ['Jules', ['google-labs-jules[bot]']],
  ['Gemini', ['gemini-code-assist[bot]'], ['noreply@google.com']],
  ['Amp', ['amp-agent', 'ampagent'], ['amp@ampcode.com']],
  ['OpenCode', ['opencode-agent[bot]']],
  ['OpenHands', ['openhands-agent'], ['openhands@all-hands.dev']],
  ['Kiro', ['kiro-agent', 'kiro-agent[bot]']],
  ['Droid', ['factory-droid[bot]']],
  ['Codegen', ['codegen-sh[bot]']],
  ['Roo', ['roomote[bot]']],
  ['Warp', ['warp-agent'], ['agent@warp.dev']],
];
const byAccount = new Map(AI_TOOLS.flatMap(([name, logins]) => logins.map((l) => [l, name]))), byEmail = new Map(AI_TOOLS.flatMap(([name, , mails = []]) => mails.map((m) => [m, name])));

/** The login in an address that GitHub made up, like 123+robin@users.noreply.github.com. */
export const loginIn = (email) => email?.toLowerCase().match(/^(?:\d+\+)?(.+)@users\.noreply\.github\.com$/)?.[1];

/** The tool behind an author, or undefined for a person. A name only counts when it is that of an app, because people are called Claude too. */
export function toolOf({ login, name, email }) {
  const app = /\[bot\]$/.test(name || '') ? name : '';
  return byAccount.get(login?.toLowerCase()) || byEmail.get(email?.toLowerCase()) || byAccount.get(loginIn(email)) || byAccount.get(app.toLowerCase());
}

/** Everybody on a co-author line of a commit message, as { name, email }. Anybody can write such a message, so the pattern has to stay fast on any text. */
export const coAuthors = (message) => [...message.matchAll(/^[ \t]*co-authored-by:([^<\n]*)<([^<>\n]+)>/gim)].map((m) => ({ name: m[1].trim(), email: m[2].trim() }));

/** True for an app like dependabot, or the account GitHub commits with when somebody presses a button there. */
export const isApp = ({ login, name, email }) => /\[bot\]/i.test(`${login} ${name} ${email}`) || (login ? login === 'web-flow' : email?.toLowerCase() === 'noreply@github.com');

/**
 * Says for a list of commits from GitHub which ones count for this person, and who typed them.
 * A commit by a tool counts in a repo that the person owns and did not copy from somebody else, unless it names another person and not this one.
 * Anywhere else other people use the same tools, so there the person has to be in the commit itself: as a co-author, or as the one who committed it.
 * owns is a yes or no for the whole list, or a function that says it per commit. known holds whose address is whose, and learns from every list.
 * @returns the commits that count, as { it, by: the tool that typed it, with: the tool on a co-author line of the person's own commit }
 */
export function sortOut(list, user, owns, known = new Map()) {
  const me = user.toLowerCase(), who = (email) => loginIn(email) || known.get(email?.toLowerCase());
  for (const { author, commit } of list) if (author?.login && commit.author.email) known.set(commit.author.email.toLowerCase(), author.login.toLowerCase());
  return list.flatMap((it) => {
    const { message, author, committer } = it.commit, others = coAuthors(message);
    if (it.author?.login?.toLowerCase() === me) { const helper = others.map(toolOf).find(Boolean); return [{ it, ...(helper && { with: helper }) }]; }
    const by = toolOf({ login: it.author?.login, ...author });
    if (!by) return [];
    // The people in the commit. An address that nobody is known by may be the person's own, so it says nothing.
    const people = [...others, { login: it.committer?.login, email: committer?.email }].map((p) => ({ ...p, login: p.login?.toLowerCase() || who(p.email) })).filter((p) => p.login && !toolOf(p) && !isApp(p)).map((p) => p.login);
    const mine = typeof owns === 'function' ? owns(it) : owns;
    return people.includes(me) || (mine && !people.length) ? [{ it, by }] : [];
  });
}
