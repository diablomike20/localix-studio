# Sealed moves

A sealed move is a value one player commits to (a move, a word, a number) that the other players may
not read until the mini app reveals it, and that its owner cannot change after committing. The Rock
Paper Scissors mini app of the
[Localix marketplace](https://github.com/localixai/localix-marketplace) is the reference. A
word-guessing game, where one side picks the word and the others guess, uses the same parts.

Sealing is a commitment, not a hiding place. The helpers produce a digest that proves, after the
reveal, that nothing was swapped. Keeping the value from another audience before then is the mini
app's job: its backend sends each audience only the view built for it, and Localix sends nothing
early.

## Terminology

| Term   | Meaning                                                                         | Boundary                                                          |
| ------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Sealed | A committed value with its salt and digest, kept whole by the mini app backend. | Never send it to anyone but its owner before the reveal.          |
| Digest | Hex SHA-256 of `salt:value`.                                                    | Shown before the reveal; proves nothing was swapped.              |
| View   | What one audience may see of a commitment: the digest, or everything.           | Built per audience by the mini app, e.g. `viewFor(game, viewer)`. |
| Owner  | The string the mini app gives `seal`: a player, a side, an agent id.            | Localix does not interpret it.                                    |

## What you can do

| Task                             | Mechanism                                                       | Boundary                                              |
| -------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------- |
| Commit to a value                | `seal(value, owner, at)` from `@localixai/mini-app-sdk/backend` | Values are strings. A fresh 16-byte salt each time.   |
| Show another audience the commit | `sealedView(sealed)` from `@localixai/mini-app-sdk/sealed`      | The digest only, until `revealSealed(sealed, at)`.    |
| Reveal when the rule says so     | `revealSealed(sealed, at)`                                      | A revealed record stays as it was.                    |
| Let the user check the reveal    | `verifySealed(view)` in the browser                             | WebCrypto; false for an unrevealed or tampered view.  |
| Validate a stored record         | `sealedSchema` and `sealedViewSchema`                           | Zod schemas for the record and for the view.          |
| Recompute a digest yourself      | `sealedPreimage(value, salt)`                                   | The text every digest is computed over: `salt:value`. |

## How it works

1. A tool or route of the mini app seals the value with `seal` and keeps the whole record in its own
   project storage.
2. Every route answer, wake message and tool result is built from a per-audience view that carries
   `sealedView(...)` for anything the audience may not read.
3. When the game's rule says so, the mini app calls `revealSealed`. From then on the view carries
   the value and salt, and `verifySealed` lets the user's own browser confirm the digest.

### What it does not hide

- A tool's arguments and result are what your agent shows in its chat. Localix does not withhold a
  tool's input or result, so a value the agent passes in or reads back is visible there. A secret
  that the user must not see can be made by the backend and returned to nobody but its digest.
- The agent's own text and reasoning appear in the chat. The mini app's guide must tell the agent
  not to deliberate or hint in writing.
- Mini app storage is ordinary files on the person's machine, one folder per project.

## Source of truth

- [Commitments and views](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/sealed.ts)
- [The backend's `seal`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/sealed.ts)
- [A sealed-move game's rules and per-side view](https://github.com/localixai/localix-marketplace/tree/main/mini-apps),
  in the marketplace
