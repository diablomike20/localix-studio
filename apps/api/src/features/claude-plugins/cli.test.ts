import { describe, expect, test } from 'bun:test'

import { CLAUDE_MISSING, createRunClaude, outcomeOf } from './cli'

describe('what Claude Code’s plugin commands say', () => {
  test('done is the last JSON line’s ok, or a plugin already as asked', () => {
    const said = (stdout: string, code = 0) => outcomeOf({ code, stdout, stderr: '' })
    expect(said('Cloning…\n{"outcome":"ok"}\n')).toEqual({ ok: true })
    expect(said('{"outcome":"error","alreadyInGoalState":true}', 1)).toEqual({ ok: true })
    expect(said('{"outcome":"error","failureCode":"not_installed"}', 1)).toEqual({ ok: true })
    expect(said('{"outcome":"error","message":"Plugin x not found"}', 1)).toEqual({
      ok: false,
      message: 'Plugin x not found',
    })
  })

  test('without a JSON line, the exit status and the last line it printed', () => {
    expect(outcomeOf({ code: 0, stdout: 'Updated 3 marketplaces', stderr: '' })).toEqual({
      ok: true,
    })
    expect(outcomeOf({ code: 1, stdout: '', stderr: 'warming up\nerror: no network\n' })).toEqual({
      ok: false,
      message: 'error: no network',
    })
    expect(outcomeOf({ code: 127, stdout: '', stderr: 'claude: command not found' })).toEqual({
      ok: false,
      message: CLAUDE_MISSING,
      missing: true,
    })
  })

  test('a `claude` that is not on the PATH answers as a shell does, 127, never a throw', async () => {
    const run = createRunClaude({ command: 'claude-not-installed-anywhere' })
    const answer = await run(['plugin', 'list', '--json'], { cwd: process.cwd() })
    expect(answer.code).toBe(127)
  })
})
