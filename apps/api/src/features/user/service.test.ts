import { describe, expect, test } from 'bun:test'
import { createDatabase } from '../../db/connection'
import { migrateToLatest } from '../../db/migrator'
import { createUserService } from './service'

async function createTestService() {
  const db = createDatabase() // in-memory
  await migrateToLatest(db)
  return { db, service: createUserService({ db, now: () => '2026-06-04T00:00:00.000Z' }) }
}

describe('createUserService', () => {
  test('getProfile returns an empty profile when none exists', async () => {
    const { service } = await createTestService()
    const profile = await service.getProfile('user_1')
    expect(profile.userId).toBe('user_1')
    expect(profile.uiSettings).toBeNull()
    expect(profile.editorSettings).toBeNull()
  })

  test('a stored profile keeps its editor settings and drops the keys the agent era wrote', async () => {
    const { db, service } = await createTestService()
    await db
      .insertInto('user_profiles')
      .values({
        user_id: 'agent-era',
        ui_settings: null,
        editor_settings: JSON.stringify({
          modelRouting: { inlineCompletion: { enabled: true } },
          contextExclusions: ['**/.env'],
          gitBlame: { enabled: true },
        }),
        updated_at: '2025-01-01T00:00:00.000Z',
      })
      .execute()

    const profile = await service.getProfile('agent-era')
    expect(profile.editorSettings).toEqual({ gitBlame: { enabled: true } })
  })

  test('normalizes stored settings', async () => {
    const { db, service } = await createTestService()
    await db
      .insertInto('user_profiles')
      .values({
        user_id: 'legacy',
        ui_settings: JSON.stringify({ fontSize: 'lg', retiredTheme: true }),
        editor_settings: JSON.stringify({ gitBlame: { enabled: false }, retiredFlag: true }),
        updated_at: '2025-01-01T00:00:00.000Z',
      })
      .execute()

    const profile = await service.getProfile('legacy')
    expect(profile.uiSettings).toEqual({ fontSize: 'lg' })
    expect(profile.editorSettings).toEqual({ gitBlame: { enabled: false } })

    await db
      .updateTable('user_profiles')
      .set({
        ui_settings: JSON.stringify({ fontSize: 'enormous' }),
        editor_settings: JSON.stringify({ gitBlame: { enabled: 'yes' } }),
      })
      .where('user_id', '=', 'legacy')
      .execute()
    expect((await service.getProfile('legacy')).uiSettings).toBeNull()
    expect((await service.getProfile('legacy')).editorSettings).toBeNull()
  })

  test('updateProfile inserts a new row then reads it back', async () => {
    const { service } = await createTestService()
    const profile = await service.updateProfile('user_1', {
      uiSettings: { fontFamily: 'inter', fontSize: 'lg' },
      editorSettings: { editorSave: { formatOnSave: false } },
    })

    expect(profile.uiSettings).toEqual({ fontFamily: 'inter', fontSize: 'lg' })
    expect(profile.editorSettings).toEqual({ editorSave: { formatOnSave: false } })
  })

  test('settings patches preserve the other envelope', async () => {
    const { service } = await createTestService()
    await service.updateProfile('user_1', { uiSettings: { fontSize: 'lg' } })
    const after = await service.updateProfile('user_1', {
      editorSettings: { bracketPairColorization: { enabled: false } },
    })
    expect(after.uiSettings).toEqual({ fontSize: 'lg' })
    expect(after.editorSettings).toEqual({ bracketPairColorization: { enabled: false } })
  })

  test('concurrent editor-settings patches preserve unrelated fields and support deletion', async () => {
    const { service } = await createTestService()
    await service.updateProfile('user_1', {
      editorSettings: {
        editorSave: { trimTrailingWhitespace: true },
        gitBlame: { enabled: true },
      },
    })

    await Promise.all([
      service.updateProfile('user_1', {
        editorSettingsPatch: { editorSave: { trimTrailingWhitespace: true, formatOnSave: false } },
      }),
      service.updateProfile('user_1', {
        editorSettingsPatch: { editorScrollbarMarkers: { enabled: false } },
      }),
    ])
    expect((await service.getProfile('user_1')).editorSettings).toEqual({
      editorSave: { trimTrailingWhitespace: true, formatOnSave: false },
      gitBlame: { enabled: true },
      editorScrollbarMarkers: { enabled: false },
    })

    const cleared = await service.updateProfile('user_1', {
      editorSettingsPatch: { gitBlame: null },
    })
    expect(cleared.editorSettings).toEqual({
      editorSave: { trimTrailingWhitespace: true, formatOnSave: false },
      editorScrollbarMarkers: { enabled: false },
    })
  })

  test('concurrent UI-settings patches preserve unrelated fields and support deletion', async () => {
    const { service } = await createTestService()
    await service.updateProfile('user_1', {
      uiSettings: {
        fontFamily: 'inter',
        fontSize: 'md',
        keymapPreset: 'default',
      },
    })

    await Promise.all([
      service.updateProfile('user_1', {
        uiSettingsPatch: { fontSize: 'lg' },
      }),
      service.updateProfile('user_1', {
        uiSettingsPatch: { codeFont: 'fragment-mono' },
      }),
    ])
    expect((await service.getProfile('user_1')).uiSettings).toEqual({
      fontFamily: 'inter',
      fontSize: 'lg',
      keymapPreset: 'default',
      codeFont: 'fragment-mono',
    })

    const cleared = await service.updateProfile('user_1', {
      uiSettingsPatch: { keymapPreset: null },
    })
    expect(cleared.uiSettings).toEqual({
      fontFamily: 'inter',
      fontSize: 'lg',
      codeFont: 'fragment-mono',
    })
  })

  test('profiles are isolated per user', async () => {
    const { service } = await createTestService()
    await service.updateProfile('user_1', { uiSettings: { fontSize: 'lg' } })
    await service.updateProfile('user_2', { uiSettings: { fontSize: 'sm' } })

    expect((await service.getProfile('user_1')).uiSettings?.fontSize).toBe('lg')
    expect((await service.getProfile('user_2')).uiSettings?.fontSize).toBe('sm')
  })
})
