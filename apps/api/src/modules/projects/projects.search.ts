import { Inject, Injectable } from '@nestjs/common'
import { and, desc, eq, isNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { DB } from '../../common/db/db.module.js'
import { hit, ModuleSearch } from '../../common/search/module-search.js'
import { matches, PER_KIND, SearchRegistry } from '../../common/search/search.registry.js'
import { projects } from '../../db/schema/projects.js'

// Ctrl+K en Proyectos: por nombre. `detail` es su tipo: `school` es una materia (lleva a /escuela) y
// `school_project` un proyecto de Escuela.
@Injectable()
export class ProjectsSearch extends ModuleSearch {
  constructor(
    @Inject(DB) private readonly db: PostgresJsDatabase,
    @Inject(SearchRegistry) registry: SearchRegistry,
  ) {
    super(registry)
  }

  async search(userId: string, pattern: string) {
    const rows = await this.db
      .select({ id: projects.id, name: projects.name, kind: projects.kind, isSubject: projects.isSubject })
      .from(projects)
      .where(and(eq(projects.userId, userId), isNull(projects.deletedAt), matches(projects.name, pattern)))
      .orderBy(desc(projects.createdAt))
      .limit(PER_KIND)
    return rows.map((row) => hit({ kind: 'project', id: row.id, title: row.name, detail: detailOf(row) }))
  }
}

export function detailOf(row: { kind: string; isSubject: boolean }) {
  if (row.isSubject) return 'school'
  return row.kind === 'school' ? 'school_project' : row.kind
}
