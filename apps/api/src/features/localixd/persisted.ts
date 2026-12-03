/**
 * What the core asked to keep between runs (each page's route, the sessions open), in a file beside
 * Studio's database. It was written by an earlier run, maybe of an older Studio, so it is parsed at
 * the edge like any outside input: anything that does not parse is dropped and the core starts
 * fresh. Written whole to a temporary file and renamed, so a crash never leaves half of it.
 */
import { readFile, rename, writeFile } from 'node:fs/promises'

import type { Route } from '@localix-ai/code-contracts'
import {
  array,
  branded,
  fields,
  literal,
  orNull,
  record,
  sessionId,
  string,
  tagged,
  viewId,
} from '@localix-ai/code-contracts'
import type { Persisted } from '@localix-ai/code-core'

const session = branded(sessionId)

const route = tagged<'kind', Route>('kind', {
  home: fields({ kind: literal('home') }),
  session: fields({ kind: literal('session'), session }),
})

const shape = fields({
  routes: record(route),
  open: array(fields({ id: session, cwd: string, cursor: orNull(string) })),
})

export function decodePersisted(input: unknown): Persisted | null {
  const decoded = shape(input)
  if (decoded === null) return null
  const routes: Persisted['routes'] = {}
  for (const [key, value] of Object.entries(decoded.routes)) {
    const id = viewId(key)
    if (id !== null) Object.assign(routes, { [id]: value })
  }
  return { routes, open: decoded.open }
}

/** The kept state, or null when there is none or it does not parse. */
export async function readPersisted(file: string): Promise<Persisted | null> {
  const text = await readFile(file, 'utf8').catch(() => null)
  if (text === null) return null
  try {
    return decodePersisted(JSON.parse(text))
  } catch {
    // Not JSON: an interrupted write of an older Studio; the core starts fresh.
    return null
  }
}

/** Keeps the state, one write at a time, the last asked for winning. */
export function persistedWriter(file: string, warn: (text: string) => void) {
  let writing: Promise<void> = Promise.resolve()
  return (persisted: Persisted): void => {
    writing = writing
      .then(async () => {
        const temporary = `${file}.${process.pid}.tmp`
        await writeFile(temporary, JSON.stringify(persisted))
        await rename(temporary, file)
      })
      .catch((error: unknown) =>
        warn(`keeping the chats' state: ${error instanceof Error ? error.message : String(error)}`),
      )
  }
}
