import { describe, expect, it } from 'bun:test'
import { terminalEventFocusTarget } from './useTerminalBusWiring'
import type { EventFocusRequest } from '@/shared/lib/eventFocusBus'

const request: EventFocusRequest = {
  token: 1,
  projectId: 'project-1',
  resourceKind: 'terminal',
  resourceId: 'pty-42',
}

describe('terminal event focus', () => {
  it('claims an exact terminal resource only while its project is on screen', () => {
    expect(terminalEventFocusTarget(request, 'project-2')).toBeNull()
    expect(terminalEventFocusTarget(request, 'project-1')).toEqual({
      terminalId: 'pty-42',
      projectId: 'project-1',
    })
  })

  it('leaves feature-foreign resources for their owner', () => {
    expect(terminalEventFocusTarget({ ...request, resourceKind: 'tool' }, 'project-1')).toBeNull()
  })
})
