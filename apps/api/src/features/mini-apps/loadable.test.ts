import { describe, expect, test } from 'bun:test'
import { isOutdatedMiniApp, miniAppLoadBlockReason } from './loadable'
import { MINI_APP_API_VERSION } from './contracts-base'
import type { DiscoveredMiniApp } from './folder'

/**
 * A manifest's incompatible `apiVersion` used to be reported only in the Settings list, where
 * nothing acted on it: an ENABLED mini app declaring an API this host does not implement was
 * imported anyway, its `register()` ran and its tools and prompt sections were contributed, then
 * it failed in whatever way its missing contract happened to fail. This is the gate that refuses it.
 */
const app = (over: { apiVersion?: number; error?: string; revoked?: string }): DiscoveredMiniApp =>
  ({
    name: 'x',
    dir: '/mini-apps/x',
    scope: 'global',
    projectId: '',
    manifest: { name: 'x', version: '1.0.0', apiVersion: over.apiVersion },
    backendEntries: [],
    views: [],
    promptSections: [],
    contributions: [],
    commands: [],
    error: over.error,
    revoked: over.revoked,
  }) as unknown as DiscoveredMiniApp

describe('miniAppLoadBlockReason', () => {
  test('refuses a mini app that targets a newer API than the host implements', () => {
    const reason = miniAppLoadBlockReason(app({ apiVersion: MINI_APP_API_VERSION + 1 }))
    expect(reason).toContain(`targets API v${MINI_APP_API_VERSION + 1}`)
    expect(reason).toContain(`this host implements v${MINI_APP_API_VERSION}`)
  })

  test('allows the host version', () => {
    expect(miniAppLoadBlockReason(app({ apiVersion: MINI_APP_API_VERSION }))).toBeNull()
  })

  // API v3 took away the chat-scoped modules v1 and v2 apps import (`ui/work-item-session`,
  // `ui/message-binding-drag`): loaded, such an app failed in its own code ("se.has"). It is not
  // loaded, and it is no error either: its marketplace's update replaces it on its own.
  test('an app built for an API this host no longer runs is outdated, not an error', () => {
    for (const old of [1, 2]) {
      expect(isOutdatedMiniApp(app({ apiVersion: old }))).toBe(true)
      expect(miniAppLoadBlockReason(app({ apiVersion: old }))).toBeNull()
    }
  })

  test('an app built for this API, a newer one or none named is not outdated', () => {
    for (const apiVersion of [MINI_APP_API_VERSION, MINI_APP_API_VERSION + 1, undefined])
      expect(isOutdatedMiniApp(app({ apiVersion }))).toBe(false)
  })

  test('a broken or taken-back app is its error, never outdated', () => {
    expect(isOutdatedMiniApp(app({ apiVersion: 1, error: 'broken' }))).toBe(false)
    expect(isOutdatedMiniApp(app({ apiVersion: 1, revoked: 'gone' }))).toBe(false)
  })

  test('allows a manifest with no apiVersion at all', () => {
    // Assumed compatible: refusing such manifests would break every mini app written before the
    // field existed.
    expect(miniAppLoadBlockReason(app({}))).toBeNull()
  })

  test('still refuses a manifest error, and reports that error verbatim', () => {
    expect(miniAppLoadBlockReason(app({ error: 'mini-app.json is not valid JSON' }))).toBe(
      'mini-app.json is not valid JSON',
    )
  })

  // Every host asks this gate before importing an app's code: the loader, its channels, its page.
  test('refuses an app its marketplace took back, saying why', () => {
    expect(miniAppLoadBlockReason(app({ revoked: 'It sends notes away.' }))).toBe(
      'Its marketplace took it back: It sends notes away.',
    )
  })

  test('a manifest error wins over the version check', () => {
    // Order matters for the message: "not valid JSON" is actionable, while a version parsed out of a
    // broken manifest is not trustworthy enough to report as the cause.
    expect(
      miniAppLoadBlockReason(app({ error: 'broken', apiVersion: MINI_APP_API_VERSION + 5 })),
    ).toBe('broken')
  })
})
