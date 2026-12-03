import type {
  ChangeCursorsTable,
  ChangeDeadLettersTable,
  ChangeEventsTable,
} from '@localixai/change-feed'
import type { ColumnType } from 'kysely'

import type { CapabilityRuleTable } from './capability-types'
import type {
  NotificationEventsTable,
  NotificationInboxTable,
  NotificationOpReceiptsTable,
} from './notification-types'
import type {
  VaultAliasesTable,
  VaultAuditTable,
  VaultFoldersTable,
  VaultItemBindingsTable,
  VaultItemsTable,
  VaultItemVersionsTable,
} from './vault-types'

// Row types for the capability policy tables live in their own module for size; they belong to
// this registry and are re-exported so every importer keeps taking table types from one place.
export type { CapabilityRuleTable }
export type * from './notification-types'
export type * from './vault-types'

/**
 * WHAT EXISTS TO RUN — one row per installed mini app. The registry half of the pair
 * `capability_rule` completes: this says what is here, that says what may run. What the kind
 * needs beyond the shared skeleton lives in `config`, which this table treats as opaque JSON.
 *
 * There is no `enabled`: whether it may run is a rule, never a boolean on a row keyed by project.
 */
export interface CapabilitySourceTable {
  /** Stable id; a row is addressed by (user, kind, project, name). */
  id: string
  user_id: string
  /** `mini-app` — the capability kind this row installs. */
  kind: string
  /** '' = global (available everywhere); otherwise the project it is scoped to. */
  project_id: ColumnType<string, string | undefined, string | undefined>
  name: string
  /** The kind's own JSON. A sensitive option is a vault handle (`ext/option-vault.ts`). */
  config: ColumnType<string, string | undefined, string | undefined>
  /** Where it came from: 'local', a git URL, or `imported:<tool>`. */
  source: ColumnType<string, string | undefined, string | undefined>
  created_at: string
  updated_at: string
}

export interface SqliteMasterTable {
  type: string
  name: string
  tbl_name: string
  rootpage: number
  sql: string | null
}

export interface UserProfilesTable {
  user_id: string
  /** JSON string — UI settings (fonts, keybindings). */
  ui_settings: string | null
  /** JSON string — the editor's settings (blame, markers, save cleanups). */
  editor_settings: string | null
  updated_at: ColumnType<string, string | undefined, string | undefined>
}

export interface ProjectsTable {
  id: string
  /** Global sequence → the canonical `PRJ-<seq>` id. */
  seq: ColumnType<number, number | undefined, never>
  user_id: string
  name: string
  working_dir: string
  created_at: ColumnType<string, string | undefined, never>
  updated_at: ColumnType<string, string | undefined, string | undefined>
  /** Soft-deleted at this time; null = live. Deletion never removes the row (see the schema). */
  deleted_at: ColumnType<string | null, string | null | undefined, string | null>
}

/** A mini app marketplace the person added; its name is unique on this computer. */
export interface MiniAppMarketplacesTable {
  url: string
  name: string
  added_at: string
}

/** What Localix keeps to judge a marketplace's signatures (`marketplace-trust.ts`). */
export interface MiniAppMarketplaceTrustTable {
  url: string
  /** JSON array of base64 Ed25519 keys; empty, it is not signed. */
  signing_keys: string
  /** The newest release read (ISO 8601). */
  published: string | null
  /** JSON array: the keys Localix shipped these were kept from, for a built-in marketplace. */
  root: string | null
  updated_at: string
}

/** An installed mini app its marketplace revoked, by name; `version` null for every version. */
export interface MiniAppAutoUpdateOffTable {
  name: string
  changed_at: string
}

export interface AppDatabase {
  vault_items: VaultItemsTable
  vault_item_versions: VaultItemVersionsTable
  vault_aliases: VaultAliasesTable
  vault_folders: VaultFoldersTable
  vault_item_bindings: VaultItemBindingsTable
  vault_audit: VaultAuditTable
  capability_rule: CapabilityRuleTable
  capability_policy_revision: { user_id: string; revision: number }
  mini_app_marketplaces: MiniAppMarketplacesTable
  mini_app_marketplace_trust: MiniAppMarketplaceTrustTable
  mini_app_auto_update_off: MiniAppAutoUpdateOffTable
  change_events: ChangeEventsTable
  change_cursors: ChangeCursorsTable
  change_dead_letters: ChangeDeadLettersTable
  user_profiles: UserProfilesTable
  sqlite_master: SqliteMasterTable
  projects: ProjectsTable
  capability_source: CapabilitySourceTable
  ref_sequence_counters: RefSequenceCountersTable
  notification_events: NotificationEventsTable
  notification_inbox: NotificationInboxTable
  notification_op_receipts: NotificationOpReceiptsTable
}

/** Atomic allocator state for globally unique canonical refs (LOCALIX/PRJ/LX). */
export interface RefSequenceCountersTable {
  scope: string
  last_value: number
}
