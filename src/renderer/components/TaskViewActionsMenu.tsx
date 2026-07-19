import { useEffect } from 'react'
import type { ListDTO, RelocateTaskInput, TagDTO, TaskDTO, TaskPatchInput } from '../../shared/types'
import { unwrap } from '../api'
import TaskActionsMenu from './TaskActionsMenu'

export type TaskViewMenuState = {
  taskId: string
  revision: number
  anchor: HTMLButtonElement
  anchorPoint: { x: number; y: number } | null
}

interface Props {
  state: TaskViewMenuState | null
  tasks: TaskDTO[]
  lists: ListDTO[]
  tags: TagDTO[]
  weekStartsOn: 0 | 1
  timeZone: string
  focusMinutes?: number
  onClose: () => void
  onSelect: (id: string) => void
  onUpdate?: (task: TaskDTO, patch: TaskPatchInput) => Promise<unknown>
  onRelocate?: (task: TaskDTO, patch: Omit<RelocateTaskInput, 'taskId' | 'expectedRevision'>) => Promise<unknown>
  onToggleCompletion?: (task: TaskDTO) => Promise<unknown>
  onAbandonTask?: (task: TaskDTO) => Promise<unknown>
  onSkipTaskOccurrence?: (task: TaskDTO, occurrenceKey: string) => Promise<unknown>
  onRestoreTask?: (task: TaskDTO) => Promise<unknown>
  onRemoveTask?: (task: TaskDTO) => Promise<unknown>
  onOpenSubtask?: (task: TaskDTO) => void
  onStartTaskFocus?: (task: TaskDTO, mode: 'pomodoro' | 'stopwatch') => Promise<unknown>
  onDuplicateTask?: (task: TaskDTO) => Promise<unknown>
  onCopyTaskLink?: (task: TaskDTO) => Promise<unknown>
  onOpenTaskStickyNote?: (task: TaskDTO) => Promise<unknown>
  onConvertTaskToNote?: (task: TaskDTO) => Promise<unknown>
  onCreateTag?: (name: string) => Promise<TagDTO>
}

export default function TaskViewActionsMenu(props: Props) {
  const task = props.state ? props.tasks.find((item) => item.id === props.state!.taskId) ?? null : null

  useEffect(() => {
    if (props.state && (!task || task.revision !== props.state.revision)) props.onClose()
  }, [props, task])

  if (!props.state || !task || task.revision !== props.state.revision) return null
  return <TaskActionsMenu
    task={task}
    anchor={props.state.anchor}
    anchorPoint={props.state.anchorPoint}
    lists={props.lists}
    tags={props.tags}
    weekStartsOn={props.weekStartsOn}
    timeZone={props.timeZone}
    focusMinutes={props.focusMinutes}
    onLoadSections={async (listId) => unwrap(await window.doit.sections.list(listId))}
    onClose={props.onClose}
    onUpdate={(patch) => props.onUpdate?.(task, patch) ?? Promise.resolve()}
    onRelocate={(patch) => props.onRelocate?.(task, patch) ?? Promise.resolve()}
    onComplete={() => props.onToggleCompletion?.(task) ?? Promise.resolve()}
    onAbandon={props.onAbandonTask ? () => props.onAbandonTask!(task) : undefined}
    onSkipOccurrence={props.onSkipTaskOccurrence ? (occurrenceKey) => props.onSkipTaskOccurrence!(task, occurrenceKey) : undefined}
    onRestore={() => props.onRestoreTask?.(task) ?? Promise.resolve()}
    onRemove={() => props.onRemoveTask?.(task) ?? Promise.resolve()}
    onOpenSubtask={() => props.onOpenSubtask ? props.onOpenSubtask(task) : props.onSelect(task.id)}
    onStartFocus={props.onStartTaskFocus ? (mode) => props.onStartTaskFocus!(task, mode) : undefined}
    onDuplicate={props.onDuplicateTask ? () => props.onDuplicateTask!(task) : undefined}
    onCopyLink={props.onCopyTaskLink ? () => props.onCopyTaskLink!(task) : undefined}
    onOpenStickyNote={() => props.onOpenTaskStickyNote ? props.onOpenTaskStickyNote(task) : Promise.resolve(props.onSelect(task.id))}
    onConvertToNote={props.onConvertTaskToNote ? () => props.onConvertTaskToNote!(task) : undefined}
    onCreateTag={props.onCreateTag}
  />
}

export function contextMenuState(task: TaskDTO, anchor: HTMLButtonElement, anchorPoint: { x: number; y: number } | null): TaskViewMenuState {
  return { taskId: task.id, revision: task.revision, anchor, anchorPoint }
}
