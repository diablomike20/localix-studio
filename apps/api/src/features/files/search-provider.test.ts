import { describe, expect, test } from 'bun:test'
import { searchHitsOf } from '@localixai/mini-app-sdk/backend'

import { createFilesSearchProvider } from './search-provider'

const port = (calls: string[]) => ({
  findFiles: async (_userId: string, projectId: string, query: string) => {
    calls.push(`find ${projectId} ${query}`)
    return {
      root: '/work/app',
      files: [{ path: 'src/greet.ts', name: 'greet.ts', type: 'file' as const }],
    }
  },
  searchContent: async (_userId: string, projectId: string, query: string) => {
    calls.push(`grep ${projectId} ${query}`)
    return {
      root: '/work/app',
      matches: [
        { path: 'src/greet.ts', line: 3, lineText: '  return `hello ${name}`', matchStart: 10 },
      ],
    }
  },
})

describe('the files search', () => {
  test('finds names and lines in the open project, each opening the file (a line at its line)', async () => {
    const calls: string[] = []
    const hits = searchHitsOf(
      await createFilesSearchProvider(port(calls)).search('u1', {
        text: 'greet',
        projectId: 'PRJ-1',
      }),
    )
    expect(calls.sort()).toEqual(['find PRJ-1 greet', 'grep PRJ-1 greet'])
    expect(hits.map((hit) => [hit.domain, hit.title, hit.subtitle])).toEqual([
      ['files', 'greet.ts', 'src/greet.ts'],
      ['files', 'return `hello ${name}`', 'src/greet.ts:3'],
    ])
    expect(hits[0]!.uri).toContain(encodeURIComponent('/work/app/src/greet.ts'))
    expect(hits[1]!.uri).toContain('line=3')
  })

  test('with no project open there is no folder to search', async () => {
    const calls: string[] = []
    const hits = await createFilesSearchProvider(port(calls)).search('u1', { text: 'greet' })
    expect([hits, calls]).toEqual([[], []])
  })

  test('a search that could not run fails, so the registry reports it instead of "no results"', async () => {
    const broken = createFilesSearchProvider({
      findFiles: async () => {
        throw new Error('ripgrep is missing')
      },
      searchContent: async () => ({ root: '/work/app', matches: [] }),
    })
    expect(broken.search('u1', { text: 'greet', projectId: 'PRJ-1' })).rejects.toThrow(
      'ripgrep is missing',
    )
  })
})
