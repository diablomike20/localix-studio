import { afterEach, expect, test } from 'bun:test'
import { emptyEditorState, useGridStore } from '@/entities/workspace-grid/model'
import { useProjectStore } from '@/entities/project'
import { terminal } from '@/shared/lib/terminalBus'
import { adoptTerminal, openOwnedTerminal, revealTerminal } from './terminalTabs'
import { finishTerminalTabs } from './deadTerminalTabs'

const originalGrid = useGridStore.getState()
const originalChat = useProjectStore.getState()
let unsubscribe: (() => void) | undefined

afterEach(() => {
  unsubscribe?.()
  unsubscribe = undefined
  useGridStore.setState(originalGrid)
  useProjectStore.setState(originalChat)
})

function setup() {
  useGridStore.setState(emptyEditorState('test-group'))
  useProjectStore.setState({ activeProjectId: 's1' })
  unsubscribe = terminal.setJobOpener(adoptTerminal)
}

const item = () => useGridStore.getState().items['terminal:failed']
const failure = { exitCode: 1, command: 'demo-command', interactive: false }

test('re-adopting or revealing an exited terminal preserves its error and ownership', () => {
  setup()
  openOwnedTerminal('s1', 'failed', 'Program')
  finishTerminalTabs('failed', failure)
  adoptTerminal({ projectId: 's1', terminalId: 'failed' })
  expect(item()?.payload).toMatchObject({ owned: true, terminalExit: failure })
  revealTerminal({ projectId: 's1', terminalId: 'failed' })
  expect(item()?.payload?.terminalExit).toEqual(failure)
  const grid = useGridStore.getState()
  grid.closeTab(grid.activeGroup, 'terminal:failed')
  terminal.openJob({ projectId: 's1', terminalId: 'failed' })
  expect(item()?.payload).toMatchObject({ owned: true, terminalExit: failure })
})

test('a confirmed failure cannot be closed by a later shell-success or unknown observation', () => {
  setup()
  adoptTerminal({ projectId: 's1', terminalId: 'failed' })
  finishTerminalTabs('failed', failure)
  finishTerminalTabs('failed', { exitCode: 0, interactive: true })
  finishTerminalTabs('failed', { exitCode: null })
  expect(item()?.payload?.terminalExit).toEqual(failure)
  expect(useGridStore.getState().closed).toEqual([])
})
