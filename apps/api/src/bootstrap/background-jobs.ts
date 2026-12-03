/**
 * WHAT RUNS IN THE BACKGROUND, each on its own clock, armed once the server listens:
 *
 * - updates of the installed mini apps from their marketplaces, every six hours (a failed update
 *   keeps the version before), and the recommended mini apps installed once on a new installation;
 * - at once, the update of the installed mini apps built for an API this Localix no longer runs:
 *   they do not load until it lands, so it is tried again until their new builds are out;
 * - the Store's sources fetched again every six hours, unless the person asked for no
 *   nonessential traffic (`CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`);
 * - the database file kept from growing: once a day, and once when the server is idle after start.
 *
 * The first run of each clocked job is a minute after start, so start-up's requests come first;
 * the once-only jobs wait for the idle scheduler (`lib/idle-tasks.ts`). The outdated apps' update
 * starts at once; with nothing outdated installed it reads no marketplace.
 */
import type { Kysely } from 'kysely'

import { checkpointWal, ensureIncrementalVacuum, reclaimFreePages } from '../db/storage'
import type { AppDatabase } from '../db/types'
import { errorMessage } from '../lib/errors'
import { runIdleTasks, type IdleTask } from '../lib/idle-tasks'
import { retryUntilDone } from '../lib/retry-until-done'

const HOUR = 60 * 60 * 1000
const FIRST_RUN_MS = 60_000
/** Free pages handed back per step; a pass takes as many steps as the free list needs. */
const RECLAIM_STEP = 4096
const MAX_RECLAIM_STEPS = 256

interface Log {
  info(entry: object): void
  warn(entry: object): void
}

/**
 * Keep the database file from growing without bound: switch it to incremental auto-vacuum (once),
 * hand every free page back, and empty the write-ahead log. Each step is repeatable; a failure in
 * one is logged and the next still runs.
 */
export async function maintainStorage(db: Kysely<AppDatabase>, logger: Log): Promise<void> {
  const step = async <T>(name: string, run: () => Promise<T>): Promise<T | undefined> => {
    try {
      return await run()
    } catch (error) {
      logger.warn({ event: 'storage.step_failed', step: name, error: errorMessage(error) })
      return undefined
    }
  }
  const vacuum = await step('vacuum', () => ensureIncrementalVacuum(db))
  const freed = await step('reclaim', async () => {
    let before = 0
    for (let pass = 0; pass < MAX_RECLAIM_STEPS; pass++) {
      const free = await reclaimFreePages(db, RECLAIM_STEP)
      if (pass === 0) before = free
      if (free <= RECLAIM_STEP) break
    }
    return before
  })
  await step('checkpoint', () => checkpointWal(db))
  logger.info({ event: 'storage.maintained', vacuum: vacuum?.status, freePagesBefore: freed })
}

export interface BackgroundJobsDeps {
  db: Kysely<AppDatabase>
  logger: Log
  userId: string
  signal: AbortSignal
  /** False when the person asked for no nonessential traffic. */
  nonessentialTraffic: boolean
  miniApps: {
    updateInstalled(): Promise<readonly unknown[]>
    installRecommended(userId: string): Promise<'done' | 'retry'>
    /** `retry` while an outdated app that updates on its own still waits for its new build. */
    updateOutdated(): Promise<'done' | 'retry'>
  }
  store: { refreshSources(): Promise<void> }
  /** Runs `run` a minute after start and then every `ms` until the signal aborts (tests: at once). */
  every?: (name: string, ms: number, run: () => Promise<unknown>) => void
  /** Runs the once-only jobs when the server is idle (tests: records them). */
  idle?: (tasks: readonly IdleTask[]) => void
  /** Where a job that must run again waits its backoff (tests: keep the step to run it by hand). */
  retryLater?: (fn: () => void, ms: number) => void
}

export function startBackgroundJobs(deps: BackgroundJobsDeps): void {
  const { logger, signal } = deps
  const every = deps.every ?? clock(signal)
  const idle =
    deps.idle ??
    ((tasks: readonly IdleTask[]) =>
      void runIdleTasks(tasks, {
        signal,
        onTaskDone: (task, ms, error) =>
          logger.info({
            event: 'startup.idle_tasks',
            task,
            ms: Math.round(ms),
            ...(error ? { error: errorMessage(error) } : {}),
          }),
      }))
  const failed = (event: string) => (error: unknown) =>
    logger.warn({ event, error: errorMessage(error) })
  const untilDone = (run: () => Promise<'done' | 'retry'>, event: string) =>
    retryUntilDone({
      run,
      onError: failed(event),
      signal,
      ...(deps.retryLater ? { schedule: deps.retryLater } : {}),
    })

  void untilDone(() => deps.miniApps.updateOutdated(), 'mini_apps.outdated_update_failed')()

  every('mini_app_updates', 6 * HOUR, () =>
    deps.miniApps
      .updateInstalled()
      .then((queued) => {
        if (queued.length) logger.info({ event: 'mini_apps.updates_queued', queued })
      })
      .catch(failed('mini_apps.update_check_failed')),
  )
  if (deps.nonessentialTraffic)
    every('store_sources', 6 * HOUR, () =>
      deps.store.refreshSources().catch(failed('store.refresh_failed')),
    )
  const maintain = () => maintainStorage(deps.db, logger)
  every('storage_maintenance', 24 * HOUR, maintain)
  idle([
    // Offline or failed, it tries again: after five minutes, then twice as long each time.
    {
      name: 'recommended_mini_apps',
      run: untilDone(
        () => deps.miniApps.installRecommended(deps.userId),
        'mini_apps.recommended_failed',
      ),
    },
    { name: 'storage_maintenance', run: maintain },
  ])
}

/** The real clock: first run after a minute, then every `ms`; both stop when `signal` aborts. */
function clock(signal: AbortSignal) {
  return (_name: string, ms: number, run: () => Promise<unknown>): void => {
    const first = setTimeout(() => void run(), FIRST_RUN_MS)
    const next = setInterval(() => void run(), ms)
    first.unref?.()
    next.unref?.()
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(first)
        clearInterval(next)
      },
      { once: true },
    )
  }
}
