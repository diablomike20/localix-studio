import { expect, test } from 'bun:test'
import type { WorkItemAgentContext, WorkItemKindContribution } from './contrib'

test('work-item contributions may advertise stable agent tools and next steps', () => {
  const agentContext = {
    tools: ['fixture_tool'],
    nextSteps: ['Inspect the fixture.'],
  } satisfies WorkItemAgentContext
  const contribution = {
    kind: 'fixture:view',
    Component: (() => null) as never,
    Icon: (() => null) as never,
    agentContext,
  } satisfies WorkItemKindContribution
  expect(contribution.agentContext).toEqual(agentContext)
})
