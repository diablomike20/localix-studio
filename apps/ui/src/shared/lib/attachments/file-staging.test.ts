import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { filesToAttachments } from '@/shared/lib/attachments/file-staging'

// This runner has no DOM, so no FileReader: restoring the original by assignment would leave the
// key behind as `undefined` for every later file.
afterAll(() => {
  Reflect.deleteProperty(globalThis, 'FileReader')
})

const realCreate = URL.createObjectURL.bind(URL)
const realFetch = globalThis.fetch
let created: string[] = []

/** A FileReader that fails on `bad.*` and reads every other file as four fixed bytes. */
function stubReader(): void {
  globalThis.FileReader = class {
    result: string | null = null
    error: unknown = null
    onload: (() => void) | null = null
    onerror: (() => void) | null = null
    readAsDataURL(file: File) {
      queueMicrotask(() => {
        if (file.name.startsWith('bad.')) {
          this.error = new Error('read failed')
          this.onerror?.()
          return
        }
        this.result = 'data:application/octet-stream;base64,AQIDBA=='
        this.onload?.()
      })
    }
    readAsText(_file: File) {
      queueMicrotask(() => {
        this.result = 'text'
        this.onload?.()
      })
    }
  } as unknown as typeof FileReader
}

beforeEach(() => {
  created = []
  URL.createObjectURL = ((f: File) => {
    const url = `blob:mock/${f.name}`
    created.push(url)
    return url
  }) as typeof URL.createObjectURL
  stubReader()
})

afterEach(() => {
  URL.createObjectURL = realCreate
  globalThis.fetch = realFetch
})

const small = (name: string, type: string) =>
  new File([new Uint8Array([1, 2, 3, 4])], name, { type })

/** Bigger than the inline limit, without allocating a matching buffer. */
const large = (name: string, type: string): File => ({ name, type, size: 60 * 1024 }) as File

describe('staging a comment draft attachments', () => {
  test('one unreadable file does not discard the good files, and is reported', async () => {
    const { pending, rejected } = await filesToAttachments([
      small('good.png', 'image/png'),
      small('bad.png', 'image/png'),
    ])

    expect(pending.map((p) => p.attachment.name)).toEqual(['good.png'])
    expect(rejected).toEqual(['bad.png: read failed'])
    // Only the staged file holds a preview URL: the failed read minted none to leak.
    expect(created).toEqual([pending[0]!.previewUrl!])
  })

  test('an image and an audio clip stage with a preview, text inline', async () => {
    const { pending, rejected } = await filesToAttachments([
      small('shot.png', 'image/png'),
      small('voice.wav', 'audio/wav'),
      small('notes.md', ''),
    ])

    expect(rejected).toEqual([])
    expect(pending[0]!.attachment).toMatchObject({ kind: 'image', data: 'AQIDBA==' })
    expect(pending[0]!.previewUrl).toBe('blob:mock/shot.png')
    expect(pending[1]!.attachment).toMatchObject({ kind: 'audio', mediaType: 'audio/wav' })
    expect(pending[1]!.previewUrl).toBe('blob:mock/voice.wav')
    expect(pending[2]!.attachment).toMatchObject({ kind: 'text', text: 'text' })
  })

  test('a file the chat names only is staged without reading its bytes', async () => {
    const { pending } = await filesToAttachments([small('bad.zip', 'application/zip')])

    // `bad.*` fails to read in this stub: staging succeeds because it never reads.
    expect(pending[0]!.attachment).toEqual({
      kind: 'file',
      name: 'bad.zip',
      size: 4,
      mediaType: 'application/zip',
    })
  })

  test('any other file stages as a file, typed by its name when the browser gives none', async () => {
    const { pending, rejected } = await filesToAttachments([
      small('spec.pdf', 'application/pdf'),
      small('report.docx', ''),
      small('clip.mp4', 'video/mp4'),
      small('blob.bin', ''),
    ])

    expect(rejected).toEqual([])
    expect(pending.map((p) => p.attachment.kind)).toEqual(['file', 'file', 'file', 'file'])
    expect(pending.map((p) => (p.attachment as { mediaType: string }).mediaType)).toEqual([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'video/mp4',
      'application/octet-stream',
    ])
    expect(created).toEqual([])
  })
})

describe('large files', () => {
  // Nothing may leave the machine for a draft: the chat takes an image's bytes and a file's name.
  const noUpload = (() => {
    throw new Error('a staged file must not be uploaded')
  }) as unknown as typeof fetch

  test('a large image keeps its bytes, so the chat receives the picture', async () => {
    globalThis.fetch = noUpload

    const { pending, rejected } = await filesToAttachments([large('big.png', 'image/png')])

    expect(rejected).toEqual([])
    expect(pending[0]!.attachment).toMatchObject({ kind: 'image', data: 'AQIDBA==' })
    expect(pending[0]!.previewUrl).toBe('blob:mock/big.png')
  })

  test('a large text file stages by name instead of pasting its whole text', async () => {
    globalThis.fetch = noUpload

    const { pending } = await filesToAttachments([large('server.log', 'text/plain')])

    expect(pending[0]!.attachment).toEqual({
      kind: 'file',
      name: 'server.log',
      size: 60 * 1024,
      mediaType: 'text/plain',
    })
  })
})
