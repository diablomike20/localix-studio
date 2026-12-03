import { z } from 'zod'

/** Globally unique project reference / canonical id, e.g. `PRJ-3` — short and
 *  token-cheap vs a UUID (mirrors sessions' `LOCALIX-<seq>`). */
export function projectRef(seq: number): string {
  return `PRJ-${seq}`
}

export const projectSchema = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  workingDir: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  /**
   * This is the project an unassigned session lands in (`projects/default-project.ts`).
   *
   * On the wire because the WORKSPACE now has no project-less scope: the client's neutral
   * home is a route to a real project, and it must be able to name which one without
   * re-deriving `~/.localix/workspace` in the browser. Identity is the DIRECTORY, so a
   * renamed "Default" still reports true.
   */
  isDefault: z.boolean(),
})

export const createProjectRequestSchema = z.object({
  name: z.string().min(1),
  workingDir: z.string().min(1),
})

/**
 * Find-or-create a project by filesystem path — the `localix .` / `localix <dir>`
 * CLI entry point. Given an absolute directory, returns the matching project (by
 * workingDir) or mints a new one named after the directory's basename.
 */
export const resolveProjectByPathRequestSchema = z.object({
  path: z.string().min(1),
})

export const resolveProjectByPathResponseSchema = z.object({
  project: projectSchema,
  /** True when a new project was minted for this path, false when one existed. */
  created: z.boolean(),
  /**
   * Set when the input path is an existing FILE (not a directory): the project is
   * resolved from the file's parent dir and this is the absolute file to open in a
   * lightweight editor tab. Null for a directory input.
   */
  filePath: z.string().nullable(),
})

export const updateProjectRequestSchema = z.object({
  // No `workingDir`: a project's folder changes only through `POST /:id/relocate`, which checks it.
  name: z.string().min(1).optional(),
})

export const projectParamsSchema = z.object({
  id: z.string().min(1),
})

export const listProjectsResponseSchema = z.object({
  projects: z.array(projectSchema),
})

export type Project = z.infer<typeof projectSchema>
export type CreateProjectRequest = z.infer<typeof createProjectRequestSchema>
export type ResolveProjectByPathRequest = z.infer<typeof resolveProjectByPathRequestSchema>
export type ResolveProjectByPathResponse = z.infer<typeof resolveProjectByPathResponseSchema>
export type UpdateProjectRequest = z.infer<typeof updateProjectRequestSchema>
