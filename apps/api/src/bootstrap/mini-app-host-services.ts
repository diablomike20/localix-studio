import { workspaceCapabilities, type WorkspacePorts } from './mini-app-workspace-capabilities'
import type { LoadMiniAppsOptions } from '../features/mini-apps/loader'
import type { createMiniAppWakes } from '../features/mini-apps/mini-app-wake'
import {
  listMiniAppProjectDataDirs,
  resolveMiniAppProjectDataDir,
} from '../features/mini-apps/project-storage'
import { createLexicalIndex, createMiniAppSemanticHost } from '../features/mini-apps/semantic-host'
import { watchPathNative } from '../features/fs-watch/path-watch'
import { openPath, openPathWith, revealPath } from '../features/projects/native-dialogs'
import type { createSecretsStore } from '../features/secrets/store'
import type { createSecretExposureShield } from '../features/secrets/exposure-shield'
import type { createMediaStore } from '../features/media/store'
import type { MiniAppChangeHosts } from '../features/changes/mini-app-host'
import { createOwnedRegistrations, type SettleOutcome } from '../lib/owned-registrations'

type HostForMiniApp = NonNullable<LoadMiniAppsOptions['hostForMiniApp']>

/**
 * The host services one mini app's backend receives: generic seams that let a backend resolve named
 * secrets, store a project's data, ask the agent, search its own items and access media by id without
 * importing the owning core subsystems.
 *
 * Built per mini app load so every activation receives live, identity-bound Vault authority; no
 * mini app keeps a bootstrap snapshot of another mini app's audit actor. Its own module because the
 * mini-app-hosts phase that wires it grew past the size ratchet with it inline.
 */
export function createMiniAppHostServices(deps: {
  workspace: WorkspacePorts
  secretsStore: ReturnType<typeof createSecretsStore>
  secretExposureShield: ReturnType<typeof createSecretExposureShield>
  mediaStore: ReturnType<typeof createMediaStore>
  miniAppWakes: ReturnType<typeof createMiniAppWakes>
  /** Each mini app's own change feed (`host.changes`). */
  changes: MiniAppChangeHosts
}): {
  hostForMiniApp: HostForMiniApp
  releaseMiniApp: (app: string) => Promise<void>
  settleMiniApp: (app: string, outcome: SettleOutcome) => void
} {
  const semanticRegistrations = createOwnedRegistrations()
  const semanticIndex = createLexicalIndex()
  const { workspace, secretsStore, secretExposureShield, mediaStore, miniAppWakes } = deps
  const projectKnown = async (userId: string, projectId: string) => {
    if ((await workspace.resolveProjectCwd(userId, projectId)) === null)
      throw new Error(`no project "${projectId}"`)
  }
  const hostForMiniApp: HostForMiniApp = (app) => ({
    ...workspaceCapabilities(workspace),
    projectStorage: {
      resolveDataDir: (...args) =>
        resolveMiniAppProjectDataDir({
          app,
          userId: args[0],
          projectId: args[1],
          // A project the user does not own gets no folder, so a stale id recreates nothing.
          authorize: projectKnown,
        }),
      listDataDirs: () => listMiniAppProjectDataDirs(app),
    },
    // Word search confined to the mini app's own `mini-app:<name>:*` collections.
    semantic: createMiniAppSemanticHost(semanticIndex, app, semanticRegistrations),
    // The mini app's own stream, `mini-app:<name>`, and the core's deletions, read-only.
    changes: deps.changes.forMiniApp(app),
    // The native watcher only the host bundles; a mini app's own `fs.watch` drops bursts on macOS.
    watchPath: watchPathNative,
    files: {
      open: openPath,
      openWith: openPathWith,
      reveal: revealPath,
    },
    // `consumer` is the mini app naming WHAT of its own is using the key. Folded into the
    // audit context so the vault's activity log says "api-request github-user" instead of
    // naming only the extension — one actor for many saved objects told nobody anything. The
    // mini app name stays the ACTOR either way; only the consumer narrows.
    resolveSecret: async (userId, key, consumer) => {
      const value = await secretsStore.resolve(userId, key, {
        actorType: 'mini-app',
        actorId: app,
        consumerType: consumer?.type ?? 'mini-app',
        consumerId: consumer?.id ?? app,
      })
      if (value) secretExposureShield.remember(userId, value)
      return value ?? undefined
    },
    // Record that a mini app object REFERENCES a key. Grants nothing — it is what lets the
    // vault answer "what breaks if I delete this?", which it already refuses to do blindly
    // (`remove` reports `in_use`). The binding table has existed unused; this is its first
    // writer, so a referenced credential finally has a visible consumer.
    bindSecret: (userId, key, consumer) =>
      secretsStore.bind(userId, key, {
        consumerType: consumer.type,
        consumerId: consumer.id,
        field: consumer.field,
        label: consumer.label ?? consumer.id,
      }),
    // The create-only half of the vault (`setIfAbsent`, never `set`), so a mini app can move a
    // literal the user pasted into it out of its own plaintext store — without being able to
    // overwrite a key it does not own.
    storeSecret: async (userId, key, value) => {
      const stored = await secretsStore.setIfAbsent(userId, key, value, {
        label: key,
        type: 'secret',
        source: 'mini-app',
        tags: ['mini-app', app],
        audit: {
          actorType: 'mini-app',
          actorId: app,
          consumerType: 'mini-app',
          consumerId: app,
        },
      })
      // Its sibling `resolveSecret` above registers on read; this half did not, so a mini app that
      // stored a literal and used it in the SAME operation went unshielded until some later
      // resolve. Only on success, for the reason spelled out at the runtime `storeSecret`.
      if (stored) secretExposureShield.remember(userId, value)
      return stored
    },
    // A turn the mini app asks for, answered through its own tools (mini-app-wake.ts).
    wake: miniAppWakes.forMiniApp(app),
    media: {
      getBytes: async (...args) => {
        const b64 = await mediaStore.getBase64(...args)
        return b64 ? new Uint8Array(Buffer.from(b64, 'base64')) : null
      },
      putBytes: async (bytes, mediaType) => ({
        id: (await mediaStore.putBase64(Buffer.from(bytes).toString('base64'), mediaType)).id,
      }),
    },
  })
  return {
    hostForMiniApp,
    // A mini app that goes away takes its semantic sources and change subscriptions with it.
    releaseMiniApp: async (...args) => {
      await semanticRegistrations.releaseOwner(...args)
      await deps.changes.releaseMiniApp(...args)
    },
    // The load the backend host wired answers for its semantic sources and change subscriptions.
    settleMiniApp: (...args) => {
      semanticRegistrations.settle(...args)
      deps.changes.settleMiniApp(...args)
    },
  }
}
