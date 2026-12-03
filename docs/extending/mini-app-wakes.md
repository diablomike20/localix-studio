# Wake a project's chat from a mini app

A mini app can start a turn in the chat open in a project when something happens that the agent
should act on — a person moves in the mini app's view, or a condition the mini app watches comes
true. The agent answers through the mini app's own tools. A turn-based game mini app is the
reference: each project has its own board, a move on it wakes that project's chat, and the agent
replies through the mini app's one tool, with action `move`. A single tool with action dispatch
keeps the mini app's callable surface compact. The turn-based games in the
[Localix marketplace](https://github.com/localixai/localix-marketplace) show the variations on that
shape:

- **A larger move.** The wake lists the legal moves, and the agent answers with one of them through
  the game's tool; it can also resign a lost game.
- **Hidden information.** During play the wake uses the agent's view and hides the user's pieces;
  completed games reveal both sides.
- **A sealed opener.** The wake carries the user's move as a digest, and the mini app commits both
  moves with [sealed moves](sealed-moves.md) helpers and reveals them together.
- **Rules from a library.** The game takes its rules from a library, behind one module. Its wake
  lists the legal moves with the position, and the agent answers through the game's tool.

## Terminology

| Term         | Meaning                                                        | Boundary                                                   |
| ------------ | -------------------------------------------------------------- | ---------------------------------------------------------- |
| Wake         | One turn a mini app asks for, through `ctx.host.wake`.         | Available on the backend load only, where routes live.     |
| Answer tools | The mini app's own tools the woken turn answers with.          | Only tools this mini app registered; any other is refused. |
| Key          | A name that makes a repeated wake the same delivery.           | Joins a wake still waiting for its turn; not a receipt.    |
| Outcome      | Queue admission: `delivered`, `missed`, `refused` or `failed`. | A delivered wake is not proof of an agent answer.          |

## What you can do

| Task                                    | Mechanism                                                                                                                                            | Boundary                                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Wake the chat of your view's project    | The view sends `?projectId=` from `useWorkItemProjectId()`; the route calls `ctx.host.wake({ userId: c.env.userId, projectId: c.env.projectId, … })` | Wake-only: a mini app cannot read the chat.                                          |
| Name the tools that answer the event    | `tools: ['my_tool']` on the request                                                                                                                  | At most six distinct names, each one this mini app registered.                       |
| Make a double click one wake            | `key: '<something stable for this event>'`                                                                                                           | Letters, digits and `.:_-`, up to 120 characters.                                    |
| Decide what happens when nobody answers | Read the outcome                                                                                                                                     | `missed`: no chat is open in the project; `refused`: the request broke the contract. |

## How it works

1. The route calls `ctx.host.wake({ userId, projectId, message, tools, key })`. The host checks the
   request: a nonempty trimmed message of at most 2,000 UTF-16 code units, a well-formed key, and
   only tools this mini app registered on its latest load.
2. The host frames the message with a line saying which mini app sent it, that the person did not
   type it, and which tools answer it, named as the agent sees them (`<app>__<tool>`), then sends it
   into the localixd chat open in Studio for that project as the person's next message.
3. The call answers the outcome. The mini app records it — a game shows "thinking" or the reason —
   so a view never waits for an answer nobody was asked for.

`c.env.projectId` reaches the route only for a project the user owns. A request naming an unknown
project arrives with `''`, so a route that needs a project refuses it before touching any data.

Wake for events the agent did not cause. A mini app tool must never wake the chat: the agent's call
would wake the agent, whose next call would wake it again.

`delivered` means the chat took the message. It does not wait for the agent to execute an answer
tool or verify its result. Track the operation's own state and handle a missed or refused wake
separately; the host does not retry delivery.

## Limits

- The host remembers the last 256 keys: within them a repeated key is one delivery. Use a distinct
  key per event, rather than treating it as a permanent completion receipt.
- A mini app loaded in several scopes owns the union of its tools there.
- A wake without a `projectId` cannot be delivered; a view that belongs to no project should say so.

## Related guides

- [Build mini apps](mini-apps.md)
- [Build workbench UI](mini-app-ui.md)

## Source of truth

- [The SDK contract](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/host-services.ts)
- [The host side](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/mini-app-wake.ts)
- [The marketplace's turn-based games](https://github.com/localixai/localix-marketplace/tree/main/mini-apps)
  are reference mini apps for this shape
