import type { Card, LandingContent, Media } from '@/shared/config';

// The landing's words. The design is the template's; this file is the site's. The words of each
// card come from the docs it links to; the stills are the app's own window on the screen, with the
// desktop around it, all of one size, as Localix Terminal's site shows its own.
const DOCS = '/docs';
const GITHUB = 'https://github.com/localixai/localix-studio';
const SOURCE = `${DOCS}/getting-started--installation#how-it-works`;

/** The window's stills, all of one size: what each shows, in words. */
const SHOT = { width: 1720, height: 1134 };
const SHOTS = {
  workspace: 'The workspace: the project’s page open in the Browser, and the chat beside it, ready for the agent',
  editor:
    'A TypeScript file in the editor: the language server’s completion list after channel., offering the object’s properties and methods, under the symbol breadcrumb, with the chat beside it',
  store: 'The Store searching for git: a mini app’s screen and backend found inside packages, with the mini apps and plugins below',
  'mini-apps': 'A mini app in Localix, a task board: the add-task bar, filters, progress and the columns of task cards',
};
const shot = (name: keyof typeof SHOTS): Media => ({ kind: 'image', src: `/shots/${name}.jpg`, alt: SHOTS[name], ...SHOT });

// From the agent and its controls, through what it can be given (the Store, Claude Code's
// plugins), to the mini app platform and what a mini app becomes on a Mac.
const CARDS: Card[] = [
  {
    title: 'Your own agent, in a chat beside your work',
    text: 'The chat talks to the agent you already run, Claude Code, Codex or any agent that speaks the Agent Client Protocol, through the daemon localixd, and starts it in the project’s folder. The file you have open and the lines you selected go to its composer. Files, terminals, diffs and a Browser sit beside the chat, and each belongs to a project.',
    links: [
      { href: `${DOCS}/features--sessions-and-projects`, label: 'Projects and chat' },
      { href: `${DOCS}/features--workspace`, label: 'The workspace' },
    ],
    media: shot('workspace'),
  },
  {
    title: 'An editor that knows your code',
    text: 'Files open in a full code editor, with completion, hover, parameter hints, errors underlined as you type, go to definition and rename across files. Language servers install themselves, for the languages Localix supports, the first time you open one of their files. ',
    links: [
      { href: `${DOCS}/features--editor`, label: 'The editor' },
      { href: `${DOCS}/features--lsp`, label: 'Language servers' },
    ],
    media: shot('editor'),
  },
  {
    title: 'The Store',
    text: 'Install and update mini apps and Claude Code plugins in one tab, from the Localix marketplace, Localix Community, Anthropic’s marketplaces and any you add under Sources. A plugin goes into your own Claude Code through its `claude plugin` command, at the scope you pick, and one from a publisher Localix does not verify asks for your yes first.',
    links: [
      { href: `${DOCS}/features--store`, label: 'The Store' },
      { href: `${DOCS}/extending--claude-code-plugins`, label: 'Claude Code plugins' },
    ],
    media: shot('store'),
  },
  {
    title: 'Mini apps, with the agent inside',
    text: 'A mini app is an application inside Localix: a screen, tools your agent can call through an MCP server Localix serves, and a guide for using them. Localix’s own mini apps are in the Localix marketplace and install from the Store like any other. Describe one to the agent, with the authoring plugin from the marketplace, and it writes, checks and installs it. On macOS it also installs as a Mac app, in the Dock, Cmd+Tab and Spotlight.',
    links: [
      { href: `${DOCS}/features--mini-apps`, label: 'Mini apps' },
      { href: `${DOCS}/extending--mini-apps`, label: 'Build a mini app' },
      { href: `${DOCS}/features--mini-app-mac-apps`, label: 'Mac apps' },
      { href: 'https://github.com/localixai/localix-marketplace', label: 'Localix marketplace' },
    ],
    media: shot('mini-apps'),
  },
];

const landing: LandingContent = {
  hero: {
    title: { rest: 'The Agentic Development Environment' },
    lede: 'Your own coding agent, Claude Code, Codex or any ACP agent, works with you in one desktop app: a shared chat, your editor, terminals and browser, project by project.',
    under: `Open source, MIT license. On other systems, [build it from source](${SOURCE}).`,
    links: [{ label: 'Get started', href: `${DOCS}/getting-started--installation` }],
    tour: {
      label: 'The app’s window on a project, in three stills',
      ...SHOT,
      scenes: [
        { label: 'Workspace', src: '/shots/workspace.jpg', alt: SHOTS.workspace },
        { label: 'Editor', src: '/shots/editor.jpg', alt: SHOTS.editor },
        { label: 'Mini apps', src: '/shots/mini-apps.jpg', alt: SHOTS['mini-apps'] },
      ],
    },
  },
  loop: {
    title: 'Inside the app',
    aside: 'One desktop app for you and your agents',
    cards: CARDS,
  },
  // 83 pages in nine groups: a column shows its first five.
  docs: { title: 'Documentation', limit: 5 },
  releases: { title: 'Releases', more: { label: 'Full changelog', href: `${GITHUB}/blob/main/CHANGELOG.md` } },
  closing: {
    title: 'Set up Localix',
    aside: 'Free · MIT license',
    steps: [
      { title: 'Download', text: `The app for Macs with Apple silicon. On other systems, [build it from source](${SOURCE}).` },
      { title: 'Install your agent', text: 'Install localixd and the agent you use, Claude Code or Codex. Localix starts it for you in the chat.' },
      { title: 'Open a folder', text: 'Add a project folder and say what you want done. The agent works in it, next to you.' },
    ],
    links: [
      { label: 'Get started', href: `${DOCS}/getting-started--first-session` },
      { label: 'Source on GitHub', href: GITHUB },
    ],
  },
};

export default landing;
