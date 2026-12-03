import type { OptionVaultPort } from '../features/ext/option-vault'
import type { SecretsStore } from '../features/secrets/store-contracts'

const CONSUMER = 'mini-app'

/**
 * The vault, as a mini app's `secret` options use it (`features/ext/option-vault.ts`): one managed
 * item per sensitive option, bound to the mini app it belongs to so the vault can say what uses it,
 * and every value it hands out remembered by the exposure shield, as the other vault readers do.
 */
export function optionVaultPortOf(
  store: Pick<SecretsStore, 'set' | 'bind' | 'resolve' | 'list' | 'delete'>,
  shield: { remember(userId: string, value: string): void },
): OptionVaultPort {
  const audit = (owner: string) => ({
    actorType: 'system' as const,
    actorId: 'mini-apps',
    consumerType: CONSUMER,
    consumerId: owner,
  })
  return {
    async store(userId, key, value, owner) {
      await store.set(userId, key, value, {
        label: `${owner} option ${key.split('.').at(-1)}`,
        type: 'secret',
        source: CONSUMER,
        tags: [CONSUMER, owner],
        audit: audit(owner),
      })
      await store.bind(userId, key, {
        consumerType: CONSUMER,
        consumerId: owner,
        field: key,
        label: `${owner} mini app option`,
      })
      shield.remember(userId, value)
    },
    async resolve(userId, key, owner) {
      const value = await store.resolve(userId, key, audit(owner))
      if (value) shield.remember(userId, value)
      return value
    },
    async versions(userId, prefix) {
      const items = await store.list(userId)
      return new Map(
        items.filter((item) => item.key.startsWith(prefix)).map((item) => [item.key, item.version]),
      )
    },
    async remove(userId, key) {
      await store.delete(userId, key)
    },
  }
}
