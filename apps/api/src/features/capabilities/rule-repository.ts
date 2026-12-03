import type { Kysely } from 'kysely'

import type { AppDatabase } from '../../db'
import { recordCoreChanges } from '../changes/core-entities'
import { bumpCapabilityRevision } from './revision'
import type { Effect, Rule } from './capability-rule'

/**
 * A person's rules, read and changed as one ordered list.
 *
 * WHY A WHOLE LIST. Order is the semantics: a specific exception has to come after the general
 * rule it excepts, so a write recomputes the list and replaces it inside one transaction, with
 * the revision that orders answers to clients.
 */
export interface CapabilityRuleRepository {
  read(userId: string): Promise<Rule[]>
}

export interface WritableCapabilityRuleRepository extends CapabilityRuleRepository {
  /** Recompute the list inside the transaction; never overwrite a stale read. */
  mutate(userId: string, change: (rules: Rule[]) => readonly Rule[]): Promise<void>
}

export function createCapabilityRuleRepository(
  db: Kysely<AppDatabase>,
): WritableCapabilityRuleRepository {
  const atomic = <T>(operation: (connection: Kysely<AppDatabase>) => Promise<T>): Promise<T> =>
    db.isTransaction ? operation(db) : db.transaction().execute(operation)

  const read = async (connection: Kysely<AppDatabase>, userId: string): Promise<Rule[]> => {
    const rows = await connection
      .selectFrom('capability_rule')
      .select(['action', 'resource', 'effect', 'message'])
      .where('user_id', '=', userId)
      .orderBy('position')
      .execute()
    return rows.map((row) => ({
      action: row.action,
      resource: row.resource,
      effect: row.effect as Effect,
      ...(row.message !== null ? { message: row.message } : {}),
    }))
  }

  const write = async (trx: Kysely<AppDatabase>, userId: string, rules: readonly Rule[]) => {
    await trx
      .insertInto('capability_policy_revision')
      .values({ user_id: userId, revision: 1 })
      .onConflict((conflict) =>
        conflict.column('user_id').doUpdateSet((eb) => ({ revision: eb('revision', '+', 1) })),
      )
      .execute()
    await trx.deleteFrom('capability_rule').where('user_id', '=', userId).execute()
    if (rules.length)
      await trx
        .insertInto('capability_rule')
        .values(
          rules.map((rule, position) => ({
            user_id: userId,
            position,
            action: rule.action,
            resource: rule.resource,
            effect: rule.effect,
            message: rule.message ?? null,
          })),
        )
        .execute()
    // Announced by its key in the write's own transaction (C1); the relay pokes the clients.
    await recordCoreChanges(trx, { entity: 'capability.rule', op: 'upserted', ref: { userId } })
  }

  return {
    read: (userId) => read(db, userId),
    async mutate(userId, change) {
      await atomic(async (trx) => write(trx, userId, change(await read(trx, userId))))
      // The revision clients compare moves once, after the commit.
      bumpCapabilityRevision()
    },
  }
}
