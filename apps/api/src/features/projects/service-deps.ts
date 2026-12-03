import type { Kysely } from 'kysely'

import type { AppDatabase } from '../../db'

export interface ProjectsServiceDeps {
  db: Kysely<AppDatabase>
  now?: () => string
}
