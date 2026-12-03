import { describe, expect, test } from 'bun:test'

import {
  editorSettingsPatchSchema,
  editorSettingsSchema,
  normalizeEditorSettings,
  normalizeUiSettings,
  uiSettingsPatchSchema,
  updateUserProfileRequestSchema,
} from './contracts'
import {
  EDITOR_SETTINGS_MAX_SERIALIZED_CHARS,
  UI_SETTINGS_MAX_SERIALIZED_CHARS,
  isEditorSettingsWithinIngressBudget,
} from './profile-limits'

describe('profile ingress budgets', () => {
  test('rejects retired personal profile fields', () => {
    for (const field of [
      'name',
      'role',
      'expertise',
      'workingContext',
      'experienceLevel',
      'mainUseCase',
      'responseDefaults',
    ]) {
      expect(updateUserProfileRequestSchema.safeParse({ [field]: 'retired' }).success).toBe(false)
    }
  })

  test('the ingress budget rejects a pathological blob, and ordinary settings pass', () => {
    const ordinary = { gitBlame: { enabled: true }, editorSave: { formatOnSave: false } }
    expect(updateUserProfileRequestSchema.safeParse({ editorSettings: ordinary }).success).toBe(
      true,
    )
    expect(editorSettingsSchema.safeParse(ordinary).success).toBe(true)
    expect(isEditorSettingsWithinIngressBudget(ordinary)).toBe(true)

    // Checked against the budget FUNCTION rather than through the request schema, because
    // every field the canonical schema accepts is a bounded flag, so the cap cannot be reached
    // through a valid parse. It is still the guard that stops a future unbounded field.
    expect(
      isEditorSettingsWithinIngressBudget({
        future: 'x'.repeat(EDITOR_SETTINGS_MAX_SERIALIZED_CHARS),
      }),
    ).toBe(false)
  })

  test('editor-settings patches delete with null and cannot drift from the canonical shape', () => {
    expect(editorSettingsPatchSchema.parse({ gitBlame: null })).toEqual({ gitBlame: null })
    expect(editorSettingsPatchSchema.safeParse({ retiredFlag: true }).success).toBe(false)
    // A key the agent era wrote is not a setting any more: a patch naming it is refused.
    expect(editorSettingsPatchSchema.safeParse({ contextExclusions: null }).success).toBe(false)
    expect(
      updateUserProfileRequestSchema.safeParse({
        editorSettings: { gitBlame: { enabled: true } },
        editorSettingsPatch: { gitBlame: null },
      }).success,
    ).toBe(false)
  })

  test('UI-settings patches delete with null and cannot drift from the canonical shape', () => {
    expect(uiSettingsPatchSchema.parse({ fontSize: null })).toEqual({ fontSize: null })
    expect(uiSettingsPatchSchema.safeParse({ retiredTheme: 'dark' }).success).toBe(false)
    expect(
      updateUserProfileRequestSchema.safeParse({
        uiSettings: { fontSize: 'md' },
        uiSettingsPatch: { fontSize: null },
      }).success,
    ).toBe(false)
  })

  test('caps pathological new UI-settings blobs without changing the canonical schema', () => {
    const oversized = { keymapPreset: 'x'.repeat(UI_SETTINGS_MAX_SERIALIZED_CHARS) }
    expect(updateUserProfileRequestSchema.safeParse({ uiSettings: oversized }).success).toBe(false)
    expect(updateUserProfileRequestSchema.safeParse({ uiSettingsPatch: oversized }).success).toBe(
      false,
    )
  })
})

describe('stored editor settings normalization', () => {
  test('strips unknown legacy keys and rejects invalid known values', () => {
    expect(
      normalizeEditorSettings({
        gitBlame: { enabled: true },
        modelRouting: { inlineCompletion: { enabled: true } },
        retiredFlag: true,
      }),
    ).toEqual({ gitBlame: { enabled: true } })
    expect(normalizeEditorSettings({ gitBlame: { enabled: 'yes' } })).toBeNull()
    expect(normalizeEditorSettings('not-an-object')).toBeNull()
  })
})

describe('stored UI settings normalization', () => {
  test('strips unknown legacy keys and rejects invalid known values', () => {
    expect(normalizeUiSettings({ fontSize: 'lg', retiredTheme: true })).toEqual({
      fontSize: 'lg',
    })
    expect(normalizeUiSettings({ fontSize: 'enormous' })).toBeNull()
    expect(normalizeUiSettings('not-an-object')).toBeNull()
  })
})
