import { afterEach, describe, expect, test } from 'bun:test'
import {
  activeEditor,
  publishActiveEditor,
  releaseActiveEditor,
  subscribeActiveEditor,
} from './chatEditorContext'

const editor = (path: string, selection: { start: number; end: number } | null = null) => ({
  path,
  label: path.split('/').pop() ?? path,
  language: 'typescript',
  selection,
})

afterEach(() => publishActiveEditor(null))

describe('the active editor bus', () => {
  test('a chat opened later reads the editor already focused', () => {
    publishActiveEditor(editor('/w/a.ts'))
    expect(activeEditor()?.path).toBe('/w/a.ts')
  })

  test('a listener hears a new selection, not a repeat of the same one', () => {
    const heard: unknown[] = []
    const stop = subscribeActiveEditor((next) => heard.push(next?.selection ?? null))
    publishActiveEditor(editor('/w/a.ts', { start: 2, end: 4 }))
    publishActiveEditor(editor('/w/a.ts', { start: 2, end: 4 }))
    publishActiveEditor(editor('/w/a.ts', { start: 3, end: 4 }))
    stop()
    expect(heard).toEqual([
      { start: 2, end: 4 },
      { start: 3, end: 4 },
    ])
  })

  test('a tab going away clears only its own file', () => {
    publishActiveEditor(editor('/w/b.ts'))
    releaseActiveEditor('/w/a.ts')
    expect(activeEditor()?.path).toBe('/w/b.ts')
    releaseActiveEditor('/w/b.ts')
    expect(activeEditor()).toBeNull()
  })
})
