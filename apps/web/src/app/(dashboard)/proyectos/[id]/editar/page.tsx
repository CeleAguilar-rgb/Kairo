import type { Metadata } from 'next'
import type { ProjectInput } from '@kairo/shared'
import { notFound } from 'next/navigation'

import { PageEnter } from '@/components/layout/PageEnter'
import { ProjectForm } from '@/features/projects'
import { getProject, listSubjectOptions } from '@/features/projects/api'
import { coverKeyOf } from '@/features/projects/types'

export const metadata: Metadata = { title: 'Editar proyecto' }

type EditProjectPageProps = { params: Promise<{ id: string }> }

// "Editar proyecto": el mismo formulario, con los datos del proyecto. Vive fuera del grupo
// (partes) a propósito: no lleva la cabecera ni las pestañas del proyecto.
export default async function EditProjectPage({ params }: EditProjectPageProps) {
  const { id } = await params
  const project = await getProject(id)
  if (!project) notFound()

  const initial: ProjectInput = {
    name: project.name,
    kind: project.kind,
    status: project.status,
    description: project.description ?? '',
    startedOn: project.startedOn,
    goalOn: project.goalOn,
    // Con su id: así cambiar el texto en el formulario no vuelve "nuevo" al objetivo ni le quita lo cumplido.
    objectives: project.objectives.map((objective) => ({ id: objective.id, text: objective.text })),
    links: project.links.map((link) => ({ title: link.title, url: link.url })),
    cover: coverKeyOf(project.coverPath),
    subjectProjectId: project.subjectProjectId ?? null,
  }
  // Una materia no pertenece a otra materia.
  const subjects = project.isSubject ? [] : await listSubjectOptions()

  return (
    <PageEnter>
      <ProjectForm
        mode="edit"
        subjects={subjects}
        projectId={project.id}
        initial={initial}
        initialCoverUrl={project.coverUrl}
        taskCounts={{ done: project.doneCount, total: project.taskCount }}
      />
    </PageEnter>
  )
}
