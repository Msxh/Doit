import type { CustomListIconKey, ListIconKey } from './listIcons'

export type { CustomListIconKey, ListIconKey, ListIconTone, SystemListIconKey } from './listIcons'

export type ID = string

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'DATABASE_ERROR'
  | 'BACKUP_ERROR'
  | 'PERMISSION_ERROR'
  | 'SHORTCUT_UNAVAILABLE'
  | 'INTERNAL_ERROR'

export interface AppError {
  code: AppErrorCode
  message: string
  details?: Record<string, unknown>
}

export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError }

export type TaskStatus = 'active' | 'completed' | 'deleted'
export type Priority = 'none' | 'low' | 'medium' | 'high'
export type EntityKind = 'task' | 'note'
export type ThemeMode = 'system' | 'light' | 'dark'
export type SortMode = 'manual' | 'due' | 'priority' | 'title' | 'created'
export type ViewId = 'inbox' | 'today' | 'next7' | 'all' | 'completed' | 'trash' | 'quadrant' | 'calendar' | 'search'
export type TaskListViewId = Exclude<ViewId, 'search'>
export type SearchKind = 'task' | 'list'
export type SearchDateFilter = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'no-date'
export type SearchTaskStatus = 'active' | 'completed' | 'all'
export type ListViewType = 'list' | 'board' | 'timeline'
export type ListContentType = 'task' | 'note' | 'mixed'
export type SmartVisibility = 'all' | 'list-only'

export interface RichTextNode {
  type?: string
  attrs?: Record<string, unknown>
  content?: RichTextNode[]
  marks?: Array<{ type: string; attrs?: Record<string, unknown>; [key: string]: unknown }>
  text?: string
  [key: string]: unknown
}

export interface RichTextDocument extends RichTextNode {
  type: 'doc'
}

export interface RepeatRuleDTO {
  rrule: string
  mode: 'scheduled' | 'completion'
}

export interface ReminderDTO {
  id: ID
  taskId: ID
  offsetMinutes: number | null
  triggerAt: string | null
  snoozedUntil: string | null
  firedAt: string | null
}

export interface SubtaskDTO {
  id: ID
  taskId: ID
  title: string
  completed: boolean
  position: number
}

export interface TaskDTO {
  id: ID
  listId: ID
  title: string
  description: RichTextDocument
  descriptionText: string
  status: TaskStatus
  priority: Priority
  pinned: boolean
  startAt: string | null
  dueAt: string | null
  allDay: boolean
  localDate: string | null
  timezone: string
  repeatRule: RepeatRuleDTO | null
  position: number
  revision: number
  createdAt: string
  updatedAt: string
  completedAt: string | null
  deletedAt: string | null
  tags: TagDTO[]
  subtasks: SubtaskDTO[]
  reminders: ReminderDTO[]
}

export interface NoteDTO {
  id: ID
  listId: ID
  title: string
  content: RichTextDocument
  contentText: string
  pinned: boolean
  status: 'active' | 'deleted'
  position: number
  revision: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  tags: TagDTO[]
}

export interface FolderDTO {
  id: ID
  name: string
  position: number
}

export interface ListDTO {
  id: ID
  folderId: ID | null
  name: string
  color: string
  icon: ListIconKey
  system: boolean
  position: number
  itemCount: number
  viewType: ListViewType
  contentType: ListContentType
  smartVisibility: SmartVisibility
}

export interface CreateListInput {
  name: string
  folderId: ID | null
  color: string
  icon: CustomListIconKey
  viewType: ListViewType
  contentType: Exclude<ListContentType, 'mixed'>
  smartVisibility: SmartVisibility
}

export type UpdateListInput = Partial<CreateListInput>

export interface TagDTO {
  id: ID
  name: string
  color: string
}

export interface TaskQuery {
  view?: TaskListViewId
  listId?: ID
  tagId?: ID
  search?: string
  includeCompleted?: boolean
  sort?: SortMode
  limit?: number
  offset?: number
}

export interface CalendarItemDTO {
  id: ID
  taskId: ID
  occurrenceKey: string | null
  title: string
  start: string
  end: string | null
  allDay: boolean
  priority: Priority
  completed: boolean
  listColor: string
}

export type TaskSearchQuery = {
  kind: 'task'
  text?: string
  listId?: ID
  tagId?: ID
  date?: SearchDateFilter
  priority?: Priority
  status?: SearchTaskStatus
}

export type ListSearchQuery = {
  kind: 'list'
  text: string
}

export type SearchQuery = TaskSearchQuery | ListSearchQuery

export interface SearchResultDTO {
  tasks: TaskDTO[]
  lists: ListDTO[]
}

export interface SettingsDTO {
  theme: ThemeMode
  globalShortcut: string
  launchAtLogin: boolean
  notificationsEnabled: boolean
  defaultListId: ID
  weekStartsOn: 0 | 1
}

export interface BackupManifest {
  format: 'doit-backup'
  version: 1
  appVersion: string
  schemaVersion: number
  createdAt: string
}

export interface BackupInfoDTO {
  fileName: string
  createdAt: string
  size: number
  kind: 'daily' | 'weekly' | 'protection'
}

export interface CreateTaskInput {
  title: string
  listId?: ID
  description?: RichTextDocument
  descriptionText?: string
  priority?: Priority
  startAt?: string | null
  dueAt?: string | null
  allDay?: boolean
  localDate?: string | null
  timezone?: string
  repeatRule?: RepeatRuleDTO | null
  tags?: ID[]
  subtasks?: Array<Pick<SubtaskDTO, 'title' | 'completed' | 'position'>>
  reminders?: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>
}

export type TaskPatchInput = Partial<Omit<CreateTaskInput, 'title'>> & {
  title?: string
  pinned?: boolean
  position?: number
}

export interface CreateNoteInput {
  title: string
  listId?: ID
  content?: RichTextDocument
  contentText?: string
  tags?: ID[]
}

export type NotePatchInput = Partial<CreateNoteInput> & { pinned?: boolean; position?: number }

export interface UpdateTaskOccurrenceInput {
  taskId: ID
  occurrenceKey: string | null
  startAt: string
  dueAt: string | null
  allDay: boolean
  localDate: string | null
  scope: 'occurrence' | 'series'
}

export interface EntityChangedEvent {
  entity: EntityKind | 'list' | 'tag' | 'settings' | 'backup'
  id?: ID
}

export interface DoitAPI {
  tasks: {
    list(query: TaskQuery): Promise<Result<TaskDTO[]>>
    get(id: ID): Promise<Result<TaskDTO>>
    create(input: CreateTaskInput): Promise<Result<TaskDTO>>
    update(id: ID, patch: TaskPatchInput, expectedRevision: number): Promise<Result<TaskDTO>>
    complete(id: ID, occurrenceKey?: string | null): Promise<Result<TaskDTO>>
    remove(id: ID): Promise<Result<void>>
    restore(id: ID): Promise<Result<TaskDTO>>
  }
  notes: {
    list(listId?: ID, status?: 'active' | 'deleted'): Promise<Result<NoteDTO[]>>
    get(id: ID): Promise<Result<NoteDTO>>
    create(input: CreateNoteInput): Promise<Result<NoteDTO>>
    update(id: ID, patch: NotePatchInput, expectedRevision: number): Promise<Result<NoteDTO>>
    remove(id: ID): Promise<Result<void>>
    restore(id: ID): Promise<Result<NoteDTO>>
  }
  lists: {
    all(): Promise<Result<{ folders: FolderDTO[]; lists: ListDTO[] }>>
    create(input: CreateListInput): Promise<Result<ListDTO>>
    update(id: ID, patch: UpdateListInput): Promise<Result<ListDTO>>
    createFolder(name: string): Promise<Result<FolderDTO>>
    remove(id: ID): Promise<Result<void>>
  }
  tags: {
    all(): Promise<Result<TagDTO[]>>
    create(name: string, color?: string): Promise<Result<TagDTO>>
  }
  calendar: {
    range(start: string, end: string): Promise<Result<CalendarItemDTO[]>>
    updateOccurrence(input: UpdateTaskOccurrenceInput): Promise<Result<void>>
  }
  search: {
    query(query: SearchQuery): Promise<Result<SearchResultDTO>>
  }
  trash: {
    empty(): Promise<Result<void>>
  }
  backup: {
    health(): Promise<Result<boolean>>
    list(): Promise<Result<BackupInfoDTO[]>>
    export(): Promise<Result<string | null>>
    import(): Promise<Result<boolean>>
    restore(fileName: string): Promise<Result<boolean>>
  }
  settings: {
    get(): Promise<Result<SettingsDTO>>
    update(patch: Partial<SettingsDTO>): Promise<Result<SettingsDTO>>
  }
  window: {
    minimize(): void
    maximize(): void
    close(): void
    show(): void
  }
  events: {
    onEntityChanged(callback: (event: EntityChangedEvent) => void): () => void
    onQuickAdd(callback: () => void): () => void
    onOpenSettings(callback: () => void): () => void
    onOpenTask(callback: (taskId: ID) => void): () => void
  }
}

export const EMPTY_DOCUMENT: RichTextDocument = { type: 'doc', content: [{ type: 'paragraph' }] }
