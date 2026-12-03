# Architecture audit

This page records where the code stands against the rules in
[the architecture prospectus](README.md). The committed baselines in
`scripts/architecture-baselines/` are the measurement: a baseline may only shrink, and
`bun run test` in the scripts workspace fails on a new exception.

## Where the rules stand

| Rule                  | Baseline today | What it covers                                                                                                                        |
| --------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| A1, A3–A8, C1, C4, C6 | 0 entries      | Layers, the provider-SDK ban, feature cycles, domain errors, UI slices, the change feed's coverage, consumers' tests and client sync. |
| X1                    | 0 entries      | Plugin and mini app separation.                                                                                                       |
| X6                    | 1 entry        | `features/mini-apps/folder.ts` names `plugin.json` while reading a manifest (see below).                                              |

C7 is retired: Studio holds no model route and decides no route's readiness. The id stays so old
references still resolve.

The earlier audit of 2026-10-21 measured Studio's own agent runtime, its model connections and its
capability tables. That code was removed with the runtime (the chat is now Localix Code's, carried
to `localixd`), so its findings no longer describe anything and are not kept.

## Open items

- Every UI slice should have a public entry that outsiders import instead of its internals (A8 keeps
  slices from importing each other; the entry is the next step).
- C5 (a follow-up in another feature runs in a consumer) is planned and has no check yet.

## Recorded exception

| Exception                                                                                    | Where                                    |
| -------------------------------------------------------------------------------------------- | ---------------------------------------- |
| X6: the mini app folder reader names `.claude-plugin/plugin.json` to refuse a plugin folder. | `scripts/architecture-baselines/x6.json` |

## Next audit

Re-run the import scans after each stage that moves a boundary, record the counts here, and shrink
the baselines by the same amount.
