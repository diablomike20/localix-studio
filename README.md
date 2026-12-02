<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
    <img src="assets/logo-light.svg" width="72" height="72" alt="Localix Studio">
  </picture>
</p>

<h1 align="center">Localix Studio</h1>

<p align="center">
  <strong>The Agentic Development Environment</strong>
</p>

<p align="center">
  An AI agent and its subagents work with you in one desktop app: your editor, terminals and browser. Any model, or run one on your own computer.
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
  <img src="assets/workspace-dark.png" width="860" alt="A Localix Studio window on a project: its chats on the left, the page the agent built open in the Browser, and the chat on the right">
</p>

<p align="center">
  <a href="assets/editor-dark.png"><img src="assets/editor-dark.png" width="284" alt="A TypeScript file in the editor, the language server's completion list open, with the chat beside it"></a>
  <a href="assets/subagents-dark.png"><img src="assets/subagents-dark.png" width="284" alt="Two subagents started from a chat: one still running, one done, each with what it was asked and what it answered"></a>
  <a href="assets/mini-apps-dark.png"><img src="assets/mini-apps-dark.png" width="284" alt="A mini app in Localix, a task board with its columns of cards"></a>
</p>

<table>
  <tr>
    <td width="33%" valign="top">
      <strong>Subagents</strong><br>
      An agent hands side tasks to subagents that work in parallel and report back.<br>
      <a href="docs/features/delegation.md">Subagents →</a>
    </td>
    <td width="33%" valign="top">
      <strong>A fast Browser</strong><br>
      Agents drive any page step by step and check the result.<br>
      <a href="docs/features/workspace.md#the-browser">The Browser →</a>
    </td>
    <td width="33%" valign="top">
      <strong>Decision models</strong><br>
      Small, cheap models make the quick calls across the app.<br>
      <a href="docs/features/decision-models.md">Decision models →</a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Mini apps, built by the agent</strong><br>
      Describe one to the agent, with the authoring plugin from the <a href="https://github.com/localixai/localix-marketplace">Localix marketplace</a>: a meal log from photos, a dashboard, a game, wired to the agent, models and embeddings.<br>
      <a href="docs/extending/build-with-the-agent.md">Build a mini app →</a>
    </td>
    <td valign="top">
      <strong>Your coding agents</strong><br>
      Claude Code, Codex, Gemini CLI and more, linked to your chats.<br>
      <a href="docs/features/external-agents.md">External agents →</a>
    </td>
    <td valign="top">
      <strong>Any model</strong><br>
      Sign in or bring a key, or run models on this computer.<br>
      <a href="docs/features/providers.md">Providers →</a> · <a href="docs/features/local-models.md">Local models →</a>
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

**Plugins** are Claude Code's format and load as they are: `/plugin install owner/repo`, with
skills, commands, agents, hooks, MCP and language servers working as in Claude Code
([compatibility](docs/extending/claude-code-compatibility.md)). **Mini apps** are Localix's own:
screens, a backend and agent tools. Install them from the Store, or have the agent build one
([mini apps](docs/features/mini-apps.md),
[build with the agent](docs/extending/build-with-the-agent.md)). Localix itself ships none: its own
mini apps and plugins are in the
[Localix marketplace](https://github.com/localixai/localix-marketplace).

## On this computer

- **Local models.** Settings → Models picks Gemma 4 at the size your machine runs well, with a
  Fastest–Smartest slider, and adds any GGUF model by its Hugging Face id. Nothing you send them
  leaves the computer. See [local models](docs/features/local-models.md).
- **Search by meaning.** On by default: an embedding model downloads in the background, and search
  then finds chats, messages, skills, plugins, MCP servers and agents by what they mean, in any
  language. See [semantic search](docs/features/semantic-search.md).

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

Connect a provider through the model picker — or download a model in Settings → Models to run one on
this computer — choose a model, and start a conversation.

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
