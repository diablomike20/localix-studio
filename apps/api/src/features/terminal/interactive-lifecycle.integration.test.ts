import { describe, expect, test } from 'bun:test'
import { bunPtyBackend } from './pty-bun'
import { createTerminalService } from './service'

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

async function waitUntil(condition: () => boolean, capMs = 8_000): Promise<void> {
  const deadline = Date.now() + capMs
  while (!condition() && Date.now() < deadline) await sleep(20)
}

/**
 * Real production-path proof: Bun PTY -> server TerminalService. A command waits at a prompt, the
 * person types an answer, the command finishes. The input is deliberately secret-like so the
 * assertions also pin the privacy boundary: only a generic interaction marker may leave the
 * terminal service, never the bytes typed.
 */
describe('interactive terminal lifecycle (real PTY)', () => {
  test.skipIf(process.platform === 'win32')(
    'waits for a prompt, accepts user input, finishes, and never publishes input bytes',
    async () => {
      const lifecycle: unknown[] = []
      const service = createTerminalService({
        backend: bunPtyBackend,
        resolveCwd: async () => process.cwd(),
        publishLifecycle: (_userId, _projectId, event) => lifecycle.push(event),
      })
      const command =
        'printf "PROMPT>"; IFS= read -r answer; printf "\\nDONE length=%s\\n" "${#answer}"'
      const terminal = await service.spawnCommand('owner', { projectId: 'project-1', command })

      await waitUntil(() => terminal.replay.includes('PROMPT>'))
      expect(terminal.replay).toContain('PROMPT>')

      const secret = 'correct-horse-battery-staple'
      expect(service.writeUserInput('owner', terminal.id, `${secret}\r`)).toBe(true)
      await waitUntil(() => terminal.replay.includes('DONE'))
      expect(terminal.replay).toContain(`length=${secret.length}`)

      await waitUntil(() => lifecycle.some((event) => JSON.stringify(event).includes('finished')))
      expect(JSON.stringify(lifecycle)).not.toContain(secret)
      expect(lifecycle).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            type: 'terminal.input',
            terminalId: terminal.id,
            source: 'user',
            label: 'user input',
          }),
          expect.objectContaining({
            type: 'terminal.finished',
            terminalId: terminal.id,
            exitCode: 0,
          }),
        ]),
      )
      // Another user cannot type into it.
      expect(service.writeUserInput('stranger', terminal.id, 'x\r')).toBe(false)
    },
  )
})
