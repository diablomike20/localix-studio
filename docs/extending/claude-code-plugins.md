# Install Claude Code plugins

Localix installs a Claude Code plugin into your own Claude Code. The Store runs Claude Code's
`claude plugin` command for you and shows the result; Claude Code, not Localix, loads and runs the
plugin afterwards, in the agent you chat with. Localix writes none of Claude Code's files. Localix's
own plugins are in the [Localix marketplace](https://github.com/localixai/localix-marketplace).

**Requirement:** Claude Code must be installed and its `claude` command found. Without it the Store
still lists plugins, but nothing can be installed, and Localix says "Claude Code is not installed".

## What you can do

| Outcome                        | How                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| Install a plugin               | **Get** on its card or page, then the scope                                          |
| Install for one project only   | Choose the project scope; it is kept in that project's Claude Code settings          |
| Update a plugin                | **Update now** on its page, or **Updates** in the Store's top row                    |
| Turn a plugin off or on        | **Disable** on its page; the plugin stays installed                                  |
| Remove a plugin                | **Remove** on its page                                                               |
| Add a marketplace              | Store → **Sources** → **Add source…**: a GitHub `owner/repo`, an address or a folder |
| Refresh the marketplaces       | Store → **Sources**                                                                  |
| Remove a marketplace you added | Remove it on its row in **Sources**; Localix's own defaults stay                     |

## How it works

Each action is one Claude Code command, run with `--json`:

| In the Store  | Command                                                      |
| ------------- | ------------------------------------------------------------ |
| Install       | `claude plugin install <name>@<marketplace> --scope <scope>` |
| Update        | `claude plugin update <name> --scope <scope>`                |
| Turn off, on  | `claude plugin disable` and `claude plugin enable`           |
| Remove        | `claude plugin uninstall <name> --scope <scope>`             |
| Add a source  | `claude plugin marketplace add <source>`                     |
| Refresh       | `claude plugin marketplace update`                           |
| Remove source | `claude plugin marketplace remove <name>`                    |

A command that has not finished after 180 seconds is stopped and reported as failed.

### Scopes

The scope is Claude Code's own. **User** installs for every project and every chat: the command runs
in your home folder. **Project** runs in the project's folder, so the plugin lands in that project's
Claude Code settings, for everyone who opens it. A plugin Claude Code already holds in its `local`
scope for the project is managed as it is. The Default project has a folder like any other, so it
takes a project install too.

### Sources

The Store reads these marketplaces, then every other marketplace your Claude Code already knows:

| Source            | Trust     | Holds                                             |
| ----------------- | --------- | ------------------------------------------------- |
| Localix           | Localix   | Plugins from the Localix marketplace              |
| Localix Community | Community | Other people's plugins, one reviewed entry each   |
| Claude plugins    | Official  | Anthropic's `claude-plugins-official` marketplace |
| Claude community  | Community | Anthropic's community marketplace                 |

A Localix source is added to Claude Code the first time you install one of its plugins. A
marketplace you add yourself is Claude Code's too, so `claude plugin marketplace list` shows it.
Search in the Store matches words only.

### Consent

A plugin from a publisher Localix does not verify stops at a plan first: it names the publisher,
says when a marketplace will be added to Claude Code first, and asks you to confirm. Nothing is
installed until you do. A plugin can run commands, hooks and servers once Claude Code loads it, so
read the plan.

### Installs you made elsewhere

The Store asks Claude Code what is installed each time it reads, so a plugin you installed from the
terminal shows up, and a plugin you removed there is gone from the list. Localix keeps no record of
its own.

## Limits

- Localix does not read, convert or run a plugin's skills, agents, hooks, MCP servers or commands.
  Which of them exist and when they run is Claude Code's and your agent's business.
- A plugin installed through the Store reaches a chat that starts afterwards. A chat that is already
  open keeps what it loaded.
- Plugins are Claude Code's format. A mini app is a different thing: see
  [Build a mini app](mini-apps.md).
- A failed command shows Claude Code's own message. Run the same `claude plugin` command in a
  terminal to see more.

## Related guides

- [Build a mini app](mini-apps.md)
- [Store](../features/store.md)
- [Troubleshooting](../getting-started/troubleshooting.md)

## Source of truth

- [The commands](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/claude-plugins/provider.ts)
- [Running `claude`](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/claude-plugins/cli.ts)
- [The sources](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/claude-plugins/sources.ts)
- [The default sources](https://github.com/localixai/localix-studio/blob/main/packages/store/src/default-sources.ts)
