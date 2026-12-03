import type { Project } from './contracts'
import { isDefaultProject } from './default-project'
import type { ProjectRecord } from './repository'

export const toDto = (record: ProjectRecord): Project => ({
  id: record.id,
  userId: record.userId,
  name: record.name,
  workingDir: record.workingDir,
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
  // The DIRECTORY decides, exactly as `resolveDefaultProject` matches it — never the name,
  // which the user may change without changing which project this is.
  isDefault: isDefaultProject(record),
})
