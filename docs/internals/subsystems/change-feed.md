# Change feed

The change feed tells consumers what changed, once, for every consumer: the relay that pokes clients
and the followers that act on a project's removal (listed below). Producers depend only on a
registry's types; consumers each read at their own cursor.

The engine is the `@localixai/change-feed` package (`packages/change-feed/src/index.ts`): notices,
recording, consumers and a test kit. The API keeps what is its own: the core registry, the mini app
streams and the retry policy (`apps/api/src/features/changes/retry.ts`).

## Notices

A notice is thin — `{ entity, op, ref }` — never the entity's state; a consumer reads what it needs
from the owner, so delivery is at least once and a duplicate does no harm.

| Op               | Meaning                                                                          |
| ---------------- | -------------------------------------------------------------------------------- |
| `upserted`       | Created or changed: re-read it                                                   |
| `deleted`        | Gone: the `ref` carries what cleanup needs                                       |
| `resync`         | Anything of this kind may have changed (files edited outside the app): reconcile |
| `parent-deleted` | Delivered, never recorded: a parent in the registry's `cascades` was deleted     |

The core registry (`features/changes/core-entities.ts`) declares each kind's ref schema and its
cascades (none today). A consumer's handlers are typed over the whole registry, so a kind added to
it fails to compile until every consumer gives it a handler or `'ignore'`.

## Kinds and consumers

| Kind                   | Owner records it                                          | Consumers                           |
| ---------------------- | --------------------------------------------------------- | ----------------------------------- |
| `project`              | Created, moved, renamed, deleted, restored                | Relay, project followers, mini apps |
| `user.profile`         | Interface settings written, in the profile's transaction  | Relay                               |
| `secret`               | A vault item created, rotated, edited or removed, by key  | Relay                               |
| `system.toggle`        | A host control switched                                   | Relay                               |
| `mini-app`             | Installed, updated, removed or reconfigured, by name      | Relay                               |
| `mini-app.marketplace` | A marketplace added or removed, or its kept trust, by URL | Relay                               |
| `mini-app.updates`     | Whether an installed mini app updates on its own, by name | Relay                               |
| `capability.rule`      | Every rule-list write, by agent, in its transaction       | Relay                               |

The consumers are subscribed in `apps/api/src/bootstrap.ts`:

- `relay` (`features/realtime/relay.ts`) is the projector from notices to client topics. Each kind
  names the topics it invalidates, and a `mini-app` notice also moves the capability revision.
- `project-followers` tells localixd's host the project folders changed and, when a project was
  deleted, forgets its notification rows and discards its mini apps' data.
- A mini app follows the core's project deletions read-only (`features/changes/core-deletions.ts`),
  as a consumer named `mini-app:<app>:<consumer>`; it never records on the core stream. Its own
  notices go on its own stream (`features/changes/mini-app-host.ts`).

## Producing

`recordChanges(trx, stream, changes)` (`packages/change-feed/src/record.ts`) writes inside the
producer's own transaction: one small INSERT, so a notice exists exactly when its change committed.
It never throws — a failure is logged, SQLite undoes that one statement, the producer's write
commits, and the consumer's reconcile closes the gap. Core producers call `recordCoreChanges`
(`features/changes/core-entities.ts`). The capability revision (`features/capabilities/revision.ts`)
is one counter for "what is visible changed": a rule write bumps it itself, once, after its
transaction; `capabilitiesChanged()` is the one entry point a service mutation uses, and it does not
bump again inside a mutation that already did.

## Consuming

`createChangeFeed` (`packages/change-feed/src/feed.ts`) holds one stream's consumers. Each consumer
(`packages/change-feed/src/consumer.ts`) wakes a moment after a write, reads pages of 100 past its
cursor, yields to the event loop between pages (`bun:sqlite` is synchronous), and moves its cursor
in `change_cursors`. A handler that throws is retried from the same notice after the host's retry
delay; after five attempts the notice is kept as a dead letter and the consumer moves on. A
malformed row is skipped. Notices every consumer has read are pruned after a day; a cursor nobody
moved in a month is dropped.

The notification journal shares the producing side's single writer (`lib/batch-writer.ts`): one
writer, a batch per transaction, a poisoned job losing only itself, outcomes reported after commit.

## Related guides

- [Architecture prospectus](../architecture/README.md): the change-feed architecture, its rules and
  the planned packages.
- [Pattern notes](../architecture/patterns/README.md): the published patterns this subsystem
  implements.
