# Client/server interaction and workspace synchronization

Localix has one runtime and database per installation. Each native workspace has its own webview,
React state, HTTP client and multiplexed `/rpc/ws` connection. Opening a native tab creates a
workspace, not a backend. The shell prepares and starts the runtime in `src-tauri/src/lib.rs`;
`workspace_windows.rs` copies the shared initialization script into each new view. Runtime status
and the attested API port are delivered to every workspace by `sidecar.rs`; a newly opened view also
requests that status through `runtimeReady.ts`.

## Interaction map

```mermaid
flowchart LR
  A[Workspace A] -->|Typed HTTP reads and mutations| H[Hono routes]
  B[Workspace B] -->|Typed HTTP reads and mutations| H
  A <-->|One multiplexed socket| W[Realtime transport]
  B <-->|One multiplexed socket| W
  H --> S[Domain services]
  W --> S
  S --> D[(SQLite / filesystem / runtime registries)]
  S -->|Change notice in the owner's transaction| F[Change feed]
  F --> R1[Relay]
  R1 -->|resources.changed poke| W
  W --> C[Per-workspace resource scheduler]
  C -->|Read then apply if still current| M[Domain read models]
  W <-->|Chat pages| L[localixd host]
```

| Boundary                  | Owner                                                                   | Contract                                                                                                            |
| ------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| API address and readiness | Native shell; `shared/lib/runtimeReady.ts`                              | One attested runtime endpoint; reconnect waits for runtime readiness.                                               |
| HTTP                      | `shared/api/internal.ts` and domain client modules                      | Typed Hono RPC, centralized credentials, error classification and instrumentation.                                  |
| The socket                | `shared/api/eventSocket/`, `features/realtime/ws.ts`                    | One connection per window: reference counted, reconnect backoff, scope declarations and RPC correlation.            |
| Workspace frames          | `realtime/workspace-stream.ts`, `workspace-events.ts`                   | One typed union (`resources.changed`, `fs.changed`, `lsp.*`, terminal state). Live only: nothing is replayed.       |
| Shared resource changes   | `realtime/resources.ts`                                                 | `resources.changed` names read models, without transmitting private entity data.                                    |
| Mutation announcements    | `realtime/relay.ts`                                                     | Owners record a change notice in their transaction; the relay maps each notice kind to the topics it pokes.         |
| Read coordination         | `shared/api/resourceSync.ts`, `resourceSyncTransport.ts`                | Coalesce bursts; one read in flight per adapter; skip superseded results; bounded retries.                          |
| Feature adapters          | `app/workspaceResourceSync.ts` and feature hooks                        | The application binds resources to their owning stores. Shared code never imports feature stores.                   |
| Chat pages                | `features/localixd/host.ts`, `bridge.ts`                                | The shared chat's messages and Studio's commands travel the same socket as JSON; the daemon holds the conversation. |
| Notification delivery     | Server notification journal and `shared/lib/notifications/inboxSync.ts` | Durable journal cursor plus live `n` frames on the existing socket.                                                 |
| Mini app streams          | WS frame registry and mini app SDK                                      | Registered tagged frames on the same socket; mini app snapshots and recovery remain owned by the mini app.          |
| Terminal bytes            | Terminal service and terminal transport                                 | Dedicated PTY stream; high-volume bytes do not enter the resource pokes.                                            |

## State ownership and synchronization

| Read model              | Mutation/read boundary                              | Cross-workspace behavior                                                                                                                                                                   |
| ----------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Projects                | Projects service                                    | Create, resolve/revive, edit and soft deletion invalidate `projects`. A project that left the list closes its tabs and chats in every window.                                              |
| Account preferences     | User profile service                                | Committed profile changes invalidate `profile` in browser and native workspaces alike. Pending local edits retain the profile merge policy.                                                |
| Capabilities            | Capability snapshot, mini app and plugin hosts      | One document owns tools, plugins and mini apps. Shared invalidation marks all scopes stale; mounted readers load their scope. Plugin and mini app changes announce after host convergence. |
| Mini apps and the Store | Mini app and Store services                         | `mini-apps`, `mini-app-marketplaces`, `store` and `store-sources` name the installed list, the catalogs, the Store's listings and its sources.                                             |
| Vault                   | Secrets service                                     | Metadata changes invalidate visible lists, item version caches and audit views. Secret values use their existing isolated APIs.                                                            |
| System controls         | System toggle service                               | Process-wide controls invalidate `system`; mounted readers refresh.                                                                                                                        |
| Files and diagnostics   | File watcher and LSP frames on the workspace stream | `fs.changed` and `lsp.*` reach the windows watching the project. A resource-list invalidation does not reload editor bodies.                                                               |
| Chats                   | `localixd`                                          | The daemon owns every conversation and its history; Studio keeps no copy of it. A chat tab is a window's own layout.                                                                       |
| Mini app business data  | Mini app HTTP/WS contributions                      | Each contribution owns its payload, subscription and recovery; core does not interpret mini app records.                                                                                   |
| Layout and navigation   | Each workspace                                      | Focus, main workspace selection, grid layout and open tabs remain window-owned. Data synchronization never selects a newly created chat in another window.                                 |

This separates shared facts from view choices. A renamed project updates everywhere; the other
window's active project stays its own. An account preference updates everywhere; invalidation events
contain no private values.

## Event and read ordering

1. Persist a mutation through the owning service. The owner records its change notice in the same
   transaction; the relay publishes only after the notice commits.
2. Deliver through the existing socket. A `resources.changed` poke reaches every connection of the
   user; frames of one project reach the sockets watching it.
3. For an invalidated read model, schedule one refresh for a burst of changes. If another change
   arrives during its read, discard that result and perform one follow-up read.
4. Reconcile on every connection, including the first one. The server replays nothing to a new
   socket, so every open re-reads what each surface shows, and the connected read closes the gap
   between the initial HTTP bootstrap and the socket.
5. A disconnect or unmount invalidates outstanding results and aborts cancellable reads. A failed
   read retries on a short schedule, then reports the failure; a later invalidation or connection
   can retry.

There is no claim of distributed exactly-once execution: RPC failures and redelivered notices need
their existing idempotency and conflict policies. Snapshots may overlap live frames, so a read
applies only if it is still current, and capability reads carry per-scope generations so a retired
request cannot populate a newly invalidated cache.

## Mini app read models

Core's resource scheduler and mutation observer delegate to the mini app SDK. Mini apps use the same
invalidation and authoritative-read rules through scoped file/store feeds; their domain operations
and draft merges retain ownership. See the [authoring contract](../extending/mini-app-sync.md) for
source coverage and justified fallback timers.

## Extending the model

For a new shared read model, add its key in `realtime/resources.ts`, map its notice kind in
`realtime/relay.ts`, and register an adapter in `app/workspaceResourceSync.ts` or a mounted feature
read effect. A resource key must name an owned read model, not an arbitrary route or a UI component.
Define dependent resource keys at composition time; the scheduler must not know feature
relationships.

For a new direct event, extend the typed union in `realtime/workspace-events.ts`, add a reducer or
explicit routing handler in the window, and exercise its publisher. Keep high-frequency deltas
scoped and out of general resource invalidation. Do not add BroadcastChannel, per-feature
EventSource connections or a second backend to synchronize views of the same installation.

Tests cover two independent user-scoped subscriptions, user isolation, burst coalescing, stale
reads, and disconnect and unmount. Native tab grouping itself still belongs to the desktop shell's
Rust tests and platform verification.
