# Localix documentation

Localix brings your own coding agent's chat, source files, terminals, previews, and workbenches into
one workspace, by project. Start with setup and a first session, follow a recipe for a concrete
task, or use the reference below to find a feature's controls and limits.

## Start here

1. [Understand Localix](getting-started/what-is-localix.md) — workspace concepts and supported
   workflows.
2. [Run Localix](getting-started/installation.md) — desktop prerequisites, browser development, and
   local builds.
3. [Start your first session](getting-started/first-session.md) — open a project, chat with your
   agent, and make a change.

Read [Privacy](getting-started/privacy.md) to understand data storage and outbound requests. Use
[Troubleshooting](getting-started/troubleshooting.md) when setup or a run fails.

## Find a task

| I want to…                           | Read                                                                                                     |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Give my agent files and editor state | [Workspace](features/workspace.md) · [Editor](features/editor.md)                                        |
| Add a mini app or a plugin           | [Store](features/store.md) · [Mini apps](features/mini-apps.md)                                          |
| Make my own tool or workbench        | [Build with the agent](extending/build-with-the-agent.md) · [Mini app authoring](extending/mini-apps.md) |
| Change Localix itself                | [Contributing](internals/contributing.md) · [Code map](internals/code-map.md)                            |

## Recipes

Each recipe walks through one task from setup to a visible result.

| Recipe                                                                      | Result                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------- |
| [Fix a UI bug by pointing at it](recipes/fix-a-ui-bug-by-pointing-at-it.md) | Attach element context from the preview to a message. |

## Feature reference

### Core

| Guide                                                                          | Covers                                                            |
| ------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| [Work in projects and chat with your agent](features/sessions-and-projects.md) | Projects, the shared chat over localixd, and the default project. |

### Workspace

| Guide                                                      | Covers                                                           |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| [Use the workspace](features/workspace.md)                 | Arrange panels, search, and the editor's context for the chat.   |
| [Native workspace tabs](features/native-workspace-tabs.md) | Manage native windows, tabs, and workspace restoration.          |
| [Mini apps](features/mini-apps.md)                         | See, switch on and configure mini apps.                          |
| [Mini apps as Mac apps](features/mini-app-mac-apps.md)     | Install a mini app with a screen as its own macOS app.           |
| [Store](features/store.md)                                 | Find, install, update and remove mini apps and plugins.          |
| [Settings](features/settings.md)                           | Find application, editor, shortcut, project and system settings. |
| [Keyboard shortcuts](features/keyboard-shortcuts.md)       | Find keyboard actions and their focus boundaries.                |
| [Edit code in the editor](features/editor.md)              | Open files with completion, diagnostics and go to definition.    |
| [Annotate a live preview](features/visual-feedback.md)     | Attach source-mapped element feedback from a live preview.       |
| [Use language server features](features/lsp.md)            | Use diagnostics and language-server features.                    |
| [Manage notifications](features/notifications.md)          | Configure notifications and review recorded events.              |
| [Use Localix from the command line](features/cli.md)       | Open a project or file through the desktop shell launcher.       |

### Integrations

| Guide                                                | Covers                                                           |
| ---------------------------------------------------- | ---------------------------------------------------------------- |
| [Mini app tools over MCP](features/mcp.md)           | Let your agent call a mini app's tools through `localix-studio`. |
| [Manage credentials with Vault](features/secrets.md) | Store vault credentials and use secret interpolation.            |

## Extending Localix

| Guide                                                                      | Covers                                                                |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [Build a mini app](extending/mini-apps.md)                                 | Write a mini app's manifest and backend, and see the APIs it gets.    |
| [Install Claude Code plugins](extending/claude-code-plugins.md)            | Install a Claude Code plugin as it is and see what runs.              |
| [Build a mini app with the agent](extending/build-with-the-agent.md)       | Describe a mini app and review the agent’s build result.              |
| [Build workbench UI](extending/mini-app-ui.md)                             | Build a workbench interface against the host bridge.                  |
| [Build a sandboxed HTML view](extending/sandboxed-views.md)                | Use the iframe bridge, scoped backend actions, and scratch state.     |
| [Mini app synchronization](extending/mini-app-sync.md)                     | Synchronize mini app resources and live views.                        |
| [Keyboard ownership](extending/keyboard-ownership.md)                      | Keep mini app shortcuts within their focus and ownership boundaries.  |
| [Report mini app failures](extending/mini-app-problems.md)                 | Report mini app failures through the host’s problem surfaces.         |
| [The UI kit](extending/ui-kit.md)                                          | Use shared components, tokens, and supported import paths.            |
| [Wake a project's chat from a mini app](extending/mini-app-wakes.md)       | Wake a project's chat from a mini app event.                          |
| [Search index, the agent and change feed](extending/mini-app-semantics.md) | Index a mini app's items by words, ask the agent, follow its changes. |
| [Validate mini app route requests](extending/mini-app-routes.md)           | Validate mini app HTTP request contracts.                             |
| [Shared Markdown](extending/markdown.md)                                   | Use the shared Markdown renderer and interactive components.          |

## Contributor references

The public contributor guides cover setup and architecture. Repository-only notes provide source
ownership and contracts for work on a particular subsystem.

| Guide                                             | Covers                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------- |
| [Architecture](internals/architecture.md)         | Understand package boundaries and runtime composition.           |
| [Environment variables](internals/environment.md) | Find environment variables, defaults, and development overrides. |
| [Contributing](internals/contributing.md)         | Set up a checkout and choose focused verification.               |

- [Code map](internals/code-map.md) — locate the owning module before editing.
- [Subsystem notes](internals/subsystems/README.md) — context, workbenches, search, and integration
  boundaries.
- [Desktop lifecycle](internals/desktop-runtime-lifecycle.md) ·
  [Native browser](internals/desktop-browser.md) — shutdown, recovery, and browser integration.
- [Desktop packaging](internals/desktop-as-primary-artifact.md) — native shell, staging, launcher,
  and updates.
- [Workspace scope](internals/single-scope-sidebar.md) ·
  [Client/server sync](internals/client-server-sync.md) — routed state and restoration.
- [UI virtualization](internals/ui-virtualization.md) — bounded row windows for long lists.
- [Visual system](internals/visual-system.md) — repository UI components and tokens.
- [Documentation standards](internals/doc-standards.md) — page structure, evidence, links, and
  captures.

The [public navigation](public-nav.json) defines the pages published on the documentation site. This
index also links repository-only references; those are read in the checkout or on GitHub.
