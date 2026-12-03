import { InvalidRequestError } from '../../lib/domain-errors'
import type { Kysely, Updateable } from 'kysely'
import type { AppDatabase, UserProfilesTable } from '../../db/types'
import { createUserProfileRepository, type UserProfileRow } from './repository'
import {
  editorSettingsSchema,
  normalizeEditorSettings,
  normalizeUiSettings,
  type EditorSettings,
  type EditorSettingsPatch,
  type UserProfile,
  type UpdateUserProfileRequest,
  type UiSettings,
  type UiSettingsPatch,
  uiSettingsSchema,
} from './contracts'
import { safeJsonParse } from '../../lib/json'
import { createKeyedSerializer } from '../../lib/keyed-serializer'
import {
  isEditorSettingsWithinIngressBudget,
  isUiSettingsWithinIngressBudget,
} from './profile-limits'

export interface UserServiceDeps {
  db: Kysely<AppDatabase>
  now?: () => string
}

function rowToProfile(row: UserProfileRow): UserProfile {
  return {
    userId: row.user_id,
    uiSettings: normalizeUiSettings(safeJsonParse<unknown>(row.ui_settings)),
    editorSettings: normalizeEditorSettings(safeJsonParse<unknown>(row.editor_settings)),
    updatedAt: row.updated_at,
  }
}

const EMPTY_PROFILE: Omit<UserProfile, 'userId' | 'updatedAt'> = {
  uiSettings: null,
  editorSettings: null,
}

export function createUserService(deps: UserServiceDeps) {
  const now = deps.now ?? (() => new Date().toISOString())
  const repo = createUserProfileRepository(deps.db)
  const serializeUpdate = createKeyedSerializer()

  const applyEditorSettingsPatch = (
    current: EditorSettings | null,
    patch: EditorSettingsPatch,
  ): EditorSettings => {
    const next: Record<string, unknown> = { ...current }
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete next[key]
      else if (value !== undefined) next[key] = value
    }
    const parsed = editorSettingsSchema.safeParse(next)
    if (!parsed.success || !isEditorSettingsWithinIngressBudget(parsed.data)) {
      throw new InvalidRequestError(
        'editor_settings_invalid',
        'Merged editor settings are invalid or exceed the serialized size limit.',
      )
    }
    return parsed.data
  }

  const applyUiSettingsPatch = (current: UiSettings | null, patch: UiSettingsPatch): UiSettings => {
    const next: Record<string, unknown> = { ...current }
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) delete next[key]
      else if (value !== undefined) next[key] = value
    }
    const parsed = uiSettingsSchema.safeParse(next)
    if (!parsed.success || !isUiSettingsWithinIngressBudget(parsed.data)) {
      throw new InvalidRequestError(
        'ui_settings_invalid',
        'Merged UI settings are invalid or exceed the serialized size limit.',
      )
    }
    return parsed.data
  }

  const getProfile = async (userId: string): Promise<UserProfile> => {
    const row = await repo.getRaw(userId)
    if (!row) {
      return { ...EMPTY_PROFILE, userId, updatedAt: now() }
    }
    return rowToProfile(row)
  }

  return {
    getProfile,

    async updateProfile(userId: string, patch: UpdateUserProfileRequest): Promise<UserProfile> {
      return serializeUpdate(userId, async () => {
        const current =
          patch.uiSettingsPatch !== undefined || patch.editorSettingsPatch !== undefined
            ? await getProfile(userId)
            : undefined
        const uiSettings =
          patch.uiSettings !== undefined
            ? patch.uiSettings
            : patch.uiSettingsPatch !== undefined
              ? applyUiSettingsPatch(current?.uiSettings ?? null, patch.uiSettingsPatch)
              : undefined
        const editorSettings =
          patch.editorSettings !== undefined
            ? patch.editorSettings
            : patch.editorSettingsPatch !== undefined
              ? applyEditorSettingsPatch(current?.editorSettings ?? null, patch.editorSettingsPatch)
              : undefined
        const updates: Updateable<UserProfilesTable> = { updated_at: now() }
        if (uiSettings !== undefined) updates.ui_settings = JSON.stringify(uiSettings)
        if (editorSettings !== undefined) updates.editor_settings = JSON.stringify(editorSettings)

        await repo.upsert(userId, updates)
        return getProfile(userId)
      })
    },
  }
}

export type UserService = ReturnType<typeof createUserService>
