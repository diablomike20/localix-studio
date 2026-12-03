import { describe, it, expect } from 'bun:test'
import { checkApiVersion } from './manifest-validate'

describe('checkApiVersion', () => {
  it('pushes a warning when apiVersion is undefined', () => {
    const errors: string[] = []
    const warnings: string[] = []
    checkApiVersion('Plugin', 2, undefined, errors, warnings)
    expect(errors).toHaveLength(0)
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('apiVersion')
    expect(warnings[0]).toContain('2')
  })

  it('pushes an error when declaredApi > hostVersion', () => {
    const errors: string[] = []
    const warnings: string[] = []
    checkApiVersion('Plugin', 2, 5, errors, warnings)
    expect(warnings).toHaveLength(0)
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('Plugin')
    expect(errors[0]).toContain('v5')
    expect(errors[0]).toContain('v2')
  })

  it('uses the kind string in error messages ("Provider")', () => {
    const errors: string[] = []
    const warnings: string[] = []
    checkApiVersion('Provider', 3, 10, errors, warnings)
    expect(errors[0]).toContain('Provider')
  })

  it('pushes nothing when declaredApi equals hostVersion', () => {
    const errors: string[] = []
    const warnings: string[] = []
    checkApiVersion('Plugin', 2, 2, errors, warnings)
    expect(errors).toHaveLength(0)
    expect(warnings).toHaveLength(0)
  })

  it('pushes nothing when declaredApi < hostVersion', () => {
    const errors: string[] = []
    const warnings: string[] = []
    checkApiVersion('Plugin', 3, 1, errors, warnings)
    expect(errors).toHaveLength(0)
    expect(warnings).toHaveLength(0)
  })
})
