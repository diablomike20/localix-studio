import { afterAll, beforeAll, describe, expect, test } from 'bun:test'

import { composerBus, type ComposerInsert } from '@/shared/lib/composerBus'
import { registerDom } from '@localixai/kit/testing/dom'
import { ComposerCommandButton } from './composer-command-button'

let teardown: () => Promise<void>
beforeAll(() => {
  teardown = registerDom()
  ;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await teardown()
})

/** Render the button beside a chat pane that records every insert it is handed. */
async function mount(element: React.ReactElement) {
  const { act } = await import('react')
  const { createRoot } = await import('react-dom/client')
  const requests: ComposerInsert[] = []
  const detach = composerBus.attach((request) => {
    requests.push(request)
    return true
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => {
    root.render(element)
  })
  return {
    requests,
    async click() {
      await act(async () => {
        container.querySelector('button')?.click()
      })
    },
    async done() {
      await act(async () => root.unmount())
      container.remove()
      detach()
    },
  }
}

describe('ComposerCommandButton', () => {
  test('stages its insert text through the shared composer bus', async () => {
    const view = await mount(
      <ComposerCommandButton
        command="/sample-extension:create"
        insertText="/sample-extension:create "
      />,
    )
    try {
      await view.click()
      expect(view.requests).toEqual([
        { parts: [{ kind: 'text', text: '/sample-extension:create ' }] },
      ])
    } finally {
      await view.done()
    }
  })

  test('stages the visible command when no insert text is given', async () => {
    const view = await mount(<ComposerCommandButton command="/a" />)
    try {
      await view.click()
      expect(view.requests).toEqual([{ parts: [{ kind: 'text', text: '/a' }] }])
    } finally {
      await view.done()
    }
  })
})
