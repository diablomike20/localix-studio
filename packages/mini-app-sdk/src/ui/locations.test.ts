import { describe, expect, test } from 'bun:test'
import {
  buildUiLocationUri,
  isValidUiLocationParamSchema,
  normalizeUiLocationBaseUri,
  parseUiLocationArgs,
  type UiLocationParamSchema,
  type UiSurfaceKind,
} from './locations'

const terminal: { uri: string; surface: UiSurfaceKind; params: UiLocationParamSchema } = {
  uri: 'localix://ui/work-item/terminal',
  surface: 'work-item',
  params: {
    mode: {
      type: 'string',
      description: 'Whether to reuse or create a terminal.',
      optional: true,
      values: ['reuse', 'new'],
    },
  },
}

describe('shared UI location codec', () => {
  test('builds and parses one typed argument vocabulary', () => {
    const uri = buildUiLocationUri(terminal, { mode: 'new' })
    expect(uri).toBe('localix://ui/work-item/terminal?mode=new')
    expect(parseUiLocationArgs(terminal.params, new URL(uri!).searchParams)).toEqual({
      mode: 'new',
    })
    expect(buildUiLocationUri(terminal, { mode: 'invalid' })).toBeNull()
    expect(buildUiLocationUri(terminal, { unknown: true })).toBeNull()
  })

  test('rejects malformed schemas without JSON-corrupting numeric bounds', () => {
    for (const schema of [
      { value: { type: 'mystery' } },
      { value: { type: 'string', optional: 'yes' } },
      { value: { type: 'string', allowEmpty: 1 } },
      { value: { type: 'integer', minimum: -Infinity } },
      { value: { type: 'integer', maximum: 1.5 } },
      { value: null },
    ]) {
      expect(isValidUiLocationParamSchema(schema)).toBe(false)
    }
  })

  test('canonicalizes encoded aliases and rejects credentials or dot segments', () => {
    expect(normalizeUiLocationBaseUri('localix://ui/work-item/%74erminal', 'work-item')).toBe(
      'localix://ui/work-item/terminal',
    )
    expect(
      normalizeUiLocationBaseUri('localix://user@ui/work-item/terminal', 'work-item'),
    ).toBeNull()
    expect(
      normalizeUiLocationBaseUri('localix://ui/work-item/x/../terminal', 'work-item'),
    ).toBeNull()
    expect(
      normalizeUiLocationBaseUri('localix://ui/work-item/x/%2e%2e/terminal', 'work-item'),
    ).toBeNull()
  })

  test('keeps schema order and null-prototype query arguments', () => {
    const params = {
      z: { type: 'string-array' as const },
      a: { type: 'integer' as const },
    }
    const parsed = parseUiLocationArgs(params, new URLSearchParams('a=2&z=b&z=c'))!
    expect(Object.getPrototypeOf(parsed)).toBeNull()
    expect(Object.keys(parsed)).toEqual(['z', 'a'])
    expect(buildUiLocationUri({ ...terminal, params }, parsed)).toBe(
      'localix://ui/work-item/terminal?z=b&z=c&a=2',
    )
    expect(parseUiLocationArgs(params, new URLSearchParams('a=2&a=3&z=b'))).toBeNull()
    expect(parseUiLocationArgs(params, new URLSearchParams('a=2&z=b&unknown=1'))).toBeNull()
  })
})
