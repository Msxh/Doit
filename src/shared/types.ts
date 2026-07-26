import type { CustomListIconKey, ListIconKey } from './listIcons'

export type { CustomListIconKey, ListIconKey, ListIconTone, SystemListIconKey } from './listIcons'

export type ID = string

export type AppErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'DATABASE_ERROR'
  | 'MIGRATION_ERROR'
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

export type TaskStatus = 'active' | 'completed' | 'abandoned' | 'deleted'
export type Priority = 'none' | 'low' | 'medium' | 'high'
export type EntityKind = 'task' | 'note'
export type ThemeMode = 'system' | 'light' | 'dark'
export type InterfaceStyle = 'classic' | 'card'
export type AppearanceThemeSource = 'color' | 'image'
export type InterfaceDensity = 'compact' | 'comfortable' | 'spacious'
export type CompletedTaskStyle = 'line-through' | 'fade' | 'plain'
export type ColorTheme = 'blue' | 'sky' | 'mint' | 'teal' | 'reed' | 'amber' | 'rose' | 'purple' | 'brown' | 'navy' | 'gray' | 'custom'
export type AppearanceBackgroundPreset = 'spring-lantern' | 'spring-garden' | 'spring-fireworks' | 'city-tokyo' | 'city-newyork' | 'city-guangzhou' | 'city-shenzhen' | 'photo-tower' | 'photo-tide' | 'photo-dune' | 'photo-leaves' | 'photo-birds' | 'photo-night' | 'photo-bloom' | 'photo-snow' | 'photo-meadow' | 'photo-ridge'
export type AppearanceAppIcon = 'default' | 'rose' | 'sky' | 'mint' | 'amber' | 'purple' | 'navy' | 'night'
export type SortMode = 'manual' | 'due' | 'priority' | 'title' | 'created' | 'updated' | 'tag'
export type SortDirection = 'asc' | 'desc'
export type GroupMode = 'none' | 'custom' | 'list' | 'time' | 'created' | 'priority' | 'tag'
export type DateDisplayMode = 'task-time' | 'countdown'
export type TaskDetailStyle = 'sidebar' | 'modal'
export type ViewId = 'inbox' | 'today' | 'tomorrow' | 'next7' | 'all' | 'completed' | 'abandoned' | 'trash' | 'quadrant' | 'calendar' | 'focus' | 'habits' | 'search'
export type TaskListViewId = 'inbox' | 'today' | 'tomorrow' | 'next7' | 'all' | 'completed' | 'abandoned' | 'trash' | 'quadrant' | 'calendar'
export type SearchKind = 'task' | 'list'
export type SearchDateFilter = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'no-date'
export type SearchTaskStatus = 'active' | 'completed' | 'abandoned' | 'all'
export type ListViewType = 'list' | 'board' | 'timeline'
export type TimelineScale = 'day' | 'week'
export type ListContentType = 'task' | 'note' | 'mixed'
export type SmartVisibility = 'all' | 'list-only'
export type QuadrantId = 'important-urgent' | 'important-not-urgent' | 'not-important-urgent' | 'not-important-not-urgent'
export type QuadrantRuleDate = 'any' | 'urgent' | 'not-urgent' | 'overdue' | 'today' | 'tomorrow' | 'future' | 'no-date'

export interface QuadrantRuleDTO {
  operator: 'and' | 'or'
  listIds: ID[]
  tagIds: ID[]
  priorities: Priority[]
  date: QuadrantRuleDate
  taskIds: ID[]
}

export interface QuadrantRulesDTO {
  enabled: boolean
  quadrants: Record<QuadrantId, QuadrantRuleDTO>
  order?: QuadrantId[]
  names?: Partial<Record<QuadrantId, string>>
}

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

export interface AttachmentDTO {
  id: ID
  taskId: ID
  assetId: ID
  name: string
  mimeType: string
  size: number
  createdAt: string
}

export interface CheckItemDTO {
  id: ID
  taskId: ID
  title: string
  completed: boolean
  position: number
  dueAt?: string | null
  reminderAt?: string | null
}

export interface TaskDTO {
  id: ID
  listId: ID
  parentTaskId: ID | null
  sectionId: ID | null
  parentPath: Array<{ id: ID; title: string }>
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
  estimatedFocusMinutes?: number | null
  position: number
  revision: number
  createdAt: string
  updatedAt: string
  completedAt: string | null
  abandonedAt?: string | null
  deletedAt: string | null
  tags: TagDTO[]
  checkItems: CheckItemDTO[]
  reminders: ReminderDTO[]
  attachments?: AttachmentDTO[]
}

export type AssetKind = 'attachment' | 'font' | 'background' | 'avatar'

export interface AssetDTO {
  id: ID
  kind: AssetKind
  relativePath: string
  originalName: string
  mimeType: string
  size: number
  sha256: string
  createdAt: string
}

export interface FontAssetDTO extends AssetDTO {
  kind: 'font'
  family: string
}

export interface TaskTemplateDTO {
  id: ID
  name: string
  snapshot: CreateTaskInput
  createdAt: string
  updatedAt: string
}

export interface NoteDTO {
  id: ID
  listId: ID
  sectionId: ID | null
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

export interface SectionDTO {
  id: ID
  listId: ID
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
  /** Pinned lists sort before ordinary lists within the sidebar. */
  pinned?: boolean
  /** Archived lists are excluded from active smart views but remain recoverable. */
  archivedAt?: string | null
  itemCount: number
  taskCount?: number
  noteCount?: number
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

export type UpdateListInput = Partial<CreateListInput> & { position?: number }

export interface TagDTO {
  id: ID
  name: string
  color: string
  icon?: string | null
  parentTagId: ID | null
  position: number
  pinned: boolean
}

export type TaskScope =
  | { kind: 'smart'; view: TaskListViewId }
  | { kind: 'list'; listId: ID }
  | { kind: 'folder'; folderId: ID }
  | { kind: 'tag'; tagId: ID }
  | { kind: 'filter'; filterId: ID }

export interface TaskQuery {
  scope?: TaskScope
  search?: string
  includeCompleted?: boolean
  sort?: SortMode
  direction?: SortDirection
  limit?: number
  offset?: number
}

export type FilterRelativeDate = 'overdue' | 'today' | 'tomorrow' | 'next7' | 'this-week' | 'next-week' | 'this-month' | 'future' | 'no-date'

export type FilterCondition =
  | { kind: 'condition'; field: 'keyword'; operator: 'contains' | 'not-contains'; value: string }
  | { kind: 'condition'; field: 'list'; operator: 'any-of' | 'none-of'; value: ID[] }
  | { kind: 'condition'; field: 'tag'; operator: 'any' | 'all' | 'none'; value: ID[] }
  | { kind: 'condition'; field: 'date'; operator: 'is'; value: FilterRelativeDate }
  | { kind: 'condition'; field: 'priority'; operator: 'any-of' | 'none-of'; value: Priority[] }
  | { kind: 'condition'; field: 'status'; operator: 'is'; value: Exclude<TaskStatus, 'deleted'> | 'all' }

export type FilterExpression = FilterCondition | {
  kind: 'group'
  operator: 'and' | 'or'
  children: Array<FilterCondition | { kind: 'group'; operator: 'and' | 'or'; children: FilterCondition[] }>
}

export interface FilterDTO {
  id: ID
  name: string
  expression: FilterExpression
  position: number
  pinned: boolean
  createdAt: string
  updatedAt: string
}

export interface ViewPreferenceDTO {
  scope: TaskScope
  layout: ListViewType
  timelineScale: TimelineScale
  groupMode: GroupMode
  sortMode: SortMode
  sortDirection: SortDirection
  showCompleted: boolean
  showDetails: boolean
  showCheckItems: boolean
  dateDisplayMode: DateDisplayMode
}

export type ListActivityAction = 'created' | 'completed' | 'deleted' | 'restored' | 'abandoned'

export interface ListActivityDTO {
  id: ID
  listId: ID
  taskId: ID
  taskTitle: string
  taskExists: boolean
  actorName: string
  action: ListActivityAction
  occurredAt: string
}

export interface ListActivityPageDTO {
  items: ListActivityDTO[]
  nextCursor: string | null
}

export interface RelocateTaskInput {
  taskId: ID
  parentTaskId?: ID | null
  listId?: ID
  sectionId?: ID | null
  position?: number
  expectedRevision: number
}

export interface SampleWorkspaceStateDTO {
  available: boolean
  installed: boolean
  promptPending: boolean
}

export interface CalendarItemDTO {
  kind: 'task'
  id: ID
  taskId: ID
  listId: ID
  occurrenceKey: string | null
  title: string
  start: string
  end: string | null
  allDay: boolean
  priority: Priority
  completed: boolean
  listColor: string
  /** Tags are included so calendar source filters can match task tags without an extra query. */
  tagIds?: ID[]
  parentPath: Array<{ id: ID; title: string }>
}

export interface HabitCalendarItemDTO {
  kind: 'habit'
  id: ID
  habitId: ID
  title: string
  start: string
  end: null
  allDay: false
  completed: boolean
  color: string
}

export interface FocusCalendarItemDTO {
  kind: 'focus'
  id: ID
  recordId: ID
  title: string
  start: string
  end: string
  allDay: false
  color: string
}

export type CalendarEntryDTO = CalendarItemDTO | HabitCalendarItemDTO | FocusCalendarItemDTO

export type FocusMode = 'pomodoro' | 'stopwatch'
export type FocusPhase = 'focus' | 'short-break' | 'long-break'
export type FocusLinkKind = 'task' | 'habit'

export interface FocusPresetDTO {
  id: ID
  name: string
  icon: string
  mode: FocusMode
  minutes: number | null
}

export interface FocusSettingsDTO {
  focusMinutes: number
  shortBreakMinutes: number
  longBreakMinutes: number
  longBreakEvery: number
  autoStartBreak: boolean
  autoStartFocus: boolean
  notificationSound: boolean
  whiteNoise: 'none' | 'white' | 'pink' | 'brown' | 'rain' | 'cafe' | 'water'
  whiteNoiseVolume: number
  commonFocusPresets?: FocusPresetDTO[]
}

export interface FocusSessionDTO {
  id: ID
  mode: FocusMode
  phase: FocusPhase
  status: 'running' | 'paused'
  linkedKind: FocusLinkKind | null
  linkedId: ID | null
  linkedTitle: string | null
  startedAt: string
  pausedAt: string | null
  pausedSeconds: number
  targetSeconds: number | null
  note: string
}

export interface FocusRecordDTO {
  id: ID
  mode: FocusMode
  linkedKind: FocusLinkKind | null
  linkedId: ID | null
  linkedTitle: string | null
  startedAt: string
  endedAt: string
  durationSeconds: number
  pomodoroCount: number
  note: string
  createdAt: string
}

export interface FocusStatsDTO {
  totalSeconds: number
  sessionCount: number
  focusedDays: number
  daily: Array<{ date: string; seconds: number; sessions: number }>
  byEntity: Array<{ kind: FocusLinkKind | 'unlinked'; id: ID | null; title: string; seconds: number }>
}

export type HabitCheckInMode = 'auto' | 'manual' | 'complete'
export type HabitFrequencyType = 'daily' | 'weekly' | 'specific-days' | 'interval'

export interface HabitFrequencyDTO {
  type: HabitFrequencyType
  target: number
  daysOfWeek: number[]
  intervalDays?: number
  startDate?: string
  endDate?: string | null
}

export interface HabitDTO {
  id: ID
  name: string
  encouragement: string
  icon: string
  color: string
  section: 'morning' | 'afternoon' | 'evening' | 'other'
  frequency: HabitFrequencyDTO
  checkInMode: HabitCheckInMode
  targetAmount: number
  unit: string
  reminderTimes: string[]
  showInToday: boolean
  showInNext7: boolean
  logsEnabled: boolean
  checkedStyle: 'check' | 'icon'
  position: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface HabitCheckInDTO {
  id: ID
  habitId: ID
  localDate: string
  amount: number
  completed: boolean
  mood: 'great' | 'good' | 'neutral' | 'bad' | null
  note: string
  createdAt: string
  updatedAt: string
}

export interface HabitStatsDTO {
  completedDays: number
  currentStreak: number
  bestStreak: number
  totalAmount: number
  checkIns: HabitCheckInDTO[]
}

export interface AppearanceSettingsDTO {
  interfaceStyle: InterfaceStyle
  themeSource: AppearanceThemeSource
  colorTheme: ColorTheme
  accentColor: string
  customThemeColors?: string[]
  appIcon: AppearanceAppIcon
  backgroundAssetId: ID | null
  backgroundPreset?: AppearanceBackgroundPreset | null
  backgroundBrightness: number
  backgroundBlur: number
  surfaceOpacity: number
  density: InterfaceDensity
  fontFamily: string
  fontAssetId: ID | null
  fontSize: number
  showListColors: boolean
  showSidebarCounts: boolean
  sidebarCountMode?: SidebarCountMode
  completedTaskStyle: CompletedTaskStyle
}

export type ProfileGender = 'unset' | 'male' | 'female' | 'other' | 'prefer-not-to-say'

export interface ProfileSettingsDTO {
  nickname: string
  gender: ProfileGender
  phone: string
  email: string
  signature: string
  avatarAssetId: ID | null
}

export const ACTIVITY_RAIL_ITEMS = ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] as const
export type ActivityRailItem = (typeof ACTIVITY_RAIL_ITEMS)[number]
export const DEFAULT_ACTIVITY_RAIL_ORDER: ActivityRailItem[] = [...ACTIVITY_RAIL_ITEMS]

export function normalizeActivityRailOrder(value: unknown): ActivityRailItem[] {
  const allowed = new Set<string>(ACTIVITY_RAIL_ITEMS)
  const seen = new Set<ActivityRailItem>()
  const normalized: ActivityRailItem[] = []
  if (Array.isArray(value)) {
    for (const item of value) {
      if (typeof item !== 'string' || !allowed.has(item) || seen.has(item as ActivityRailItem)) continue
      seen.add(item as ActivityRailItem)
      normalized.push(item as ActivityRailItem)
    }
  }
  for (const item of ACTIVITY_RAIL_ITEMS) {
    if (!seen.has(item)) normalized.push(item)
  }
  return normalized
}

export interface FeatureSettingsDTO {
  quadrant: boolean
  calendar: boolean
  focus: boolean
  habits: boolean
  search: boolean
  order: ActivityRailItem[]
}

export interface SidebarSectionSettingsDTO {
  tags: boolean
  filters: boolean
}

export type SmartListKey = 'inbox' | 'today' | 'tomorrow' | 'next7' | 'all' | 'completed' | 'abandoned' | 'trash'
export type SmartListVisibility = 'show' | 'hide' | 'nonempty'
export type SmartListSettingsDTO = Record<SmartListKey, SmartListVisibility | boolean>
export type SmartListCountsDTO = Record<SmartListKey, number>
export type SidebarCountMode = 'all' | 'tasks' | 'hidden'
export type TimeFormat = 'system' | '12h' | '24h'
export type CalendarColorMode = 'theme' | 'list' | 'tag' | 'priority'
export type CalendarContentStyle = 'modern' | 'classic'
export type CalendarHabitColorMode = 'theme' | 'fixed' | 'habit'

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
  notificationSoundEnabled?: boolean
  notificationDetails?: 'full' | 'title-only' | 'private'
  persistentReminders?: boolean
  completionSoundEnabled?: boolean
  notificationVolume?: number
  defaultListId: ID
  weekStartsOn: 0 | 1
  timeFormat?: TimeFormat
  taskDetailStyle: TaskDetailStyle
  showLunar?: boolean
  showWeekNumbers?: boolean
  showHolidays?: boolean
  showTimeZone?: boolean
  calendarColorMode?: CalendarColorMode
  calendarContentStyle?: CalendarContentStyle
  calendarHabitColorMode?: CalendarHabitColorMode
  calendarHabitFixedColor?: string
  calendarShowWeekends?: boolean
  calendarShowCompleted?: boolean
  calendarShowRepeating?: boolean
  calendarShowHabits?: boolean
  calendarShowFocusRecords?: boolean
  calendarShowHeatmap?: boolean
  calendarShowTypeIcons?: boolean
  quadrantRules: QuadrantRulesDTO
  features?: FeatureSettingsDTO
  appearance?: AppearanceSettingsDTO
  profile?: ProfileSettingsDTO
  focus?: FocusSettingsDTO
  smartDateParsing?: boolean
  smartDateRemoveText?: boolean
  smartTagParsing?: boolean
  smartTagRemoveText?: boolean
  smartUrlParsing?: boolean
  defaultPriority?: Priority
  defaultDate?: 'none' | 'today' | 'tomorrow'
  defaultReminderMinutes?: number | null
  defaultDurationMinutes?: number | null
  defaultTimedReminderMinutes?: number | null
  defaultAllDayReminderMinutes?: number | null
  defaultTagIds?: ID[]
  defaultTaskPosition?: 'top' | 'bottom'
  smartLists?: SmartListSettingsDTO
  sidebarSections?: SidebarSectionSettingsDTO
}

type NestedSettingsKey = 'features' | 'appearance' | 'profile' | 'focus' | 'smartLists' | 'sidebarSections'

export type SettingsPatchDTO = Omit<Partial<SettingsDTO>, NestedSettingsKey> & {
  features?: Partial<FeatureSettingsDTO>
  appearance?: Partial<AppearanceSettingsDTO>
  profile?: Partial<ProfileSettingsDTO>
  focus?: Partial<FocusSettingsDTO>
  smartLists?: Partial<SmartListSettingsDTO>
  sidebarSections?: Partial<SidebarSectionSettingsDTO>
}

export interface BackupManifest {
  format: 'doit-backup'
  version: 1 | 2
  appVersion: string
  schemaVersion: number
  createdAt: string
  files?: Array<{ path: string; size: number; sha256: string }>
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
  parentTaskId?: ID | null
  sectionId?: ID | null
  description?: RichTextDocument
  descriptionText?: string
  priority?: Priority
  startAt?: string | null
  dueAt?: string | null
  allDay?: boolean
  localDate?: string | null
  timezone?: string
  repeatRule?: RepeatRuleDTO | null
  estimatedFocusMinutes?: number | null
  tags?: ID[]
  checkItems?: Array<Pick<CheckItemDTO, 'title' | 'completed' | 'position'> & Partial<Pick<CheckItemDTO, 'dueAt' | 'reminderAt'>>>
  reminders?: Array<Pick<ReminderDTO, 'offsetMinutes' | 'triggerAt'>>
}

export type TaskPatchInput = Partial<Omit<CreateTaskInput, 'title' | 'listId' | 'parentTaskId' | 'sectionId' | 'checkItems'>> & {
  title?: string
  pinned?: boolean
  position?: number
}

export interface CreateHabitInput {
  name: string
  encouragement?: string
  icon?: string
  color?: string
  section?: HabitDTO['section']
  frequency?: HabitFrequencyDTO
  checkInMode?: HabitCheckInMode
  targetAmount?: number
  unit?: string
  reminderTimes?: string[]
  showInToday?: boolean
  showInNext7?: boolean
  logsEnabled?: boolean
  checkedStyle?: HabitDTO['checkedStyle']
}

export type HabitPatchInput = Partial<Omit<CreateHabitInput, 'name'>> & { name?: string; position?: number }

export interface CreateFocusRecordInput {
  mode: FocusMode
  linkedKind?: FocusLinkKind | null
  linkedId?: ID | null
  linkedTitle?: string | null
  startedAt: string
  endedAt: string
  durationSeconds: number
  pomodoroCount?: number
  note?: string
}

export interface CreateFocusSessionInput {
  mode: FocusMode
  phase?: FocusPhase
  linkKind?: FocusLinkKind
  linkId?: ID
  targetSeconds?: number
  note?: string
}

export interface CalendarEntryOptions {
  tasks?: boolean
  habits?: boolean
  focus?: boolean
}

export interface CreateNoteInput {
  title: string
  listId?: ID
  sectionId?: ID | null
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
  entity: EntityKind | 'list' | 'folder' | 'section' | 'tag' | 'filter' | 'view-preference' | 'sample' | 'settings' | 'backup' | 'template' | 'focus' | 'habit' | 'asset' | 'activity'
  id?: ID
  action?: 'created' | 'updated' | 'deleted' | 'restored'
}

export interface DoitAPI {
  tasks: {
    list(query: TaskQuery): Promise<Result<TaskDTO[]>>
    get(id: ID): Promise<Result<TaskDTO>>
    create(input: CreateTaskInput): Promise<Result<TaskDTO>>
    duplicate(id: ID): Promise<Result<TaskDTO>>
    convertToNote(id: ID, expectedRevision: number): Promise<Result<NoteDTO>>
    update(id: ID, patch: TaskPatchInput, expectedRevision: number): Promise<Result<TaskDTO>>
    relocate(input: RelocateTaskInput): Promise<Result<TaskDTO>>
    complete(id: ID, occurrenceKey?: string | null, includeDescendants?: boolean): Promise<Result<TaskDTO>>
    abandon(id: ID): Promise<Result<TaskDTO>>
    skipOccurrence(id: ID, occurrenceKey: string): Promise<Result<void>>
    remove(id: ID): Promise<Result<void>>
    restore(id: ID): Promise<Result<TaskDTO>>
  }
  activities: {
    list(listId: ID, cursor?: string, limit?: number): Promise<Result<ListActivityPageDTO>>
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
    all(includeArchived?: boolean): Promise<Result<{ folders: FolderDTO[]; lists: ListDTO[]; smartCounts: SmartListCountsDTO }>>
    create(input: CreateListInput): Promise<Result<ListDTO>>
    update(id: ID, patch: UpdateListInput): Promise<Result<ListDTO>>
    pin(id: ID, pinned: boolean): Promise<Result<ListDTO>>
    duplicate(id: ID): Promise<Result<ListDTO>>
    archive(id: ID): Promise<Result<ListDTO>>
    restore(id: ID): Promise<Result<ListDTO>>
    remove(id: ID): Promise<Result<void>>
  }
  folders: {
    create(name: string): Promise<Result<FolderDTO>>
    update(id: ID, patch: Partial<Pick<FolderDTO, 'name' | 'position'>>): Promise<Result<FolderDTO>>
    dissolve(id: ID): Promise<Result<void>>
    reorder(ids: ID[]): Promise<Result<FolderDTO[]>>
  }
  sections: {
    list(listId: ID): Promise<Result<SectionDTO[]>>
    create(listId: ID, name: string): Promise<Result<SectionDTO>>
    update(id: ID, patch: Partial<Pick<SectionDTO, 'name' | 'position'>>): Promise<Result<SectionDTO>>
    move(id: ID, targetListId: ID): Promise<Result<SectionDTO>>
    remove(id: ID): Promise<Result<void>>
    reorder(listId: ID, ids: ID[]): Promise<Result<SectionDTO[]>>
  }
  checkItems: {
    create(taskId: ID, title: string): Promise<Result<CheckItemDTO>>
    update(id: ID, patch: Partial<Pick<CheckItemDTO, 'title' | 'completed' | 'position' | 'dueAt' | 'reminderAt'>>): Promise<Result<CheckItemDTO>>
    remove(id: ID): Promise<Result<void>>
    reorder(taskId: ID, ids: ID[]): Promise<Result<CheckItemDTO[]>>
  }
  templates: {
    list(): Promise<Result<TaskTemplateDTO[]>>
    create(name: string, taskId: ID): Promise<Result<TaskTemplateDTO>>
    createTask(templateId: ID, overrides?: Partial<CreateTaskInput>): Promise<Result<TaskDTO>>
    remove(id: ID): Promise<Result<void>>
  }
  tags: {
    all(): Promise<Result<TagDTO[]>>
    create(name: string, color?: string, parentTagId?: ID | null, icon?: string | null): Promise<Result<TagDTO>>
    update(id: ID, patch: Partial<Pick<TagDTO, 'name' | 'color' | 'icon' | 'parentTagId' | 'position' | 'pinned'>>): Promise<Result<TagDTO>>
    merge(sourceId: ID, targetId: ID): Promise<Result<TagDTO>>
    remove(id: ID): Promise<Result<void>>
    reorder(parentTagId: ID | null, ids: ID[]): Promise<Result<TagDTO[]>>
  }
  filters: {
    list(): Promise<Result<FilterDTO[]>>
    create(name: string, expression: FilterExpression): Promise<Result<FilterDTO>>
    duplicate(id: ID): Promise<Result<FilterDTO>>
    update(id: ID, patch: Partial<Pick<FilterDTO, 'name' | 'expression' | 'position' | 'pinned'>>): Promise<Result<FilterDTO>>
    remove(id: ID): Promise<Result<void>>
    preview(expression: FilterExpression, limit?: number): Promise<Result<TaskDTO[]>>
  }
  viewPreferences: {
    get(scope: TaskScope): Promise<Result<ViewPreferenceDTO>>
    update(scope: TaskScope, patch: Partial<Omit<ViewPreferenceDTO, 'scope'>>): Promise<Result<ViewPreferenceDTO>>
  }
  samples: {
    status(): Promise<Result<SampleWorkspaceStateDTO>>
    addWorkspace(): Promise<Result<void>>
    removeWorkspace(): Promise<Result<void>>
    dismissPrompt(): Promise<Result<void>>
  }
  calendar: {
    range(start: string, end: string): Promise<Result<CalendarItemDTO[]>>
    entries(start: string, end: string, options?: CalendarEntryOptions): Promise<Result<CalendarEntryDTO[]>>
    updateOccurrence(input: UpdateTaskOccurrenceInput): Promise<Result<void>>
  }
  focus: {
    current(): Promise<Result<FocusSessionDTO | null>>
    start(input: CreateFocusSessionInput): Promise<Result<FocusSessionDTO>>
    pause(): Promise<Result<FocusSessionDTO>>
    resume(): Promise<Result<FocusSessionDTO>>
    finish(note?: string): Promise<Result<FocusRecordDTO | null>>
    cancel(): Promise<Result<void>>
    records(start?: string, end?: string): Promise<Result<FocusRecordDTO[]>>
    addRecord(input: CreateFocusRecordInput): Promise<Result<FocusRecordDTO>>
    updateRecord(id: ID, patch: Partial<CreateFocusRecordInput>): Promise<Result<FocusRecordDTO>>
    removeRecord(id: ID): Promise<Result<void>>
    stats(start: string, end: string): Promise<Result<FocusStatsDTO>>
  }
  habits: {
    list(includeArchived?: boolean): Promise<Result<HabitDTO[]>>
    create(input: CreateHabitInput): Promise<Result<HabitDTO>>
    update(id: ID, patch: HabitPatchInput): Promise<Result<HabitDTO>>
    archive(id: ID): Promise<Result<HabitDTO>>
    restore(id: ID): Promise<Result<HabitDTO>>
    remove(id: ID): Promise<Result<void>>
    stats(id: ID, start?: string, end?: string): Promise<Result<HabitStatsDTO>>
  }
  habitCheckIns: {
    list(habitId: ID, start?: string, end?: string): Promise<Result<HabitCheckInDTO[]>>
    set(habitId: ID, localDate: string, amount: number, note?: string, mood?: HabitCheckInDTO['mood']): Promise<Result<HabitCheckInDTO>>
    remove(habitId: ID, localDate: string): Promise<Result<void>>
  }
  assets: {
    taskAttachments(taskId: ID): Promise<Result<AttachmentDTO[]>>
    importTaskAttachment(taskId: ID): Promise<Result<AttachmentDTO | null>>
    importBackground(): Promise<Result<AssetDTO | null>>
    importAvatar(): Promise<Result<AssetDTO | null>>
    open(id: ID): Promise<Result<void>>
    removeTaskAttachment(id: ID): Promise<Result<void>>
    remove(id: ID): Promise<Result<void>>
  }
  fonts: {
    system(): Promise<Result<string[]>>
    imported(): Promise<Result<FontAssetDTO[]>>
    import(): Promise<Result<FontAssetDTO | null>>
    remove(id: ID): Promise<Result<void>>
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
    update(patch: SettingsPatchDTO): Promise<Result<SettingsDTO>>
  }
  app: {
    version(): Promise<Result<string>>
  }
  window: {
    minimize(): void
    maximize(): void
    close(): void
    show(): void
    openStickyTask(id: ID): Promise<Result<void>>
    openScope(kind: 'list' | 'tag' | 'filter', id: ID): Promise<Result<void>>
    scopeContext(): Promise<Result<{ kind: 'list' | 'tag' | 'filter'; id: ID } | null>>
  }
  events: {
    rendererReady(): void
    onEntityChanged(callback: (event: EntityChangedEvent) => void): () => void
    onQuickAdd(callback: () => void): () => void
    onOpenSettings(callback: () => void): () => void
    onOpenTask(callback: (taskId: ID) => void): () => void
  }
}

export const EMPTY_DOCUMENT: RichTextDocument = { type: 'doc', content: [{ type: 'paragraph' }] }
