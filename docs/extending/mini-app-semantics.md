# Search index, the agent and change feed

A mini app backend can put its own items in the search index and find them by their words, rank a
few texts against a query, ask the project's chat agent for a turn, and follow its own changes on
the host's change feed.

## Index your items

Register a source with `ctx.semantic.registerSource`: a collection name, a `label`, a `version`, and
`scan`/`read` over your items. The host keeps no copy: it pages through your source when a query
asks. Your collections are namespaced `mini-app:<name>:<collection>`, with your mini app's name, so
you can neither read another's nor have yours read, and each is searched alone.

## Query by words

The index is lexical: it matches words and runs no model.
`query(userId, collection, text, { scope })` matches the words of each item's title and text and
answers with matches carrying `cosine` (the share of the query's words the item holds), `z` and
`gate`; a match counts when `z >= gate`, which is when it holds at least half of the words.
`status()` is always ready, and `embed` returns `null`. Some names keep an older spelling (`cosine`,
`embed`) so a mini app written against them still builds.

## Compare a few texts

`rank(query, candidates)` scores a handful of `{ key, text }` candidates by the share of the query's
words each holds, without storing anything, and returns them best first. Use it to pick the closest
option or route an item.

## Ask the agent

Studio has no model of its own: a mini app has something understood only by the project's chat
agent. `askAgent(ctx, { userId, projectId, message, tools })` from `@localixai/mini-app-sdk/backend`
starts a turn of that chat: `message` says what happened, and `tools` are your own tools the agent
answers with. Use it for events the agent did not cause, such as a click or a timer, never from your
own tool, whose call would wake the agent again. It answers `missed` with the reason when the load
cannot wake a chat, so your own deterministic path always runs. In a tool the agent is reading
already: when it can name the answer, take it as the tool's input.

A game's other side is always the agent in the project's chat. `createTurnTable` from the same entry
point keeps one game per project: give it the rules (whether the agent owes a turn, the position's
key, the message and tools of the agent's turn) and it keeps the game and wakes the agent once per
position, with `remind` to ask again. The board shows the wait with `agent-wait`; show a wake that
did not land with `GameProblem` from `@localixai/kit/game-status`, over the board, with Ask again as
its action. The games of the Localix marketplace are the examples.

## Follow your own changes

`ctx.host.changes` records thin notices on your stream, `mini-app:<name>`: `upserted`, `deleted`, or
`resync` for "any of this kind may have changed". `record` never throws.
`subscribe(consumer, handler)` reads them at a cursor that survives a restart; a handler that throws
is retried from the same notice.

`followCoreDeletions(consumer, handler)` reads the core's deletions the same way, read-only, with
the ref only (`CoreDeletion`). Use it to clean up what you kept about something that is gone.

This feed is durable and for backend consumers. To refresh an open view after a store write, use the
store change feed instead; [Mini app synchronization](mini-app-sync.md#two-change-feeds) explains
the split.

## Example

```ts
const host = ctx.host
host?.semantic?.registerSource({
  collection: 'cards',
  label: 'Cards',
  version: 1,
  scan: async (cursor, limit) => listCards(cursor, limit),
  read: async (keys) => readCards(keys),
})
// A card was saved: tell anything following your stream.
host?.changes?.record({ entity: 'card', op: 'upserted', ref: { id: card.id } })

// Which column does a new card belong in? The column sharing most words, else the inbox.
const column =
  (
    await host?.semantic?.rank(
      card.title,
      Object.entries(columns).map(([key, text]) => ({ key, text })),
    )
  )?.ranked[0]?.key ?? 'inbox'

const stop = await host?.changes?.subscribe('digest', async (change) => {
  if (change.op === 'resync') await rebuildDigest()
  else await refreshDigest(change.ref.id as string)
})
```

## Availability

`ctx.semantic` is on the context of every load; `ctx.host.wake`, which `askAgent` uses, only on the
backend's own load, where the routes live. Types:
[`semantic.ts`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/semantic.ts),
[`judgment.ts`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/judgment.ts),
[`turn-table.ts`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/turn-table.ts),
[`changes.ts`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/changes.ts).
