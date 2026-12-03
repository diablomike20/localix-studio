<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="Localix Studio">
  </picture>
</p>

<h1 align="center">Localix Studio</h1>

> [!IMPORTANT]
> **Localix Studio is archived.** Its work goes on in
> [Localix Code](https://github.com/localixai/localix-code)
> ([code.localix.ai](https://code.localix.ai)): a macOS terminal with a coding-agent chat and Git,
> also available in VS Code. The repository stays here read-only, and the last release,
> v0.1.0-beta.31, keeps working but gets no further updates.

<p align="center">
  <strong>The Agentic Development Environment</strong>
</p>

<p align="center">
  Your own coding agent, Claude Code, Codex or any ACP agent, works with you in one desktop app: a shared chat, your editor, terminals and browser, project by project.
</p>

<p align="center">
  <a href="https://github.com/localixai/localix-studio/actions/workflows/ci.yml"><img src="https://github.com/localixai/localix-studio/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/localixai/localix-studio/releases/latest"><img src="https://img.shields.io/github/v/release/localixai/localix-studio?color=black&label=release" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/macOS-Apple%20silicon-black" alt="macOS, Apple silicon">
  <a href="https://buymeacoffee.com/localix"><img src="https://img.shields.io/badge/Buy%20us%20a%20coffee-black?logo=buymeacoffee&logoColor=white" alt="Buy us a coffee"></a>
</p>

<p align="center">
  <a href="https://github.com/localixai/localix-studio/releases/latest">Download</a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="#run-from-source">Run from source</a> ·
  <a href="https://studio.localix.ai">studio.localix.ai</a>
</p>

<p align="center">
  <img src="assets/workspace-dark.png" width="860" alt="A Localix Studio window on a project: the project's page open in the Browser, and the chat beside it, ready for the agent">
</p>

<p align="center">
  <a href="assets/editor-dark.png"><img src="assets/editor-dark.png" width="284" alt="A TypeScript file in the editor, the language server's completion list open, with the chat beside it"></a>
  <a href="assets/mini-apps-dark.png"><img src="assets/mini-apps-dark.png" width="284" alt="A mini app in Localix, a task board: the add-task bar, filters, progress and the columns of task cards"></a>
</p>

<table>
  <tr>
    <td width="33%" valign="top">
      <strong>Your own agent</strong><br>
      Claude Code, Codex or any ACP agent, run by localixd, in one chat that knows your open file.<br>
      <a href="docs/features/sessions-and-projects.md">Projects and chat →</a>
    </td>
    <td width="33%" valign="top">
      <strong>A fast Browser</strong><br>
      Agents drive any page step by step and check the result.<br>
      <a href="docs/features/workspace.md#the-browser">The Browser →</a>
    </td>
    <td width="33%" valign="top">
      <strong>Projects</strong><br>
      Tabs, terminals, previews and notifications belong to the project you are in.<br>
      <a href="docs/features/workspace.md">Workspace →</a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Mini apps, built by the agent</strong><br>
      Describe one to the agent, with the authoring plugin from the <a href="https://github.com/localixai/localix-marketplace">Localix marketplace</a>: a meal log from photos, a dashboard, a game, wired to your agent through MCP.<br>
      <a href="docs/extending/build-with-the-agent.md">Build a mini app →</a>
    </td>
    <td valign="top">
      <strong>Claude Code plugins</strong><br>
      Install them from the Store into your own Claude Code.<br>
      <a href="docs/extending/claude-code-plugins.md">Plugins →</a>
    </td>
    <td valign="top">
      <strong>An editor and a Browser</strong><br>
      Open files with language servers, and drive any page beside the chat.<br>
      <a href="docs/features/editor.md">Editor →</a> · <a href="docs/features/workspace.md#the-browser">Browser →</a>
    </td>
  </tr>
  <tr>
    <td colspan="3" valign="top">
      <strong>Mini apps as Mac apps</strong><br>
      Install a mini app as its own app: a Dock icon, a window of its own, and the agent beside it.<br>
      <a href="docs/features/mini-app-mac-apps.md">Mini apps as Mac apps →</a>
    </td>
  </tr>
</table>

## Plugins and mini apps

**Plugins** are Claude Code's format. The Store installs them into your own Claude Code with
`claude plugin` ([Claude Code plugins](docs/extending/claude-code-plugins.md)). **Mini apps** are
Localix's own: screens, a backend and agent tools. Install them from the Store, or have the agent
build one ([mini apps](docs/features/mini-apps.md),
[build with the agent](docs/extending/build-with-the-agent.md)). Localix itself ships none: its own
mini apps and plugins are in the
[Localix marketplace](https://github.com/localixai/localix-marketplace).

## Download

- **macOS, Apple silicon:** `Localix-macos-arm64.dmg` from the
  [latest release](https://github.com/localixai/localix-studio/releases/latest), signed and
  notarized
- **macOS Intel, Linux, Windows:** no installer yet, [run from source](#run-from-source)

Each release lists checksums in `SHA256SUMS.txt`.

## Run from source

For the desktop app, install [Bun](https://bun.sh) **1.4.4**, a Rust toolchain, and your platform's
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

```bash
git clone https://github.com/localixai/localix-studio.git
cd localix
bun install --frozen-lockfile
bun run dev
```

Install `localixd` and the agent you use (Claude Code or Codex), open a folder as a project, and
start a chat.

To use the browser workspace instead of the desktop shell:

```bash
bun run dev:web
```

Open `http://localhost:5050` after the servers start; the API listens on `127.0.0.1:5051`. This uses
a separate, git-ignored database at `.data/dev/localix.db`.

See [installation](docs/getting-started/installation.md) for platform requirements and local builds,
and [troubleshooting](docs/getting-started/troubleshooting.md) for startup problems.

## Support

Localix Studio is free and made by a small lab without investors. If it saves you time, you can
[buy us a coffee](https://buymeacoffee.com/localix).

## Contributing

Localix is in beta. Start with [CONTRIBUTING.md](CONTRIBUTING.md) and
[the code map](docs/internals/code-map.md). Report vulnerabilities as [SECURITY.md](SECURITY.md)
describes; participation follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

Localix is released under the [MIT License](LICENSE).
