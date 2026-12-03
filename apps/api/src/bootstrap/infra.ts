import { createChangeFeeds, type ChangeFeeds } from './change-feed'
import { dirname, join } from 'node:path'
import type { DestinationStream } from 'pino'
import { createDatabase, migrateToLatest } from '../db'
import { createMediaStore } from '../features/media/store'
import { createSecretsStore, defaultSecretsDir } from '../features/secrets/store'
import { createSecretsService } from '../features/secrets/service'
import { createSecretExposureShield } from '../features/secrets/exposure-shield'
import { createNotificationJournal, type NotificationJournal } from '../features/notifications'
import { redactSecrets } from '../lib/secret-redaction'
import { loadEnv } from '../lib/env'
import { createLogger } from '../lib/logger'
import { installBackendHostModules } from '../features/mini-apps/backend-host-modules'
import { observeOptionVault } from '../features/ext/option-vault'
import { optionVaultPortOf } from './option-vault-port'

export interface BootstrapRuntimeInfo {
  instanceId: string
  startedAt: string
  databaseId?: string
  logDestination?: DestinationStream
  /** Also log to stdout while logging to `logDestination` (the development entry). */
  teeStdout?: boolean
  /** True once the owning process began shutdown; `/health` then answers 503. */
  isDraining?: () => boolean
}

/** What every later phase builds on: configuration, the log, the database and its feeds, the vault. */
export async function createInfraPhase(
  envSource: Record<string, string | undefined>,
  runtimeInfo?: BootstrapRuntimeInfo,
) {
  // Before anything can import a mini app backend: their shared imports resolve to the host's own
  // modules from here on (`features/mini-apps/backend-host-modules.ts`).
  installBackendHostModules()
  const env = loadEnv(envSource)
  const logger = createLogger(env.LOG_LEVEL, runtimeInfo?.logDestination, {
    launch: envSource.LOCALIX_LAUNCH_ID?.trim() || undefined,
    teeStdout: runtimeInfo?.teeStdout,
  })
  const db = createDatabase({ filename: env.LOCALIX_DB_FILE })
  await migrateToLatest(db, { defaultUserId: env.LOCALIX_DEFAULT_USER_ID })
  const changes: ChangeFeeds = createChangeFeeds(db, logger)
  const secretExposureShield = createSecretExposureShield()
  // Text is scrubbed twice before the journal stores it: exact vault values the shield has seen,
  // then token-shaped strings.
  const notifications: NotificationJournal = createNotificationJournal({
    db,
    redact: (...args) => redactSecrets(secretExposureShield.redactText(...args)),
    log: (event, detail) => logger.warn({ event, ...detail }),
  })
  const secretsStore = createSecretsStore({ db, keyDir: defaultSecretsDir() })
  const secretsService = createSecretsService(secretsStore)
  // A mini app's sensitive options live in the vault; an item it cannot read reads as unset and
  // is reported here, once per item version.
  observeOptionVault(optionVaultPortOf(secretsStore, secretExposureShield), (entry) =>
    logger.warn(entry),
  )
  // Uploaded media bytes live beside the database as content-addressed files, served by id.
  const mediaStore = createMediaStore({ dir: join(dirname(env.LOCALIX_DB_FILE), 'media') })
  return {
    env,
    logger,
    db,
    changes,
    secretsStore,
    secretsService,
    secretExposureShield,
    notifications,
    mediaStore,
  }
}

export type InfraPhase = Awaited<ReturnType<typeof createInfraPhase>>
