import { describe, expect, test } from 'bun:test'

import { SUPPORT_URL, supportRailAction } from './supportRailAction'

describe('supportRailAction', () => {
  test('sits with Settings at the foot of the rail and opens the tip page', () => {
    const opened: string[] = []
    const action = supportRailAction((url) => opened.push(url))

    expect(action.label).toBe('Buy us a coffee')
    expect(action.defaultArea).toBe('bottom')
    expect(action.customizable).toBe(true)
    action.onClick()
    expect(opened).toEqual([SUPPORT_URL])
    expect(SUPPORT_URL).toBe('https://buymeacoffee.com/localix')
  })
})
