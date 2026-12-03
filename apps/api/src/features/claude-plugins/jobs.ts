import type { StoreJob } from '@localixai/store'

import { errorMessage } from '../../lib/errors'

/**
 * THE PLUGIN JOBS: installs and updates run in the background, one Claude Code command at a time
 * (its records take one writer), and each one's phase is on its listing while it runs. A failure
 * stays on the listing with Claude Code's own message until the next action on that plugin.
 * Switches and removals wait their turn in the same line and answer when done.
 */
export function createJobs(onChange: () => void) {
  const jobs = new Map<string, StoreJob>()
  let tail: Promise<unknown> = Promise.resolve()

  const queued = <T>(work: () => Promise<T>): Promise<T> => {
    const run = tail.then(work)
    tail = run.catch(() => undefined)
    return run
  }

  return {
    of: (id: string): StoreJob | undefined => jobs.get(id),

    /** Queues `work` as `id`'s job; resolves once it is queued. */
    start(id: string, action: StoreJob['action'], work: () => Promise<void>): void {
      jobs.set(id, { action, phase: 'queued' })
      onChange()
      void queued(async () => {
        jobs.set(id, { action, phase: 'installing' })
        onChange()
        try {
          await work()
          jobs.delete(id)
        } catch (error) {
          jobs.set(id, { action, phase: 'failed', error: errorMessage(error) })
        }
        onChange()
      })
    },

    /** Runs `work` after what is queued, and answers with it. */
    async now<T>(id: string, work: () => Promise<T>): Promise<T> {
      const answer = await queued(work)
      jobs.delete(id)
      onChange()
      return answer
    },

    /** Resolves once every job queued so far, and any it queued, has ended. */
    async settled(): Promise<void> {
      let seen: Promise<unknown> | null = null
      while (seen !== tail) {
        seen = tail
        await seen
      }
    },
  }
}
