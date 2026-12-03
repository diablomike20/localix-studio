import { Hono } from 'hono'
import { zValidator } from '../../lib/validator'
import type { AppContext } from '../../app'
import {
  contentSearchQuerySchema,
  fileCreateRequestSchema,
  fileDeleteRequestSchema,
  filePasteRequestSchema,
  filePathRequestSchema,
  fileReadQuerySchema,
  fileRenameRequestSchema,
  fileSearchQuerySchema,
  fileWriteRequestSchema,
  replaceContentRequestSchema,
  treeQuerySchema,
  projectParamsSchema,
} from './route-schemas'
import type { ProjectFilesService } from './service'

/** A project's file browser: read/write, tree, entry ops, search/replace. */
export function createProjectFilesRoutes(service: ProjectFilesService) {
  return new Hono<AppContext>()
    .get(
      '/projects/:id/file',
      zValidator('param', projectParamsSchema),
      zValidator('query', fileReadQuerySchema),
      async (c) => {
        const q = c.req.valid('query')
        return c.json(
          await service.readFile(c.get('userId'), c.req.valid('param').id, q.path, {
            full: q.full !== undefined,
            knownHash: q.knownHash,
            signal: c.req.raw.signal,
          }),
          200,
        )
      },
    )
    .put(
      '/projects/:id/file',
      zValidator('param', projectParamsSchema),
      zValidator('json', fileWriteRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.writeFile(
            c.get('userId'),
            c.req.valid('param').id,
            body.path,
            body.content,
            body.baseHash,
          ),
          200,
        )
      },
    )
    .get(
      '/projects/:id/tree',
      zValidator('param', projectParamsSchema),
      zValidator('query', treeQuerySchema),
      async (c) => {
        return c.json(
          await service.listDirectory(
            c.get('userId'),
            c.req.valid('param').id,
            c.req.valid('query').path,
          ),
          200,
        )
      },
    )
    .post(
      '/projects/:id/file-create',
      zValidator('param', projectParamsSchema),
      zValidator('json', fileCreateRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.createFileEntry(
            c.get('userId'),
            c.req.valid('param').id,
            body.parentPath,
            body.name,
            body.kind,
          ),
          200,
        )
      },
    )
    .post(
      '/projects/:id/file-rename',
      zValidator('param', projectParamsSchema),
      zValidator('json', fileRenameRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.renameFileEntry(
            c.get('userId'),
            c.req.valid('param').id,
            body.path,
            body.newName,
          ),
          200,
        )
      },
    )
    .post(
      '/projects/:id/file-paste',
      zValidator('param', projectParamsSchema),
      zValidator('json', filePasteRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.pasteFileEntry(
            c.get('userId'),
            c.req.valid('param').id,
            body.source,
            body.destDir,
            body.mode,
          ),
          200,
        )
      },
    )
    .post(
      '/projects/:id/file-delete',
      zValidator('param', projectParamsSchema),
      zValidator('json', fileDeleteRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.deleteFileEntry(c.get('userId'), c.req.valid('param').id, body.path, {
            permanent: body.permanent,
          }),
          200,
        )
      },
    )
    .post(
      '/projects/:id/file-duplicate',
      zValidator('param', projectParamsSchema),
      zValidator('json', filePathRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.duplicateFileEntry(c.get('userId'), c.req.valid('param').id, body.path),
          200,
        )
      },
    )
    .post('/projects/:id/file-undo', zValidator('param', projectParamsSchema), async (c) => {
      return c.json(await service.undoFileOp(c.get('userId'), c.req.valid('param').id), 200)
    })
    .post(
      '/projects/:id/file-reveal',
      zValidator('param', projectParamsSchema),
      zValidator('json', filePathRequestSchema),
      async (c) => {
        const body = c.req.valid('json')
        return c.json(
          await service.revealFileEntry(c.get('userId'), c.req.valid('param').id, body.path),
          200,
        )
      },
    )
    .get(
      '/projects/:id/files',
      zValidator('param', projectParamsSchema),
      zValidator('query', fileSearchQuerySchema),
      async (c) => {
        const { q, limit, offset, mode, type, ext, includeIgnored } = c.req.valid('query')
        return c.json(
          await service.findFiles(c.get('userId'), c.req.valid('param').id, q ?? '', {
            limit,
            offset,
            mode,
            type,
            extensions: ext
              ? ext
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : undefined,
            includeIgnored,
          }),
          200,
        )
      },
    )
    .get(
      '/projects/:id/search-content',
      zValidator('param', projectParamsSchema),
      zValidator('query', contentSearchQuerySchema),
      async (c) => {
        const {
          q,
          limit,
          regex,
          caseSensitive,
          wholeWord,
          glob,
          excludeGlob,
          contextLines,
          includeIgnored,
        } = c.req.valid('query')
        return c.json(
          await service.searchContent(c.get('userId'), c.req.valid('param').id, q ?? '', {
            limit,
            regex,
            caseSensitive,
            wholeWord,
            glob,
            excludeGlob,
            contextLines,
            includeIgnored,
          }),
          200,
        )
      },
    )
    .post(
      '/projects/:id/replace-content',
      zValidator('param', projectParamsSchema),
      zValidator('json', replaceContentRequestSchema),
      async (c) => {
        const {
          q,
          replacement,
          regex,
          caseSensitive,
          wholeWord,
          glob,
          excludeGlob,
          includeIgnored,
        } = c.req.valid('json')
        return c.json(
          await service.replaceContent(c.get('userId'), c.req.valid('param').id, q, replacement, {
            regex,
            caseSensitive,
            wholeWord,
            glob,
            excludeGlob,
            includeIgnored,
          }),
          200,
        )
      },
    )
}
