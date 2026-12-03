import { z } from 'zod'
import {
  EDITOR_SETTINGS_MAX_SERIALIZED_CHARS,
  UI_SETTINGS_MAX_SERIALIZED_CHARS,
  isEditorSettingsWithinIngressBudget,
  isUiSettingsWithinIngressBudget,
} from './profile-limits'

type NullablePatchShape<T extends z.ZodRawShape> = {
  [K in keyof T]: z.ZodOptional<z.ZodNullable<T[K]>>
}

function nullablePatchShape<T extends z.ZodRawShape>(shape: T): NullablePatchShape<T> {
  return Object.fromEntries(
    Object.entries(shape).map(([key, schema]) => [
      key,
      (schema as z.ZodType).nullable().optional(),
    ]),
  ) as unknown as NullablePatchShape<T>
}

const uiSettingsShape = {
  /** Interface (sans) font. The mono values are legacy — kept for back-compat. */
  fontFamily: z
    .enum(['system', 'inter', 'geist', 'dm-sans', 'jetbrains-mono', 'fira-code'])
    .optional(),
  /** Editor / code (monospace) font — drives `--font-mono`. */
  codeFont: z.enum(['fragment-mono', 'jetbrains-mono', 'fira-code', 'system-mono']).optional(),
  fontSize: z.enum(['sm', 'md', 'lg', 'xl']).optional(),
  /**
   * Per-command keyboard-shortcut overrides. Keyed by the stable command id from
   * the UI keybindings catalog; the value is a platform-neutral canonical chord
   * string (e.g. "mod+shift+o", where "mod" = ⌘ on macOS / Ctrl elsewhere), or
   * `null` to explicitly unassign the command. Absent key → the catalog default.
   */
  keybindings: z.record(z.string(), z.string().nullable()).optional(),
  /**
   * The chosen base-keymap preset id ('default' | 'jetbrains' | 'sublime', open
   * set). Applying a preset writes its batch of
   * overrides into `keybindings` above and records the id here; a later
   * hand-edit leaves this stale, so the UI derives the displayed preset from the
   * actual `keybindings` map (falling back to "Custom"). Absent → 'default'.
   */
  keymapPreset: z.string().optional(),
}

export const uiSettingsSchema = z.object(uiSettingsShape)
/** Atomic top-level UI-settings patch; `null` deletes one field. */
export const uiSettingsPatchSchema = z
  .object(nullablePatchShape(uiSettingsShape))
  .strict()
  .refine(isUiSettingsWithinIngressBudget, {
    message: `UI settings patch must serialize to at most ${UI_SETTINGS_MAX_SERIALIZED_CHARS} characters`,
  })

const editorSettingsShape = {
  gitBlame: z.object({ enabled: z.boolean() }).optional(),
  /**
   * Scrollbar overview-ruler markers — coloured ticks on the editor's
   * vertical scroll track for diagnostics, git changes, and current search matches.
   * Passive visual aid, defaults ON (an unset config shows the markers).
   */
  editorScrollbarMarkers: z.object({ enabled: z.boolean() }).optional(),
  /**
   * Bracket-pair colorization ("rainbow brackets") — colour each
   * matching bracket pair `()[]{}` in the code editor by its nesting depth, cycling a
   * small theme-aware palette. Passive readability aid, defaults ON (an unset config
   * shows the colours). When off, brackets render plainly.
   */
  bracketPairColorization: z.object({ enabled: z.boolean() }).optional(),
  /**
   * On-save cleanup + formatting (trim trailing whitespace, insert a final
   * newline, format on save) — editor transforms applied to a file's content at save
   * time. `formatOnSave` runs the LSP formatter (`textDocument/formatting`) on
   * the buffer FIRST, then the two pure text cleanups compose on top of its
   * output (format → trim → final-newline). `formatOnSave` defaults ON; the two
   * text cleanups default off. A missing/slow/unsupported formatter falls
   * through to the un-formatted-but-still-text-cleaned save.
   */
  editorSave: z
    .object({
      trimTrailingWhitespace: z.boolean().optional(),
      ensureFinalNewline: z.boolean().optional(),
      formatOnSave: z.boolean().optional(),
    })
    .optional(),
}

export const editorSettingsSchema = z.object(editorSettingsShape)

export const userProfileSchema = z.object({
  userId: z.string(),
  uiSettings: uiSettingsSchema.nullable(),
  editorSettings: editorSettingsSchema.nullable(),
  updatedAt: z.string(),
})

const uiSettingsIngressSchema = uiSettingsSchema.refine(isUiSettingsWithinIngressBudget, {
  message: `UI settings must serialize to at most ${UI_SETTINGS_MAX_SERIALIZED_CHARS} characters`,
})
const editorSettingsIngressSchema = editorSettingsSchema.refine(
  isEditorSettingsWithinIngressBudget,
  {
    message: `Editor settings must serialize to at most ${EDITOR_SETTINGS_MAX_SERIALIZED_CHARS} characters`,
  },
)

/**
 * Atomic top-level editor-settings patch. `null` deletes one field; omitted fields
 * are preserved. It is projected from the canonical settings shape, so validation
 * cannot drift into a second settings schema.
 */
export const editorSettingsPatchSchema = z
  .object(nullablePatchShape(editorSettingsShape))
  .strict()
  .refine(isEditorSettingsWithinIngressBudget, {
    message: `Editor settings patch must serialize to at most ${EDITOR_SETTINGS_MAX_SERIALIZED_CHARS} characters`,
  })

export const updateUserProfileRequestSchema = z
  .strictObject({
    uiSettings: uiSettingsIngressSchema.optional(),
    uiSettingsPatch: uiSettingsPatchSchema.optional(),
    editorSettings: editorSettingsIngressSchema.optional(),
    editorSettingsPatch: editorSettingsPatchSchema.optional(),
  })
  .superRefine((value, ctx) => {
    for (const [full, patch] of [
      ['uiSettings', 'uiSettingsPatch'],
      ['editorSettings', 'editorSettingsPatch'],
    ] as const) {
      if (value[full] && value[patch]) {
        ctx.addIssue({
          code: 'custom',
          path: [patch],
          message: `${full} and ${patch} are mutually exclusive`,
        })
      }
    }
  })

export type UiSettings = z.infer<typeof uiSettingsSchema>
export type UiSettingsPatch = z.infer<typeof uiSettingsPatchSchema>
export type EditorSettings = z.infer<typeof editorSettingsSchema>
export type EditorSettingsPatch = z.infer<typeof editorSettingsPatchSchema>

/** Validate stored UI settings instead of trusting the result of JSON.parse. */
export function normalizeUiSettings(value: unknown): UiSettings | null {
  const parsed = uiSettingsSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

/**
 * Validate and normalize a stored settings value instead of trusting raw JSON.
 *
 * Persisted settings may contain a key removed from the current workload catalog.
 * A `partialRecord(enum, …)` correctly rejects that key on NEW writes, but letting
 * one retired nested key invalidate the whole stored envelope also switches every
 * current workload back to its default. Strip keys the current runtime cannot
 * execute, then validate all remaining values strictly. Nothing maps or revives a
 * retired route; the next settings write persists only the canonical catalog.
 */
export function normalizeEditorSettings(value: unknown): EditorSettings | null {
  const parsed = editorSettingsSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export type UserProfile = z.infer<typeof userProfileSchema>
export type UpdateUserProfileRequest = z.infer<typeof updateUserProfileRequestSchema>
