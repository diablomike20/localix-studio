import { describe, expect, test } from 'bun:test'
import {
  agentToolName,
  capMiniAppToolDescription,
  isAcceptableToolName,
  MINI_APP_TOOL_DESCRIPTION_MAX_CHARS,
} from './tool-policy'

describe('mini app tool-name policy', () => {
  test('accepts a well-formed name', () => {
    expect(isAcceptableToolName('my_tool')).toBe(true)
    expect(isAcceptableToolName('search2')).toBe(true)
  })

  test('rejects syntactically invalid names', () => {
    expect(isAcceptableToolName('')).toBe(false)
    expect(isAcceptableToolName('_leading')).toBe(false)
    expect(isAcceptableToolName('has space')).toBe(false)
    expect(isAcceptableToolName('has-hyphen')).toBe(false)
    expect(isAcceptableToolName('MixedCase')).toBe(false)
    expect(isAcceptableToolName('a'.repeat(65))).toBe(false)
  })

  test('rejects a name holding the separator, so the agent-facing name reads one way', () => {
    expect(isAcceptableToolName('board__move')).toBe(false)
  })

  test('names a tool for the agent by its app', () => {
    expect(agentToolName('kanban', 'move_card')).toBe('kanban__move_card')
  })

  test('caps an over-long description', () => {
    const long = 'x'.repeat(MINI_APP_TOOL_DESCRIPTION_MAX_CHARS + 10)
    expect(capMiniAppToolDescription(long)).toHaveLength(MINI_APP_TOOL_DESCRIPTION_MAX_CHARS)
    expect(capMiniAppToolDescription('short')).toBe('short')
  })
})
