# Notifications subsystem

The notifications subsystem records every fact the Event Center shows in ONE server-side journal,
and lets each window keep a synced copy of it and decide whether to interrupt. Use this page when
adding a producer, a topic, a transport, a retention rule, or a sync boundary.

## The journal

| Part          | Where                                                               | Rule                                                                    |
| ------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Event log     | `notification_events` (append-only, `seq` = sync cursor)            | One row per state change; `seq` is an SQLite rowid and survives restart |
| Projection    | `notification_inbox` (one row per user and subject key)             | Written in the same transaction as the event that changed it            |
| Transitions   | `apps/api/src/features/notifications/projection.ts`                 | Pure; a fact that changes nothing writes nothing, which is idempotency  |
| Write path    | `apps/api/src/features/notifications/journal.ts`                    | `record`/`settle` never await or throw; one in-process writer drains    |
| Client writes | `POST /rpc/notifications/ops`, op ids in `notification_op_receipts` | A resent op (the window's outbox) is a no-op                            |
| Reads         | `GET /rpc/notifications?since=<seq>` and `n` socket frames          | A cursor below the retained `floor` gets the whole inbox                |
| Retention     | `apps/api/src/features/notifications/retention.ts`, daily           | 30 days for rows that need nothing; at most 5 000 rows, settled first   |
| Ownership     | `apps/api/src/features/notifications/ownership.test.ts`             | Only the feature names the tables; a planted direct write must fail     |

A fact's `key` is its identity, derived from what it is about (a standing condition's subject such
as `lsp:<server>:<root>`, or the hash of the mini apps an install batch names), never from the
moment. Text is scrubbed of vault values and token patterns before it is stored. A change is
published to the user's windows only after it commits. The window never holds the record: it holds a
projection cache, the callbacks it created (`overlay.ts`), and an outbox for ops the server has not
acknowledged.

## Terminology

| Term               | Meaning                                                             | Boundary                                                              |
| ------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Event              | Severity, source, persistence, actions, dedupe key, and lifetime    | It contains no renderer callback, terminal escape, or desktop command |
| Envelope           | One event paired with a unique delivery id and occurrence timestamp | Replay must supply the original fact time for lifetime checks         |
| History            | The server notification journal, one inbox row per fact key         | A window holds a projection cache of it, never the record itself      |
| Interruption       | Toast or native banner                                              | Only errors; web has no toast                                         |
| Standing condition | An entry keyed by what is wrong, not by when it happened            | Settled when it stops being true; reopened when it returns            |
| Condition          | `always`, `unfocused`, or `off`                                     | It controls interruption and never removes durable history            |
| Transport          | A host adapter for `history`, `toast`, or `native`                  | Unsupported actions degrade to title and body                         |

## Event class → channel (the standard)

Every fact a person is told about belongs to exactly one class, and the class decides where it goes,
how loud it is and how it is worded. A new producer picks its row here before it picks a title.
Studio runs no agent of its own, so what waits on the person (an approval, a question) is the
chat's, shown in the chat; the journal holds what the workbench itself has to say.

| Class                                                             | Channel                                                                               | Severity                                    | Persistence | Wording                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------- | ----------- | ----------------------------------------------------------- |
| System condition (language server, mini app, realtime connection) | One standing journal row, plus the surface's own problem line and the settings rollup | `error` = unavailable, `warning` = degraded | Until fixed | "Could not connect to …" / "… stopped"; at least one action |
| Something finished that the person asked for (a mini app install) | Journal                                                                               | `success` / `error`                         | Durable     | Past tense; a failure is "Could not …" with the reason      |
| Feedback to the person's own action (success, no-op, validation)  | Transient feedback at the control                                                     | `info` / `success`                          | Ephemeral   | Short, no full stop                                         |
| The person's own action failed                                    | The control's problem line when it has one, else a journal row, never both            | `error`                                     | Durable     | "Could not <verb> <object>", the reason, an action          |
| Form validation                                                   | Field error with `aria-invalid`                                                       | `error`                                     | View state  | A sentence about the field                                  |
| Background progress                                               | Status bar and the surface's own strip                                                | Any tone                                    | Live        | Present progressive                                         |

Rules that make the table hold:

- **One tone vocabulary.** `neutral | info | success | warning | error` (`StatusTone` in
  `packages/mini-app-sdk/src/ui/status-items.ts`) is what a status item, a diagnostics fact and a
  settings meta line all say.
- **One row per problem.** A condition is keyed by what is wrong and settles when it stops being
  true; a second failure of the same thing raises no second row.
- **Recovery is typed.** `open-settings:<tab>[/<anchor>] | open-store:<kind>[/<id>]`, resolved to
  `localix://` destinations by `apps/api/src/features/notifications/recovery.ts` (exported as
  `@localixai/api/recovery`). A condition cannot be raised without at least one action:
  `ConditionRaise.actions` is a non-empty tuple. A mini app's problem on its own screen is a neutral
  pointer to the same settings row its condition carries, not a second warning.

## What you can do

| Operation                     | Mechanism                                                          | Boundary                                                                |
| ----------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Add an application fact       | `applicationConditionEnvelope` or an application event with a key  | High-frequency stream frames remain outside the notification vocabulary |
| Retain activity across reload | The server journal holds every row; each window syncs a copy of it | Callback actions stay in the window that made them                      |
| Interrupt on errors           | Shared policy selects toast or native channels                     | Success and ordinary warnings remain history-only                       |
| Survive reconnect replay      | Stable semantic keys deduplicate repeated lifecycle facts          | Producers must forward the server occurrence time                       |

User-facing controls and Notification Center behavior belong to
[Manage notifications](../../features/notifications.md).

## How it works

### Normalize facts

The event factory assigns a topic, severity, source, declarative actions, dedupe key, dedupe window,
and interruption lifetime. What the server records today is application facts:

| Trigger group         | Topics                                                       | Failure boundary                                                              |
| --------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Application operation | `application.notification`                                   | The caller supplies severity, title, and optional body                        |
| Standing condition    | `application.notification`, id `application.condition:<key>` | `applicationConditionEnvelope`; the caller derives the key from what is wrong |

A chat's turns and questions belong to the chat: they are not notifications.

### Record facts on the server

The server records into the notification journal where a fact happens, so a closed window still
learns it (`apps/api/src/features/notifications/`). One ordered lane carries every write, so a
settle recorded right after a raise cannot overtake it.

| Fact                                         | Where it is raised                                                                                                      | Key                                                                             | Settles when                                      |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------- |
| Mini apps installed or updated, or one fails | `producers/mini-app-installs.ts`, per batch of outcomes                                                                 | a hash of the batch's apps, or the failed app and its version                   | Never by itself; the person clears it             |
| A language server failed                     | `conditions/lsp.ts`, from the language server manager (`start` or `crash`)                                              | `lsp:<serverId>:<rootDir>`                                                      | The server reports ready again                    |
| A mini app is broken                         | `conditions/mini-apps.ts`: its backend did not load, a subsystem was rejected, a channel crashed, it reported a problem | `mini-app:<name>:<part>:…`, `mini-apps:load:<projectId>`, `mini-apps:reconcile` | The part works again, or no scope enables the app |

A project that is removed takes its rows with it (`notifications.forgetProject`).

### Select channels

`notificationChannels` first retains durable history when a history transport exists. It then
applies the interruption lifetime, quiet flag, attention test, condition, and focus state in that
order. An expired, quiet, disabled, or focused event can therefore enter history without producing a
toast or native banner.

The attention test returns true for severity `error`. The web and desktop app has no toast
transport: its interruption is the desktop native banner, decided in the window
(`apps/ui/src/shared/lib/notifications/interruption.ts`), because only the window knows its focus.
It asks only for a row that OPENS by a change delivered live (an `n` frame, or the answer to this
window's own op); a catch-up read is history and never interrupts.

A fact this window raised states its own wish (`nativeKind`, or none: an outage stays in the app).
Setting the condition to `always` bypasses the focus check; it does not make successful completions
or ordinary warnings interruptive.

Unknown focus delegates the final decision to the window that delivers the banner.

### Keep a window's copy of the journal

The Event Center renders a projection cache of the server inbox
(`apps/ui/src/shared/lib/notifications/journal.ts`), in three layers:

| Layer   | Holds                                                                 | Owner        |
| ------- | --------------------------------------------------------------------- | ------------ |
| rows    | what the server confirmed, each key at the highest `seq` seen for it  | `journal.ts` |
| pending | ops this window made and the server has not answered, replayed on top | `outbox.ts`  |
| overlay | process-local callbacks ("Undo", "Open board.json:7"), merged in last | `overlay.ts` |

**Sync** (`inboxSync.ts`, `journalDelivery.ts`). The server keeps no replay ring for the `n` frame,
so on every socket connect the window reads `GET /rpc/notifications?since=<cursor>`; the frame
subscription already exists by then, so a change committed between the two arrives both ways and the
per-key `seq` rule applies it once. A `full` answer (a first read, or a cursor below the retained
`floor`) replaces the copy, keeping any row that arrived live after the snapshot. A server whose
cursor is behind the window's (a reset `~/.localix`) is read again from zero. A live frame advances
the cursor only after its connection's catch-up read has landed.

**Ops** (`store.ts`). Every mutator — raise, settle, read, read-through, remove, clear — is applied
at once through the optimistic transitions in `core.ts` and sent as a `ClientJournalOp`. The same
transitions answer what an arriving raise does to the rows on screen:

| Arriving raise                                                   | Result                                                        |
| ---------------------------------------------------------------- | ------------------------------------------------------------- |
| Same key as an unsettled row (replay, republished condition)     | The existing row is kept unchanged, read state included       |
| Same key as a SETTLED standing condition                         | The row reopens on top, unread, with its occurrence count + 1 |
| An anonymous application event identical to one within 5 minutes | Coalesced into that row with an occurrence count              |

The server's projection makes the authoritative call and its answer replaces the optimistic row in
the same step the op leaves the outbox.

**Outbox** (`outbox.ts`). An op the server has not answered stays in a `localStorage` delivery
buffer (capped at 1,000) and is resent on the next connect or after a backoff, with its original
`occurredAt` and `id`, so a resend after a lost answer is a no-op. A batch the server rejects as
malformed is dropped. The journal's own requests are excluded from HTTP tracing
(`httpInstrumentation.ts`): reported, each failed POST during an outage would raise another fact.

The rendered list is newest-first and capped at 200 rows by `trimToCap`, which drops the oldest
SETTLED rows first: a pending request or a standing condition outlives newer noise. Opening the
Event Center does not mark anything read; expanding a row, running its action or opening its source
does.

Operation receipts are retained for seven days, independently of thirty-day journal retention. After
pruning a receipt, the same client operation ID can be accepted again; exactly-once replay is not a
permanent guarantee. Failed delivery retries at 2–60 seconds while connected. Invalid batches are
removed from the outbox rather than retried. Catch-up reconstructs current inbox rows and removals,
not each intermediate event state.

### Conditions and request failures

[Notification problem contracts](notification-problems.md) define condition keys, recovery, request
attribution, duplicate suppression, wording, and mini app labels. A problem's journal row must
identify the failure it reports and settle when its owning condition clears.

## Configuration

### Shared policy

| Control                | Values                       | Default     | Boundary                                 |
| ---------------------- | ---------------------------- | ----------- | ---------------------------------------- |
| Notification condition | `always`, `unfocused`, `off` | `unfocused` | Controls interruption only               |
| Event Center cap       | 200 entries                  | 200         | Oldest settled entries are removed first |

### Trigger windows

| Trigger                  | Interruption lifetime | Dedupe window |
| ------------------------ | --------------------: | ------------: |
| Application notification |            10 minutes |    30 seconds |
| Standing condition       |            60 minutes |    60 minutes |

## Limits

- A window's callback actions live only in that window's memory: another window, and the same window
  after a reload, shows the row without them. Navigation actions survive, being `localix://` links.
- A delivery hint (`nativeKind`) is known only to the window that raised the fact; another window
  decides its banner from the row's topic and severity alone.
- Interruption needs a first catch-up read: a frame arriving before it is recorded without a banner,
  because nothing can tell a new row from one this window has not seen yet.
- Desktop native delivery sends title and body only. Actions remain in the Event Center.
- Mini app attribution reads the call stack. A publish that runs after an `await` outside
  `runMiniAppAction`, or from a React effect in the shared `useProblemReport` hook, has no mini app
  frame on the stack; problem reports then fall back to their `scope`, toasts to no label.
- Native banners still depend on shell support and operating-system permission; nothing can prove
  that the operating system displayed one.
- The policy accepts a quiet flag, but no user-facing schedule or do-not-disturb configuration owns
  it today.
- The web app dedupes by journal key on the server.

## Related guides

- [Notification problem contracts](notification-problems.md)
- [Manage notifications](../../features/notifications.md)

## Source of truth

- [Domain types and defaults](../../../packages/notifications/src/contracts.ts)
- [Channel selection](../../../packages/notifications/src/policy.ts)
- [Notification commands](../../../apps/ui/src/shared/lib/notifications/runtime.ts)
- [Web preferences](../../../apps/ui/src/shared/lib/notifications/prefs.ts)
- [Optimistic transitions](../../../apps/ui/src/shared/lib/notifications/core.ts)
- [Window copy of the journal](../../../apps/ui/src/shared/lib/notifications/journal.ts)
- [Sync and op delivery](../../../apps/ui/src/shared/lib/notifications/journalDelivery.ts)
- [Op outbox](../../../apps/ui/src/shared/lib/notifications/outbox.ts)
- [Callback overlay](../../../apps/ui/src/shared/lib/notifications/overlay.ts)
- [Client facts](../../../apps/ui/src/shared/lib/notifications/clientFacts.ts)
- [Live interruption](../../../apps/ui/src/shared/lib/notifications/interruption.ts)
- [Transport incidents](../../../apps/ui/src/shared/lib/notifications/journalIncident.ts)
- [Server conditions](../../../apps/api/src/features/notifications/conditions/condition.ts)
- [Language server conditions](../../../apps/api/src/features/notifications/conditions/lsp.ts)
- [Mini app conditions](../../../apps/api/src/features/notifications/conditions/mini-apps.ts)
- [Headline wording guard](../../../apps/ui/src/shared/lib/notifications/wording.test.ts)
- [Mini app install facts](../../../apps/api/src/features/notifications/producers/mini-app-installs.ts)
