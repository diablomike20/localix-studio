import { describe, expect, test } from 'bun:test'

import type { Project } from '@/shared/api/contracts'
import { landingProject } from './useProjectRoute'

const project = (id: string, isDefault = false): Project =>
  ({ id, name: id, workingDir: `/w/${id}`, isDefault }) as Project

describe('landingProject', () => {
  test('the project this window showed last, while it exists', () => {
    expect(landingProject([project('a', true), project('b')], 'b')).toBe('b')
  })

  test('a remembered project that is gone falls back to the default one', () => {
    expect(landingProject([project('a'), project('b', true)], 'gone')).toBe('b')
  })

  test('with no default, the first project; with none at all, nothing', () => {
    expect(landingProject([project('a'), project('b')], null)).toBe('a')
    expect(landingProject([], 'a')).toBeNull()
  })
})
