import { describe, expect, test } from 'bun:test'

import { createDatabase } from '../../db/connection'
import { migrateToLatest } from '../../db/migrator'
import { createAvailabilityWriter } from './availability'
import { __resetCapabilityRevision, capabilityRevision } from './revision'
import { createCapabilityRuleRepository } from './rule-repository'

async function setup() {
  const db = createDatabase()
  await migrateToLatest(db)
  __resetCapabilityRevision(0)
  return db
}

describe('capability rule changes', () => {
  test('a rule write is announced by its key in its own transaction, and bumps once', async () => {
    const db = await setup()
    await createCapabilityRuleRepository(db).mutate('u1', () => [
      { action: 'mini-app:x', resource: '*', effect: 'allow' },
    ])
    expect(capabilityRevision()).toBe(1)
    const rows = await db.selectFrom('change_events').select(['entity', 'op', 'ref_json']).execute()
    expect(rows).toEqual([
      {
        entity: 'capability.rule',
        op: 'upserted',
        ref_json: JSON.stringify({ userId: 'u1' }),
      },
    ])
  })

  test('enabling a mini app moves the revision once', async () => {
    const db = await setup()
    await createAvailabilityWriter(db).apply('u1', [
      { action: 'mini-app:kanban', resource: '*', effect: 'allow' },
    ])
    expect(capabilityRevision()).toBe(1)
  })

  test('a request with no change writes nothing and leaves the revision', async () => {
    const db = await setup()
    await createAvailabilityWriter(db).apply('u1', [])
    expect(capabilityRevision()).toBe(0)
    expect(await db.selectFrom('change_events').selectAll().execute()).toEqual([])
  })
})
