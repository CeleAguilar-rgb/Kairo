'use client'

import type { CreateTaskInput } from '@kairo/shared'
import { AnimatePresence, motion } from 'motion/react'
import dynamic from 'next/dynamic'
import { useMemo, useState, useTransition } from 'react'

import { AddButton } from '@/components/ui/AddButton'
import { playSound } from '@/lib/sound'
import { LineIcon } from '@/components/ui/Card'
import { Doodle } from '@/components/ui/Doodle'
import { FilterOptions, FilterSheet } from '@/components/ui/FilterSheet'
import responsive from '@/components/ui/responsive.module.css'
import { Segmented } from '@/components/ui/Segmented'
import { Swap } from '@/components/ui/Swap'
import { useToast } from '@/components/ui/Toast'
import { projectTone } from '@/features/projects'
import type { IsoDate } from '@/lib/dates'
import { EASE_OUT, PRESS, SPRING } from '@/lib/motion'
import { useNarrowScreen } from '@/lib/use-narrow-screen'

import { createTask, deleteDoneTasks, deleteTask, restoreTask, updateTaskNotes, updateTaskStatus } from '../actions'
import { groupTasks, summarizePending } from '../grouping'
import { STATUS_LABEL, type Task, type TaskStatus } from '../types'

import { DoneNotice } from './DoneNotice'
import { TaskBoard } from './TaskBoard'
import { TaskDeleteDialog } from './TaskDeleteDialog'
import { TaskDetailDrawer } from './TaskDetailDrawer'
import { NO_PROJECT, ProjectFilter } from './ProjectFilter'
import { TaskList } from './TaskList'
import styles from './TasksView.module.css'

// El formulario de nueva tarea trae la validación (zod, ~30 KB) y solo se usa al pulsar
// "Nueva tarea": se descarga en ese momento (o antes, si el mouse se acerca al botón),
// no con cada visita a la pantalla.
const loadCreateDrawer = () =>
  import('./TaskCreateDrawer').then((module) => module.TaskCreateDrawer)
const TaskCreateDrawer = dynamic(loadCreateDrawer, { ssr: false })

type ProjectOption = { id: string; name: string }
type View = 'list' | 'board'

type TasksViewProps = {
  initialTasks: Task[]
  projects: ProjectOption[]
  today: IsoDate
  weekEnd: IsoDate
  // Viene de /tareas?nueva=1 (el "+" de la tarjeta de Inicio).
  startWithCreate: boolean
  // Viene de /tareas?proyecto=<id> ("Ver en el tablero" de un proyecto): el filtro con el que abre.
  initialProjectId?: string
}

// Pantalla Tareas (Tareas.dc.html + TareaNueva.dc.html). Optimista: cada
// acción cambia el estado local al instante y la Server Action va detrás
// (como SeccionesTab); crear es la excepción, porque necesita el id real
// antes de dejar interactuar con la tarjeta.
export function TasksView({
  initialTasks,
  projects,
  today,
  weekEnd,
  startWithCreate,
  initialProjectId,
}: TasksViewProps) {
  const toast = useToast()
  const [tasks, setTasks] = useState(initialTasks)
  // null = la persona todavía no eligió: en el teléfono abre en Lista (el tablero de columnas no cabe) y en
  // pantallas grandes en Tablero. Lo que elija después se respeta aunque gire la pantalla.
  const narrow = useNarrowScreen()
  const [pickedView, setView] = useState<View | null>(null)
  const view: View = pickedView ?? (narrow ? 'list' : 'board')
  const [projectFilter, setProjectFilter] = useState<string>(initialProjectId ?? 'all')
  const [showDone, setShowDone] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(startWithCreate)
  // Se monta la primera vez que se abre y se queda, para que la animación de salida corra.
  const [createLoaded, setCreateLoaded] = useState(startWithCreate)
  const [recentId, setRecentId] = useState<string | null>(null)
  // Tarea esperando confirmación en el diálogo de borrar; null = cerrado.
  const [deletingTask, setDeletingTask] = useState<Task | null>(null)
  // Crear sí espera a la API: necesitamos el id real antes de dejar que la
  // persona interactúe con la tarjeta (marcarla, abrir su detalle). Mover o
  // marcar una ya existente no espera: se ve al instante (startTransition)
  // y el servidor se pone al día detrás.
  const [isCreating, startCreating] = useTransition()
  const [, startTransition] = useTransition()

  const filtered = useMemo(
    () =>
      projectFilter === 'all'
        ? tasks
        : projectFilter === NO_PROJECT
          ? tasks.filter((t) => !t.project)
          : tasks.filter((t) => t.project?.id === projectFilter),
    [tasks, projectFilter],
  )
  const groups = useMemo(
    () => groupTasks(filtered, today, weekEnd, showDone),
    [filtered, today, weekEnd, showDone],
  )
  const openTask = tasks.find((t) => t.id === openId) ?? null
  const activeProject = projects.find((p) => p.id === projectFilter) ?? null

  const pendingTotal = tasks.filter((t) => t.status !== 'done').length
  // El resumen se desvanece en su lugar al marcar una tarea (Swap).
  const summaryText = summarizePending(tasks, today, weekEnd)
  const summary = <Swap value={summaryText} />

  function patch(taskId: string, change: (task: Task) => Task) {
    setTasks((current) => current.map((t) => (t.id === taskId ? change(t) : t)))
  }

  // Optimista: la pantalla cambia al instante y el PATCH va detrás.
  function applyStatus(taskId: string, status: TaskStatus) {
    patch(taskId, (t) => ({
      ...t,
      status,
      doneAt: status === 'done' ? new Date().toISOString() : null,
      // Al cerrar una tarea, sus subtareas quedan hechas (así lo hace el canvas).
      subtasks: status === 'done' ? t.subtasks.map((s) => ({ ...s, done: true })) : t.subtasks,
    }))
  }

  // Devuelve una tarea a como estaba antes de cambiarle el estado: la lista y la API.
  // La API no "desmarca" sola las subtareas que se cerraron junto con la tarea, así que
  // se reabren una por una las que antes estaban pendientes.
  async function revertStatus(previous: Task) {
    patch(previous.id, () => previous)
    const result = await updateTaskStatus(previous.id, previous.status)
    if ('error' in result) {
      toast.show({ message: result.error, icon: 'info' })
      return
    }
    await Promise.all(
      previous.subtasks.filter((s) => !s.done).map((s) => updateTaskStatus(s.id, 'todo')),
    )
  }

  // Notas del detalle. No es optimista: el campo ya muestra lo escrito, y la lista
  // solo se actualiza con lo que la API confirmó que guardó.
  async function saveNotes(task: Task, notes: string): Promise<boolean> {
    const result = await updateTaskNotes(task.id, notes)
    if ('error' in result) {
      toast.show({ message: result.error, icon: 'info' })
      return false
    }
    patch(task.id, (t) => ({ ...t, notes: result.task.notes }))
    return true
  }

  // Marcar hecha o mover de columna: si se marca sin querer, la tarea se va de la lista (las hechas
  // están ocultas) y antes no quedaba rastro. Ahora el aviso dice qué pasó y ofrece "Deshacer";
  // si la API falla, la tarea vuelve a como estaba en vez de quedarse cambiada solo en pantalla.
  function setStatus(task: Task, status: TaskStatus) {
    if (task.status === status) return
    const previous = task
    applyStatus(task.id, status)
    startTransition(async () => {
      const result = await updateTaskStatus(task.id, status)
      if ('error' in result) {
        patch(task.id, () => previous)
        toast.show({ message: result.error, icon: 'info' })
        return
      }
      toast.show({
        message:
          status === 'done'
            ? `"${task.title}" está hecha.`
            : `"${task.title}" pasó a ${STATUS_LABEL[status]}.`,
        icon: status === 'done' ? 'check' : 'info',
        onUndo: () => startTransition(() => revertStatus(previous)),
      })
    })
  }

  function toggleDone(task: Task) {
    if (task.status !== 'done') playSound('done')
    setStatus(task, task.status === 'done' ? 'todo' : 'done')
  }

  function toggleSubtask(task: Task, subtaskId: string) {
    const subtask = task.subtasks.find((s) => s.id === subtaskId)
    if (!subtask) return
    const done = !subtask.done
    patch(task.id, (t) => ({
      ...t,
      subtasks: t.subtasks.map((s) =>
        s.id === subtaskId ? { ...s, done } : s,
      ),
    }))
    startTransition(async () => {
      const result = await updateTaskStatus(subtaskId, done ? 'done' : 'todo')
      if ('error' in result) {
        // Si falla, la subtarea vuelve a como estaba (sin aviso de "Deshacer": se marcan seguido).
        patch(task.id, (t) => ({
          ...t,
          subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !done } : s)),
        }))
        toast.show({ message: result.error, icon: 'info' })
      }
    })
  }

  function handleCreate(input: CreateTaskInput) {
    startCreating(async () => {
      const result = await createTask(input)
      if ('error' in result) {
        toast.show({ message: result.error, icon: 'info' })
        return
      }
      const { task } = result
      setTasks((current) => [task, ...current])
      setRecentId(task.id)
      setTimeout(
        () => setRecentId((current) => (current === task.id ? null : current)),
        2600,
      )
      setCreateOpen(false)
      toast.show({ message: `"${task.title}" se creó.`, icon: 'check' })
    })
  }

  function handleQuickAdd(title: string) {
    handleCreate({
      title,
      projectId: activeProject?.id ?? null,
      status: 'todo',
      priority: 'medium',
      dueOn: null,
      subtasks: [],
      notes: null,
    })
  }

  // Optimista, pero guardando la tarea por si el PATCH falla o la persona
  // pica "Deshacer": sin eso no habría nada que devolver a la lista sin
  // pedírselo otra vez al servidor.
  function handleDeleteConfirm(task: Task) {
    setDeletingTask(null)
    setTasks((current) => current.filter((t) => t.id !== task.id))
    if (openId === task.id) setOpenId(null)

    startTransition(async () => {
      const result = await deleteTask(task.id)
      if ('error' in result) {
        setTasks((current) => [task, ...current])
        toast.show({ message: result.error, icon: 'info' })
        return
      }
      toast.show({
        message: `"${task.title}" se movió a la papelera.`,
        icon: 'trash',
        onUndo: () => {
          setTasks((current) => [task, ...current])
          startTransition(async () => {
            const restored = await restoreTask(task.id)
            if ('error' in restored) toast.show({ message: restored.error, icon: 'info' })
          })
        },
      })
    })
  }

  // No es optimista: son muchas de golpe, así que la lista cambia cuando la API confirma.
  function clearDone() {
    startCreating(async () => {
      const result = await deleteDoneTasks()
      if ('error' in result) {
        toast.show({ message: result.error, icon: 'info' })
        return
      }
      setTasks((current) => current.filter((t) => t.status !== 'done'))
      setOpenId(null)
      toast.show({ message: `${result.total} ${result.total === 1 ? 'tarea hecha se movió' : 'tareas hechas se movieron'} a la papelera.`, icon: 'trash' })
    })
  }

  const pendingIn = (projectId: string) =>
    tasks.filter((t) => (projectId === NO_PROJECT ? !t.project : t.project?.id === projectId) && t.status !== 'done')
      .length

  return (
    <main className={styles.main}>
      <section className={styles.hero}>
        <div className={styles.heading}>
          <div className={styles.titleRow}>
            <motion.h1
              className={styles.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            >
              Tareas
            </motion.h1>
            <motion.span
              className={styles.bolt}
              initial={{ scale: 0, rotate: -50 }}
              animate={{ scale: 1, rotate: 10 }}
              transition={{ ...SPRING.celebrate, delay: 0.5 }}
              whileHover={{ rotate: -8, scale: 1.1 }}
            >
              <Doodle kind="bolt" size={42} />
            </motion.span>
          </div>
          <svg
            className={styles.squiggle}
            width="200"
            height="14"
            viewBox="0 0 300 16"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M3 10c22-8 40 6 64-1s40-8 62 0 44 7 66-1 46-6 72 3 30-3 30-3"
              stroke="var(--accent-line)"
              strokeWidth="5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 0.9, delay: 0.2, ease: 'easeOut' }}
            />
          </svg>
          <motion.p
            className={styles.summary}
            aria-live="polite"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.14 }}
          >
            {summary}
          </motion.p>
        </div>

        <motion.div
          className={styles.controls}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: EASE_OUT, delay: 0.1 }}
        >
          {/* En el tablero las hechas siempre se ven en su columna: ahí el interruptor no aplica y se
              oculta (antes quedaba desactivado y la razón solo salía al pasar el mouse). En el teléfono
              vive dentro del cajón "Filtrar". */}
          {view === 'list' ? (
            <motion.button
              type="button"
              className={[
                styles.doneToggle,
                showDone ? styles.doneToggleOn : null,
                responsive.hideOnPhone,
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={showDone}
              onClick={() => setShowDone((value) => !value)}
              whileTap={PRESS.button}
            >
              <LineIcon d="M5 12l5 5L20 7" size={16} strokeWidth={2} />
              Mostrar hechas
            </motion.button>
          ) : null}
          <Segmented
            label="Vista"
            value={view}
            onChange={setView}
            options={[
              {
                value: 'list',
                label: (
                  <>
                    <LineIcon
                      d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"
                      size={16}
                      strokeWidth={2}
                    />
                    <span className={styles.viewLabel}>Lista</span>
                  </>
                ),
              },
              {
                value: 'board',
                label: (
                  <>
                    <LineIcon
                      d={[
                        'M4.5 4h2A1.5 1.5 0 0 1 8 5.5v13A1.5 1.5 0 0 1 6.5 20h-2A1.5 1.5 0 0 1 3 18.5v-13A1.5 1.5 0 0 1 4.5 4z',
                        'M11.5 4h2A1.5 1.5 0 0 1 15 5.5v7a1.5 1.5 0 0 1-1.5 1.5h-2A1.5 1.5 0 0 1 10 12.5v-7A1.5 1.5 0 0 1 11.5 4z',
                        'M18.5 4h1A1.5 1.5 0 0 1 21 5.5v10a1.5 1.5 0 0 1-1.5 1.5h-1a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 18.5 4z',
                      ]}
                      size={16}
                      strokeWidth={2}
                    />
                    <span className={styles.viewLabel}>Tablero</span>
                  </>
                ),
              },
            ]}
          />
          {/* Teléfono: "Mostrar hechas" y el proyecto se juntan en un cajón "Filtrar", para que todo quepa en una fila. */}
          <FilterSheet title="Filtrar tareas" badge={(projectFilter === 'all' ? 0 : 1) + (showDone && view === 'list' ? 1 : 0)} className={[responsive.phoneOnly, styles.pushRight].join(' ')}>
            {(close) => (
              <>
                <FilterOptions
                  label="Proyecto"
                  mode="single"
                  options={[
                    { value: 'all', label: 'Todos los proyectos', count: pendingTotal },
                    { value: NO_PROJECT, label: 'Sin proyecto', count: pendingIn(NO_PROJECT) },
                    ...projects.map((project) => ({
                      value: project.id,
                      label: project.name,
                      count: pendingIn(project.id),
                      leading: <span className={styles.projectDot} style={{ background: projectTone(project.id) }} aria-hidden="true" />,
                    })),
                  ]}
                  isSelected={(value) => value === projectFilter}
                  onSelect={(value) => {
                    setProjectFilter(value)
                    close()
                  }}
                />
                {view === 'list' ? (
                  <FilterOptions
                    label="Mostrar"
                    mode="multi"
                    options={[{ value: 'done', label: 'Tareas hechas' }]}
                    isSelected={() => showDone}
                    onSelect={() => setShowDone((value) => !value)}
                  />
                ) : null}
              </>
            )}
          </FilterSheet>
          <AddButton
            label="Nueva tarea"
            onClick={() => {
              setCreateLoaded(true)
              setCreateOpen(true)
            }}
            onPreload={() => void loadCreateDrawer()}
          />
        </motion.div>
      </section>

      <DoneNotice done={tasks.length - pendingTotal} pending={isCreating} onClear={clearDone} />

      <div className={[styles.filters, responsive.hideOnPhone].join(' ')}>
        <ProjectFilter
          value={projectFilter}
          onChange={setProjectFilter}
          options={[{ id: 'all', name: 'Todos los proyectos', count: pendingTotal }, { id: NO_PROJECT, name: 'Sin proyecto', count: pendingIn(NO_PROJECT) }, ...projects.map((project) => ({ id: project.id, name: project.name, count: pendingIn(project.id) }))]}
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 8 }}
          animate={{
            opacity: 1,
            y: 0,
            transition: { duration: 0.3, ease: EASE_OUT },
          }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
        >
          {view === 'list' ? (
            <TaskList
              groups={groups}
              today={today}
              weekEnd={weekEnd}
              openId={openId}
              recentId={recentId}
              quickProjectName={activeProject?.name ?? 'Sin proyecto'}
              onToggleDone={toggleDone}
              onOpen={(task) => setOpenId(task.id)}
              onQuickAdd={handleQuickAdd}
              onDelete={setDeletingTask}
            />
          ) : (
            <TaskBoard
              tasks={filtered}
              today={today}
              weekEnd={weekEnd}
              onOpen={(task) => setOpenId(task.id)}
              onMove={setStatus}
              onDelete={setDeletingTask}
            />
          )}
        </motion.div>
      </AnimatePresence>

      <TaskDetailDrawer
        task={openTask}
        today={today}
        onClose={() => setOpenId(null)}
        onToggleDone={toggleDone}
        onToggleSubtask={toggleSubtask}
        onChangeStatus={setStatus}
        onDelete={setDeletingTask}
        onSaveNotes={saveNotes}
      />
      <TaskDeleteDialog
        task={deletingTask}
        onClose={() => setDeletingTask(null)}
        onConfirm={handleDeleteConfirm}
      />
      {createLoaded ? (
        <TaskCreateDrawer
          open={createOpen}
          projects={projects}
          defaultProjectId={activeProject?.id ?? null}
          pending={isCreating}
          onClose={() => setCreateOpen(false)}
          onCreate={handleCreate}
        />
      ) : null}
    </main>
  )
}
