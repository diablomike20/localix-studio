# Mini app tools over MCP

Localix serves the tools and commands of your enabled mini apps to your agent as a Model Context
Protocol (MCP) server named `localix-studio`. Your agent (Claude Code, Codex, or any agent behind
`localixd`) calls the tools like any other MCP tool, and Localix runs them in the mini app's
backend. The commands are the server's prompts, which your agent's chat offers as slash commands.
Localix does not connect to other MCP servers for you: add those to your agent's own configuration.

## What you can do

| Outcome                              | Mechanism                                                                            | Boundary                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Let your agent use a mini app's tool | Enable the mini app in the Store; its tools appear on the server                     | Only the project the chat runs in is asked, by the chat's folder            |
| See what a tool may do               | The tool carries MCP hints: read-only, destructive, idempotent                       | Hints for your agent's permission prompt, not a guarantee                   |
| Run a mini app's command             | Type `/mcp__localix-studio__<app>__<command>` in Claude Code, then what to run it on | The command's prompt is sent with what you typed in place of `${arguments}` |
| Pick up a newly enabled tool         | Start a new chat                                                                     | A chat that was already open keeps the tools it was given                   |

## How it works

When the API starts it listens on a local port and tells `localixd` about the server, with a bearer
token made for that process and the chat's working folder in the `x-localix-cwd` header. Your agent
receives the server when a chat opens, so a chat opened before the app finished starting has no mini
app tools until you start a new one.

Each `tools/list`, `tools/call`, `prompts/list` and `prompts/get` is answered from the mini apps
enabled for the project named by that folder, so a reload shows at once. A command is a prompt named
`<app>__<command>` (a nested name's `:` becomes `_`) with one optional argument, `arguments`. A
tool's failure comes back as a tool error your agent reads, not as a protocol error.

## Limits

- The server speaks MCP's streamable HTTP transport (revisions 2025-06-18 and 2025-03-26) and
  answers `POST` only; it sends no notifications of its own.
- Every request must carry the bearer token, and a request with an `Origin` header is refused, so a
  web page cannot reach the tools.
- The token and the port belong to one API process. Another program on your computer does not get
  them from Localix.

## Related guides

- [Mini apps](mini-apps.md)
- [Projects and chat](sessions-and-projects.md)
- [Build a mini app](../extending/mini-apps.md)

## Source of truth

- [The server and its auth](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mcp-server/routes.ts)
- [What it serves and who asks](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mcp-server/contracts.ts)
- [The protocol handler](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mcp-server/protocol.ts)
