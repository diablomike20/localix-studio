/**
 * Single source of truth for the app's URL surface.
 *
 * `ROUTE_PATTERNS` are the path patterns declared once in the router tree;
 * the `*Path` builders are the only sanctioned way to construct URLs, so a
 * pattern change never drifts from the strings scattered across the UI.
 *
 * URL-derived types (`SectionId`) live here too: they describe the address bar,
 * so the route surface owns them. Settings/Stats/mini app views are inspector
 * panels (no URL) — see the inspector store. `SettingsTabId` is the panel's
 * internal sub-tab selector and lives here as a shared type.
 */

import { railSectionRegistry } from '@/shared/contrib/uiContrib'

// Core rail sections are literals; subsystem rail sections (a bundled container workbench, …)
// are supplied by the open `railSectionRegistry`, so their ids ride the `(string &
// {})` member — core names no subsystem section. `isSectionId` validates a raw id
// against the core literals PLUS whatever the registry currently holds.
export type SectionId = 'files' | (string & {})

export const SETTINGS_STRING_TABS = [
  'preferences',
  'editor',
  'shortcuts',
  'project',
  'system',
] as const

/** A settings string tab, or a project-scoped settings view. */
export type SettingsTabId = (typeof SETTINGS_STRING_TABS)[number] | { kind: 'project'; id: string }

export const ROUTE_PATTERNS = {
  index: '/',
  // The project is part of the path, so a link names the workbench it opens.
  project: 'project/:projectId/:section?',
  catchAll: '*',
} as const

/**
 * The workbench's address: a project, and the rail section open in it.
 *
 *   scopePath('p1')          → /project/p1
 *   scopePath('p1', 'files') → /project/p1/files
 */
export function scopePath(projectId: string, section?: SectionId | null): string {
  const base = `/project/${encodeURIComponent(projectId)}`
  return section ? `${base}/${section}` : base
}

export function isSectionId(value: string | undefined): value is SectionId {
  if (value === undefined) return false
  // Core rail sections, plus any id contributed through the open rail-section
  // registry (bundled subsystems register themselves there).
  if (value === 'files') return true
  // Installed third-party mini app views are NOT rail sections — they open as
  // work-item tabs, addressed by their own location uri, not a section id.
  return railSectionRegistry.list().some((s) => s.id === value)
}

export function parseSettingsTab(
  tab: string | undefined,
  projectId: string | undefined,
): SettingsTabId {
  if (projectId) return { kind: 'project', id: projectId }
  if (tab && (SETTINGS_STRING_TABS as readonly string[]).includes(tab)) return tab as SettingsTabId
  return 'preferences'
}
