import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Composition-root fence: chat behavior stays out of the root. */

const read = (rel: string) => readFileSync(resolve(import.meta.dir, rel), 'utf8')

describe('app composition root', () => {
  it('keeps chat behavior out of the composition root', () => {
    for (const file of ['./App.tsx', './routing/router.tsx', './RootLayout.tsx']) {
      const source = read(file)
      expect(source).not.toContain('useAutoScroll')
      expect(source).not.toContain('Scroll to bottom')
      expect(source).not.toContain('PromptInput')
      expect(source).not.toContain('MessageList')
    }
  })
})
