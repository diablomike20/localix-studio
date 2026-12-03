# Optional UI tests and product captures

Run these Playwright tests deliberately. They are excluded from Bun's normal discovery and are not
part of CI. Each scenario performs real UI actions, checks the result, and only then writes a native
4800×3000 PNG, always in the dark theme: every picture the docs, the README and the site show is
dark. No DOM replacement, CSS recoloring, pixel retouching, real provider credentials or model calls
are needed. Chat runs on localixd, which a capture does not start, so no scenario opens a
conversation.

The suite covers the core only: workspace, editor, terminal, browser preview, settings and the
Store. A mini app is installed from a marketplace like anyone's, so its own screens and their
captures belong to the repository that publishes it; nothing here imports a mini app's code or opens
its workbench. Where a Store scenario needs mini apps, it uses whichever ones the marketplaces list
and names none.

## Start an isolated demo

```bash
bun run screenshots:prepare
```

Use the command the script prints to start `bun scripts/dev-servers.mjs` in another terminal: an
isolated database, ports, and `HOME=<capture-root>/home`. This launcher supplies both HTTP and
WebSocket origins. Never point the capture runner at the personal application on port 5050.

```bash
bun run screenshots:seed
```

Seeding is repeatable: it keeps one project, the fixture the scenarios open. The runtime verifier
compares the temporary database identity with both its descriptor and the running API, refuses
another database, and refuses an API whose `HOME` is outside the capture root. The seed installs
every mini app the Store's marketplaces list into that home, as a person installs one. Data stays
outside the repository.

A failed seed can leave partial fixtures. In particular, the disposable Git repository inherits
commit signing and its initial commit can time out. Rerunning skips initialization when `.git`
exists, so a successful rerun does not prove that commit was created. Before a Git capture, verify
that `git -C <fixture-project> rev-parse --verify HEAD` succeeds. Resolve signing and prepare a new
dedicated capture directory if the initial commit is missing; leave personal Git settings intact.

Install the browser once:

```bash
bunx playwright install chromium
```

Alternatively, set `CAPTURE_BROWSER` to an installed Chrome executable. `LOCALIX_CAPTURE_ROOT` can
select another dedicated `localix-…capture…` directory beneath the system temporary directory.

## Editor completion

`editor/completion` needs the TypeScript language server. Localix installs it from the network the
first time a `.ts` file opens, which a capture must not depend on, and the capture home has no
installs of its own. Copy the server your own Localix already installed into the capture home before
starting the isolated API, and restart the API after changing the fixture file
(`fixtures/release-studio/src/assist.ts`), because the running server keeps the symbols it first
read:

```bash
R=<capture-root>
mkdir -p $R/home/.localix/language-servers
cp -cR ~/.localix/language-servers/typescript $R/home/.localix/language-servers/
```

The scenario opens `assist.ts`, puts the caret after `channel.` and asserts the status bar position,
the breadcrumb symbol and the nine members the server returns. The landing capture
(`bun scripts/screenshots/landing.mjs --grep editor/completion`) runs it at the narrower 1200×750
window.

## Store evidence

The `store/*` scenarios need a home of their own. A person's Store has a few mini apps installed and
the rest on offer, while the seed above installs every one, so the Store runs against a second
capture runtime whose API has its own `HOME`:

```bash
R=<capture-root>   # a dedicated localix-…capture… directory, as above
mkdir -p $R/home
HOME=$R/home LOCALIX_CAPTURE_ROOT=$R LOCALIX_DB_FILE=$R/localix.db LOCALIX_DEV_API_PORT=5151 \
  LOCALIX_DEV_UI_PORT=5150 VITE_DEV_HOST=127.0.0.1 bun scripts/dev-servers.mjs
LOCALIX_CAPTURE_ROOT=$R bun run test:screenshots --grep 'store/'
```

Each Store scenario runs `store-seed.mjs` first: it writes the fixture the runner opens. A fresh
home installs the mini apps the Localix marketplace recommends on its own, as a person's does; only
where none did (offline, say) does the seed install the first three on offer (by id) through the
Store. It never removes anything, so use a home of its own: the scenarios show every mini app it
holds. `store/listing` opens the first mini app on offer that has pictures and a screen of its own.
The browser has no macOS shell, so the desktop app (**Install as app**) is not offered in these
captures; its DOM tests cover it.

The mini app marketplaces, the plugin shelves, Sources and the consent sheet come from the default
sources, which the runtime reads over the network when it starts, so it needs the network, and the
scenarios assert what any answer looks like rather than a named package. To look at the Store at
another width, set `LOCALIX_CAPTURE_VIEWPORT=2000x1100` (the pane is about 60% of it) and read the
run directory; publishing needs the native 1600×1000 capture, so those runs are for review only.

## Demo HTTP responses

The optional runner starts a small Bun HTTP fixture on `127.0.0.1:5160` for the browser preview.
Docker is not required. It serves only the demo HTML and release-status JSON, and closes its
listener after the run succeeds or fails. An existing fixture server is reused only if its identity
matches the same isolated project; an unrelated service on that port is left running and the capture
run stops with an explanation.

To inspect the fixture independently, run `bun scripts/screenshots/fixture-service.mjs` in another
terminal. Stop it when finished.

## Test, review, update

```bash
bun run test:screenshots
bun run test:screenshots --grep 'store/installed'
bun run screenshots:publish
```

The test runner prints its review directory. Each PNG has a sidecar recording its semantic key,
date, purpose and passing assertions. A failed scenario writes no publishable capture. Traces for
failed cases remain in the temporary test-results directory. Review the image at full size before
publishing it; the sidecar proves the test passed, not that the composition is good.

For an intentional refresh of already reviewed compositions:

```bash
bun run screenshots:update --grep 'store/installed'
```

This runs the tests, publishes only if the run succeeds, and updates existing dated screenshot
references across public guides; the website picks them up when it is next built. New screenshots
still need an author to choose the relevant place in the guide. Do not insert an image into every
reference page.

```bash
bun run screenshots:audit
```

The audit prints current files, dimensions and placement, and creates a local visual contact sheet.
It labels historical comparisons separately; they are excluded from the public asset manifest.

## Stable names and useful evidence

`plan.mjs` records what each shot proves, its owning guide and its scenario. Keep the semantic key
stable (`store/installed`); the date changes independently. Publish uses exactly that key for the
directory, PNG filename and Markdown references. Avoid `screenshot-1`, `new`, `final`, viewport
dimensions in the name, and duplicate keys for the same evidence.

When a feature's visible behavior changes, update its scenario and assertions in the same change.
For a new visual feature, add a scenario, deterministic fixture data, an evidence check and a
purpose/guide entry. Prefer the user's action and its result: a Store page with its consent sheet, a
restarted terminal. Wait for rendered content, including PDF canvases and lazy dialogs. A loading
indicator disappearing before it mounts is not proof of readiness. Use native controls to maximize a
panel, resize a split, filter rows and position the camera.

The test output in the editor is produced by actually running the fixture's tests. Do not depict
live jobs, connections or CLI sessions unless they are genuinely running. Reserved slots for
unavailable scenarios remain unpublished; empty or invented screens do not fill the gap.
