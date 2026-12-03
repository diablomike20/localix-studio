# Manage notifications

The Event Center records what Localix itself has to tell you: installs and updates in the Store, and
problems the app, a mini app or a plugin found. Your agent's own questions and results stay in the
chat. Errors can also interrupt you on supported clients. History is retained by the server until it
is cleared or removed by retention; not every message the interface shows creates an entry.

The answer to something you just did — "Copied", "Nothing to undo", "Branch already exists" —
appears briefly beside the control and is not journaled. A form that already shows its failure does
not add a duplicate generic event.

## What you can do

| Action                  | Mechanism                                                  | Boundary                                                                 |
| ----------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------ |
| Review recent activity  | Open the title-bar bell; entries appear newest first       | The local server shares history with connected windows for the same user |
| See what runs right now | **In progress** at the top of the Event Center             | Live status; it is not history and leaves when the job ends              |
| Apply an offered update | **Update all** or **Restart to update** under **Updates**  | Mini app, plugin and Localix updates only                                |
| Read an entry in full   | Select the row; its body, actions and trace expand         | Expanding an entry marks it read                                         |
| Find an entry           | Search, or filter by status, event type, severity and time | Search syntax is listed behind the **?** in the search field             |
| Manage unread state     | Expand an entry, or select **Mark all read**               | Opening the bell alone does not mark anything read                       |
| Remove history          | Remove one entry, or select **Clear history**              | Clear keeps pending requests and problems that are still true            |
| Control interruptions   | Choose **Always**, **When app is inactive**, or **Never**  | Durable history is unaffected by this choice                             |
| Show an app-icon count  | Enable the waiting count or indicator on the app icon      | Requires the desktop shell and operating-system support                  |

The command palette provides **Event Center**, **Mark all events read**, and **Clear event
history**.

## How it works

### In progress and updates

The top of the Event Center shows what Localix is doing in the background, live: the Store's
installs, updates and removals of mini apps and plugins and the download of a Localix update. Each
row has the package's icon, its name, what is happening ("Downloading · 3.0 MB of 4.8 MB"), a
progress bar and what can be done: cancel, or open the package in the Store.

Under **Updates** are the updates on offer: Localix's own, and the Store's packages of every kind
together, with **Update all**. While anything runs, the bell has a thin ring that fills as the jobs
do and its label says how many tasks are in progress; the unread count stays as it is.

These rows are not history. When a job ends, its owner records one entry: "Installed _Name_",
"Updated 3 mini apps", or "Could not install _Name_" with the reason and **Try again**, which queues
the app again and is settled once it installs.

### What becomes an entry

| Runtime fact                                                                                               | Entry                                | Interrupts             |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------ | ---------------------- |
| A problem the app, a mini app or a plugin found (a file that will not validate, a connection that is down) | One standing entry per subject       | Only when nothing else |
| An action you took that failed, or that needs a decision from you                                          | Error or warning                     | Only an error          |
| Mini apps installed or updated, or an install that failed                                                  | Success, or error with **Try again** | Only a failure         |

Some facts are deliberately not entries: a shell you opened yourself exiting, your agent's replies,
and every answer to your own action that is not a failure (a rename in the file tree, a switched
branch, a copied value, nothing to undo).

### Answers to your own actions

A success, a no-op or a refused input answers the click that caused it, so it is shown there: a
short line beside the control, about four seconds long, that stays while the pointer or keyboard
focus is on it and can carry one follow-up such as **Undo**. When the control is gone by then — a
menu that closed, a keyboard shortcut — the same line appears once on the right of the status bar.
Neither is kept, counted on the bell or the app icon, or sent as a desktop banner, and screen
readers announce it politely without interrupting.

### A failure you already see

When a form shows its own failure under the button you pressed, that is the report: the Event Center
does not add a second, generic entry for the same failed request. A failed request nothing else
reported still gets one entry, worded as what did not happen — "Could not save the change", never
the request's method and path.

### Standing problems

A problem is one entry for as long as it is true. Republishing it does not add rows; when it
changes, the new report replaces the old one; when it is fixed, the entry shows **Resolved**; and if
it comes back, the same entry reopens with a count. A lost connection works the same way: one entry
per outage source, settled when the connection returns, reopened with ×2, ×3 on the next drop.

### Mini apps and plugins that stop working

A set of mini apps that fails to load for a workspace is one entry, settled by the next load that
works; its **Open mini apps** action opens the Store (Mini apps). A plugin that fails to load is its
own entry, which opens the Store (Plugins).

### Entries from mini apps

An entry a mini app published is labelled with that mini app's display name. A mini app backend's
problem, such as a webhook URL that rejects every delivery, is a standing entry per mini app and
source, and its **Open mini app settings** action opens that app's row in the Store (Mini apps).

### Actions on an entry

A choice offered on a failure or warning entry, such as **Try again** after a failed install, stays
available after a reload. **Undo** after a rename belongs to the answer beside the control, not to
an entry.

### Where history lives

The journal lives in the server’s configured SQLite database, normally under `~/.localix`;
`LOCALIX_DB_FILE` can change that location. While the server keeps running, an event can arrive
without a window connected and is available when you return. Reading or clearing an entry propagates
to connected windows for the same user.

A client-originated problem can appear locally while the server is unreachable. The client buffers
up to 1,000 unacknowledged journal operations and attempts to replay them when the server returns.
Oldest operations are dropped beyond that cap. Reload recovery uses browser local storage and is
best-effort; this buffer is not an unlimited delivery guarantee. Connected clients retry failed
delivery with backoff from two seconds up to one minute. Invalid batches are dropped. The server
retains operation IDs for seven days; replay after those receipts are pruned may apply an old
operation again.

Reconnecting retrieves the current journal state, not every historical transition. If the saved
cursor predates retained events, the client reloads the current inbox; a server cursor behind the
client's triggers a reload from zero. Catch-up rows update history without interrupting you. Native
banners are considered for eligible live entries or this window's newly acknowledged events.

### Retention

Entries that no longer need action become eligible for removal 30 days after their last occurrence.
Cleanup runs when the server starts and then daily. It also trims each user’s journal to 5,000
entries: oldest non-pending entries go first, followed by oldest pending entries if necessary.
Waiting requests and unresolved problems get priority, not permanent protection from that cap.

The bell’s client projection holds at most 200 entries and preferentially keeps pending work. It is
not always the newest 200 rows or a complete view of server history. Replaying the same lifecycle
event does not add a row or reset its read state.

## Configuration

### Web and desktop

| Setting                           | Values                                  | Default              | Effect                                                     |
| --------------------------------- | --------------------------------------- | -------------------- | ---------------------------------------------------------- |
| **Notify me**                     | Always, When app is inactive, Never     | When app is inactive | Controls interruptive channels                             |
| **Waiting count on the app icon** | On or off                               | On                   | Counts what waits on you where the desktop badge API works |
| **Terminal compatibility**        | Automatic, OSC 9, OSC 777, Audible bell | Automatic            | Stores a preference; current UI emits no terminal signals  |

Notification preferences use browser local storage for the current app/profile. They are separate
from the shared server journal and can differ between clients.

### Terminal compatibility

The advanced setting stores a terminal-protocol preference. The current web/desktop notification
path only delivers native banners; changing this setting does not make it emit terminal signals.

The shared notification package provides OSC 9, OSC 777 and BEL adapters for hosts that connect
them. Its automatic detection requires a TTY, `TERM_PROGRAM=WarpTerminal`, and a non-empty
`WARP_CLIENT_VERSION`, and selects OSC 777. Other terminal emulators require an explicit method.

## Limits

- A button that runs code in the window that showed it, such as **Undo** or a problem's **Open**,
  exists only in that window and is gone after a reload; the entry itself stays.
- Browser-only clients keep the Event Center without native desktop banners. The desktop shell
  delivers native banners when the OS permits them; the web/desktop notification path has no pop-up
  toast. Brief control feedback has no journal history. Successful completions and ordinary warnings
  do not interrupt, even with **Notify me → Always**.
- Interruption is age-limited independently of history: an older event can remain in the journal
  without producing a banner. Catch-up history does not interrupt even when recent. **Always**
  changes focus policy, not this age limit.
- Desktop banners contain title and body only. Retry and source navigation stay in the Event Center.
- The app icon badge counts what waits on you, not unread history, which stays on the bell. Windows
  has no numeric badge; the shell shows a red-dot overlay instead.
- Native delivery depends on operating-system permission. The shared terminal adapter's automatic
  detection recognizes Warp only.
- The routing contract accepts a quiet flag, but there is no user-facing quiet schedule or
  do-not-disturb control.

## Related guides

- [Store](store.md)
- [Your first session](../getting-started/first-session.md)

## Source of truth

- [Notification contracts](https://github.com/localixai/localix-studio/blob/main/packages/notifications/src/contracts.ts)
- [Event normalization](https://github.com/localixai/localix-studio/blob/main/packages/notifications/src/events.ts)
- [Channel policy](https://github.com/localixai/localix-studio/blob/main/packages/notifications/src/policy.ts)
- [Event Center](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/ui/notification-center/NotificationCenter.tsx)
- [Client journal delivery](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/journalDelivery.ts)
- [Mini app install reporting](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/notifications/producers/mini-app-installs.ts)
- [Retention priority and caps](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/notifications/retention.ts)
- [Cleanup schedule](https://github.com/localixai/localix-studio/blob/main/apps/api/src/bootstrap.ts)
- [Client projection cap](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/core.ts)
- [Offline operation buffer](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/outbox.ts)
- [Server journal](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/notifications/journal.ts)
- [Window copy of the journal](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/journal.ts)
- [Interruption in the window](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/interruption.ts)
- [Notification preferences](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/prefs.ts)
- [Answers to your own actions](https://github.com/localixai/localix-studio/blob/main/packages/kit/src/feedback/action-feedback.tsx)
- [Failure headlines](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/notifications/operationPhrases.ts)
- [Terminal adapters](https://github.com/localixai/localix-studio/blob/main/packages/notifications/src/terminal.ts)
