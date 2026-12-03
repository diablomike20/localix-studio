import { afterEach, describe, expect, test } from 'bun:test'

import { useProjectStore } from '@/entities/project'
import type { InspectorRequest } from '@/shared/lib/inspectorBus'
import { registerInspectorHandler } from '@/shared/lib/inspectorBus'

import { runChatCommand } from './commands'

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
  useProjectStore.setState({ activeProjectId: null })
})

function capture(): InspectorRequest[] {
  const calls: InspectorRequest[] = []
  cleanup = registerInspectorHandler((request) => calls.push(request))
  return calls
}

describe('the chat asks for a terminal', () => {
  // The missing-daemon screen's "Install from a Terminal": the person watches the installer run.
  test('a command for the terminal runs in a new terminal of the project in front', () => {
    const calls = capture()
    useProjectStore.setState({ activeProjectId: 'p1' })
    runChatCommand({
      kind: 'code.terminal',
      text: 'curl -fsSL https://dl.localix.ai/install.sh | sh',
    })
    expect(calls).toEqual([
      {
        kind: 'terminal',
        projectId: 'p1',
        mode: 'new',
        command: 'curl -fsSL https://dl.localix.ai/install.sh | sh',
      },
    ])
  })

  test('with no project open there is nowhere to run it, and nothing opens', () => {
    const calls = capture()
    runChatCommand({ kind: 'code.terminal', text: 'ls' })
    expect(calls).toEqual([])
  })
})
