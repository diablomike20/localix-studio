import { z } from 'zod'
import { MINI_APP_CATEGORIES } from '@localixai/mini-app-sdk/manifest'

import {
  miniAppViewSchema,
  miniAppPromptSectionSchema,
  PROMPT_SECTIONS_MAX_PER_MINI_APP,
  VIEWS_MAX_PER_MINI_APP,
  miniAppViewSpecSchema,
  type MiniAppViewSpec,
} from './contracts-contributions'

/**
 * The mini apps feature's own contracts: the host's view of a `mini-app.json` (the parts the SDK
 * leaves to the host to validate), the record the UI reads, and its requests. Nothing here is a
 * plugin's: a Claude Code plugin is the Store's (`features/claude-plugins`).
 */

/** A mini app command as the host keeps it: a description and the prompt it runs. */
export interface MiniAppCommand {
  name: string
  description: string
  prompt: string
}

/** The fields of `mini-app.json` the SDK leaves to the host, validated with the host's schemas. */
export const miniAppHostFieldsSchema = z.object({
  views: z.array(miniAppViewSchema).max(VIEWS_MAX_PER_MINI_APP).default([]),
  promptSections: z
    .array(miniAppPromptSectionSchema)
    .max(PROMPT_SECTIONS_MAX_PER_MINI_APP)
    .default([]),
})
export type MiniAppHostFields = z.output<typeof miniAppHostFieldsSchema>

/** Model-facing metadata read from an enabled mini app's live tool definitions. */
export const miniAppToolDescriptorSchema = z.object({
  name: z.string(),
  label: z.string(),
  description: z.string(),
})
export type MiniAppToolDescriptor = z.infer<typeof miniAppToolDescriptorSchema>

/** A mini app's workbench UI artifact: URLs the host imports and a revision that moves with it. */
export const miniAppUiDescriptorSchema = z.object({
  entry: z.string(),
  styles: z.array(z.string()),
  revision: z.string(),
})
export type MiniAppUiDescriptor = z.infer<typeof miniAppUiDescriptorSchema>

/** A declared setting and its current value; a secret's value is never sent, only whether set. */
export const miniAppConfigFieldSchema = z.object({
  key: z.string(),
  type: z.string(),
  title: z.string().optional(),
  description: z.string(),
  required: z.boolean(),
  secret: z.boolean(),
  value: z.union([z.string(), z.number(), z.boolean()]).nullable(),
  isSet: z.boolean(),
  min: z.number().optional(),
  max: z.number().optional(),
})
export type MiniAppConfigField = z.infer<typeof miniAppConfigFieldSchema>

/** One installed mini app, as the Store, the rail and the mini app settings show it. */
export const miniAppRecordSchema = z.object({
  name: z.string(),
  displayName: z.string().optional(),
  version: z.string().optional(),
  description: z.string(),
  category: z.enum(MINI_APP_CATEGORIES).optional(),
  /** Where people read about it: its homepage, else its repository's page (`miniAppWebsite`). */
  homepage: z.string().optional(),
  surfaces: z.array(z.string()),
  scope: z.enum(['global', 'project']),
  projectId: z.string(),
  dir: z.string(),
  enabled: z.boolean(),
  /** Installed and waiting for the person's yes; its code is not loaded. */
  awaitingConsent: z.boolean().optional(),
  error: z.string().optional(),
  /** The marketplace that installed it, and who publishes it there (its install record). */
  installedFrom: z
    .object({
      marketplace: z.string(),
      publisher: z.object({ name: z.string(), verified: z.boolean() }),
    })
    .optional(),
  /** Why its marketplace took it back; set, it does not run (`revocations.ts`). */
  revoked: z.string().optional(),
  /**
   * Built for a mini app API this Localix no longer runs: nothing of it loads, and it is no error,
   * since its marketplace's update replaces it (`isOutdatedMiniApp`).
   */
  outdated: z.literal(true).optional(),
  hasBackend: z.boolean(),
  /** What its backend gives the agent, read from the live definitions while it is enabled. */
  tools: z.array(miniAppToolDescriptorSchema),
  backendSubsystems: z.array(z.string()),
  commands: z.array(z.string()),
  views: z.array(z.string()),
  hasGuide: z.boolean(),
  /** Where the host serves the icon its manifest names (`app-icon.ts`); absent when it has none. */
  icon: z.string().optional(),
  /** Where the host serves its own screenshots, for its Store page (`app-store-page.ts`). */
  screenshots: z.array(z.object({ url: z.string(), caption: z.string().optional() })).optional(),
  ui: miniAppUiDescriptorSchema.optional(),
  config: z.array(miniAppConfigFieldSchema),
})
export type MiniAppRecord = z.infer<typeof miniAppRecordSchema>

export const listMiniAppsResponseSchema = z.object({ miniApps: z.array(miniAppRecordSchema) })

export const setMiniAppEnabledRequestSchema = z.object({
  name: z.string().min(1),
  projectId: z.string().nullable().optional(),
  enabled: z.boolean(),
})

export const removeMiniAppRequestSchema = z.object({
  name: z.string().min(1),
  projectId: z.string().nullable().optional(),
})

/** What installed mini apps contribute to a scope: the records and their screens. */
export interface MiniAppContributions {
  miniApps: MiniAppRecord[]
  views: MiniAppViewSpec[]
}

/**
 * `GET /rpc/mini-apps/contributions`: one answer for every mini app surface of a project. The
 * revision moves on every mini app change, so a client keeps the newest answer, not the last.
 */
export const miniAppContributionsResponseSchema = z.object({
  projectId: z.string(),
  revision: z.number(),
  miniApps: z.array(miniAppRecordSchema),
  views: z.array(miniAppViewSpecSchema),
})
export type MiniAppContributionsResponse = z.infer<typeof miniAppContributionsResponseSchema>
