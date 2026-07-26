import { app, BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import rrule from 'rrule'
import { z } from 'zod'
import type { AppError, EntityChangedEvent, FilterExpression, Result, SettingsDTO, SettingsPatchDTO } from '../src/shared/types'
import { ACTIVITY_RAIL_ITEMS } from '../src/shared/types'
import { AppException } from './errors'
import { BackupManager } from './backup'
import { AssetManager } from './assets'
import { DoitDatabase } from './database'
import { log } from './logger'
import { parseSearchQuery } from './search-schema'
import { createListSchema, updateListSchema } from './listSchemas'
import { resolveWebPageTitle } from './webPageTitle'

export const idSchema = z.string().min(1).max(128)
const titleSchema = z.string().trim().min(1, '标题不能为空').max(500)
const { rrulestr } = rrule
const localDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealLocalDate, { message: '日期无效' })
const timezoneSchema = z.string().min(1).max(200).refine((value) => {
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }).format(); return true }
  catch { return false }
}, { message: '时区无效' })
const scopeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('smart'), view: z.enum(['inbox', 'today', 'tomorrow', 'next7', 'all', 'completed', 'abandoned', 'trash', 'quadrant', 'calendar']) }),
  z.object({ kind: z.literal('list'), listId: idSchema }),
  z.object({ kind: z.literal('folder'), folderId: idSchema }),
  z.object({ kind: z.literal('tag'), tagId: idSchema }),
  z.object({ kind: z.literal('filter'), filterId: idSchema })
])
const taskQuerySchema = z.object({
  scope: scopeSchema.optional(), search: z.string().max(500).optional(),
  includeCompleted: z.boolean().optional(),
  sort: z.enum(['manual', 'due', 'priority', 'title', 'created', 'updated', 'tag']).optional(), direction: z.enum(['asc', 'desc']).optional(),
  limit: z.number().int().positive().max(10000).optional(), offset: z.number().int().nonnegative().optional()
})
export const orderedIdsSchema = z.array(idSchema).max(10_000).refine((ids) => new Set(ids).size === ids.length, { message: '排序内容不能重复' })
export const occurrenceKeySchema = z.iso.datetime().nullable().optional()
export const calendarRangeInputSchema = z.object({ start: z.iso.datetime(), end: z.iso.datetime() })
  .refine(({ start, end }) => Date.parse(end) > Date.parse(start), { message: '日历结束时间必须晚于开始时间' })
  .refine(({ start, end }) => Date.parse(end) - Date.parse(start) <= 400 * 86_400_000, { message: '单次日历范围不能超过 400 天' })
export const habitStatsRangeInputSchema = z.object({ start: localDateSchema, end: localDateSchema })
  .refine(({ start, end }) => end > start, { message: '习惯统计结束日期必须晚于开始日期' })
  .refine(({ start, end }) => Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`) <= 370 * 86_400_000, { message: '单次习惯统计范围不能超过 370 天' })
export const focusStatsRangeInputSchema = z.object({ start: z.iso.datetime(), end: z.iso.datetime() })
  .refine(({ start, end }) => Date.parse(end) > Date.parse(start), { message: '专注统计结束时间必须晚于开始时间' })
const richTextSchema = z.object({ type: z.literal('doc') }).passthrough().refine((value) => {
  try { return JSON.stringify(value).length <= 1_000_000 }
  catch { return false }
}, { message: '富文本内容过大或无效' })
const repeatRuleSchema = z.object({
  rrule: z.string().min(1).max(2000).refine((value) => {
    if (/[\x00-\x1f\x7f]/.test(value)) return false
    try { rrulestr(value); return true }
    catch { return false }
  }, { message: '重复规则无效' }),
  mode: z.enum(['scheduled', 'completion'])
})
const reminderInputSchema = z.object({
  offsetMinutes: z.number().int().min(-525600).max(525600).nullable(),
  triggerAt: z.iso.datetime().nullable()
}).refine((value) => (value.offsetMinutes === null) !== (value.triggerAt === null), {
  message: '提醒必须且只能设置相对时间或指定时间'
})
export const taskInputSchema = z.object({
  title: titleSchema, listId: idSchema.optional(), parentTaskId: idSchema.nullable().optional(), sectionId: idSchema.nullable().optional(),
  description: richTextSchema.optional(), descriptionText: z.string().max(1_000_000).optional(), priority: z.enum(['none', 'low', 'medium', 'high']).optional(),
  startAt: z.iso.datetime().nullable().optional(), dueAt: z.iso.datetime().nullable().optional(), allDay: z.boolean().optional(), localDate: localDateSchema.nullable().optional(),
  timezone: timezoneSchema.optional(), repeatRule: repeatRuleSchema.nullable().optional(), estimatedFocusMinutes: z.number().int().nonnegative().max(525600).nullable().optional(),
  tags: z.array(idSchema).max(1000).optional(),
  checkItems: z.array(z.object({ title: titleSchema, completed: z.boolean(), position: z.number().finite(), dueAt: z.iso.datetime().nullable().optional(), reminderAt: z.iso.datetime().nullable().optional() })).max(1000).optional(),
  reminders: z.array(reminderInputSchema).max(20).optional()
}).strict()
const taskPatchSchema = taskInputSchema.omit({ listId: true, parentTaskId: true, sectionId: true, checkItems: true }).partial().extend({ pinned: z.boolean().optional(), position: z.number().finite().optional() })
const noteInputSchema = z.object({ title: titleSchema, listId: idSchema.optional(), sectionId: idSchema.nullable().optional(), content: richTextSchema.optional(), contentText: z.string().max(1_000_000).optional(), tags: z.array(idSchema).max(1000).optional() }).strict()
const notePatchSchema = noteInputSchema.partial().extend({ pinned: z.boolean().optional(), position: z.number().finite().optional() })
export const occurrenceSchema = z.object({ taskId: idSchema, occurrenceKey: z.iso.datetime().nullable(), startAt: z.iso.datetime(), dueAt: z.iso.datetime().nullable(), allDay: z.boolean(), localDate: localDateSchema.nullable(), scope: z.enum(['occurrence', 'series']) })
  .refine((value) => value.scope === 'series' || Boolean(value.occurrenceKey), { message: '单次编辑需要 occurrenceKey' })
  .refine((value) => value.allDay === Boolean(value.localDate), { message: '全天事件需要有效的本地日期' })
  .refine((value) => !value.dueAt || Date.parse(value.dueAt) >= Date.parse(value.startAt), { message: '结束时间不能早于开始时间' })
const colorSchema = z.string().regex(/^#[0-9A-Fa-f]{6}$/)
const positionSchema = z.number().finite()
const namedPositionPatchSchema = z.object({ name: titleSchema.optional(), position: positionSchema.optional() })
const checkItemPatchSchema = z.object({ title: titleSchema.optional(), completed: z.boolean().optional(), position: positionSchema.optional(), dueAt: z.iso.datetime().nullable().optional(), reminderAt: z.iso.datetime().nullable().optional() })
const tagPatchSchema = z.object({ name: titleSchema.optional(), color: colorSchema.optional(), icon: z.string().min(1).max(100).nullable().optional(), parentTagId: idSchema.nullable().optional(), position: positionSchema.optional(), pinned: z.boolean().optional() })
export const conditionSchema = z.discriminatedUnion('field', [
  z.object({ kind: z.literal('condition'), field: z.literal('keyword'), operator: z.enum(['contains', 'not-contains']), value: z.string().max(500) }),
  z.object({ kind: z.literal('condition'), field: z.literal('list'), operator: z.enum(['any-of', 'none-of']), value: z.array(idSchema).max(100) }),
  z.object({ kind: z.literal('condition'), field: z.literal('tag'), operator: z.enum(['any', 'all', 'none']), value: z.array(idSchema).max(100) }),
  z.object({ kind: z.literal('condition'), field: z.literal('date'), operator: z.literal('is'), value: z.enum(['overdue', 'today', 'tomorrow', 'next7', 'this-week', 'next-week', 'this-month', 'future', 'no-date']) }),
  z.object({ kind: z.literal('condition'), field: z.literal('priority'), operator: z.enum(['any-of', 'none-of']), value: z.array(z.enum(['none', 'low', 'medium', 'high'])).max(100) }),
  z.object({ kind: z.literal('condition'), field: z.literal('status'), operator: z.literal('is'), value: z.enum(['active', 'completed', 'abandoned', 'all']) })
])
const nestedFilterGroupSchema = z.object({ kind: z.literal('group'), operator: z.enum(['and', 'or']), children: z.array(conditionSchema).min(1).max(30) })
const filterExpressionSchema = z.union([conditionSchema, z.object({ kind: z.literal('group'), operator: z.enum(['and', 'or']), children: z.array(z.union([conditionSchema, nestedFilterGroupSchema])).min(1).max(30) })])
export const filterPatchSchema = z.object({ name: titleSchema.optional(), expression: filterExpressionSchema.optional(), position: positionSchema.optional(), pinned: z.boolean().optional() })
export const viewPreferencePatchSchema = z.object({ layout: z.enum(['list', 'board', 'timeline']).optional(), timelineScale: z.enum(['day', 'week']).optional(), groupMode: z.enum(['none', 'custom', 'list', 'time', 'created', 'priority', 'tag']).optional(), sortMode: z.enum(['manual', 'due', 'priority', 'title', 'created', 'updated', 'tag']).optional(), sortDirection: z.enum(['asc', 'desc']).optional(), showCompleted: z.boolean().optional(), showDetails: z.boolean().optional(), showCheckItems: z.boolean().optional(), dateDisplayMode: z.enum(['task-time', 'countdown']).optional() })
export const activityListInputSchema = z.object({ listId: idSchema, cursor: z.string().min(1).max(256).optional(), limit: z.number().int().min(1).max(100).optional() })
const quadrantRuleSchema = z.object({
  operator: z.enum(['and', 'or']),
  listIds: z.array(idSchema).max(200),
  tagIds: z.array(idSchema).max(200),
  priorities: z.array(z.enum(['none', 'low', 'medium', 'high'])).max(4),
  date: z.enum(['any', 'urgent', 'not-urgent', 'overdue', 'today', 'tomorrow', 'future', 'no-date']),
  taskIds: z.array(idSchema).max(1000)
})
const quadrantRulesSchema = z.object({
  enabled: z.boolean(),
  order: z.array(z.enum(['important-urgent', 'important-not-urgent', 'not-important-urgent', 'not-important-not-urgent'])).length(4).refine((value) => new Set(value).size === 4, '四象限顺序不能重复').optional(),
  names: z.object({
    'important-urgent': z.string().trim().min(1).max(24),
    'important-not-urgent': z.string().trim().min(1).max(24),
    'not-important-urgent': z.string().trim().min(1).max(24),
    'not-important-not-urgent': z.string().trim().min(1).max(24)
  }).partial().optional(),
  quadrants: z.object({
    'important-urgent': quadrantRuleSchema,
    'important-not-urgent': quadrantRuleSchema,
    'not-important-urgent': quadrantRuleSchema,
    'not-important-not-urgent': quadrantRuleSchema
  })
})
const smartListVisibilitySchema = z.union([z.boolean(), z.enum(['show', 'hide', 'nonempty'])])
const profileNicknameSchema = z.string().transform((value) => value.trim()).pipe(z.string().max(50).regex(/^[^\x00-\x1f\x7f]*$/, '昵称包含无效字符'))
const profilePhoneSchema = z.string().transform((value) => value.trim()).pipe(z.string().max(32).refine((value) => {
  if (!value) return true
  const digitCount = value.match(/\d/g)?.length ?? 0
  return /^\+?[\d()\s-]+$/.test(value) && digitCount >= 7 && digitCount <= 20
}, '手机号格式无效'))
const profileEmailSchema = z.string().transform((value) => value.trim()).pipe(z.string().max(254).refine((value) => !value || z.email().safeParse(value).success, '邮箱格式无效'))
const profileSignatureSchema = z.string().transform((value) => value.replace(/\r\n?/g, '\n').trim()).pipe(z.string().max(200).regex(/^[^\x00-\x09\x0b-\x1f\x7f]*$/, '个性签名包含无效字符'))
const activityRailOrderSchema = z.array(z.enum(ACTIVITY_RAIL_ITEMS)).length(ACTIVITY_RAIL_ITEMS.length)
  .refine((value) => new Set(value).size === ACTIVITY_RAIL_ITEMS.length, '功能导航排序不能重复')
export const settingsPatchSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).optional(),
  globalShortcut: z.string().min(1).max(128).optional(),
  launchAtLogin: z.boolean().optional(),
  notificationsEnabled: z.boolean().optional(),
  notificationSoundEnabled: z.boolean().optional(),
  notificationDetails: z.enum(['full', 'title-only', 'private']).optional(),
  persistentReminders: z.boolean().optional(),
  completionSoundEnabled: z.boolean().optional(),
  notificationVolume: z.number().int().min(0).max(100).optional(),
  defaultListId: idSchema.optional(),
  weekStartsOn: z.union([z.literal(0), z.literal(1)]).optional(),
  timeFormat: z.enum(['system', '12h', '24h']).optional(),
  taskDetailStyle: z.enum(['sidebar', 'modal']).optional(),
  showLunar: z.boolean().optional(),
  showWeekNumbers: z.boolean().optional(),
  showHolidays: z.boolean().optional(),
  showTimeZone: z.boolean().optional(),
    calendarColorMode: z.enum(['theme', 'list', 'tag', 'priority']).optional(),
    calendarContentStyle: z.enum(['modern', 'classic']).optional(),
    calendarHabitColorMode: z.enum(['theme', 'fixed', 'habit']).optional(),
    calendarHabitFixedColor: colorSchema.optional(),
    calendarShowWeekends: z.boolean().optional(),
  calendarShowCompleted: z.boolean().optional(),
  calendarShowRepeating: z.boolean().optional(),
  calendarShowHabits: z.boolean().optional(),
  calendarShowFocusRecords: z.boolean().optional(),
  calendarShowHeatmap: z.boolean().optional(),
  calendarShowTypeIcons: z.boolean().optional(),
  quadrantRules: quadrantRulesSchema.optional(),
  features: z.object({ quadrant: z.boolean(), calendar: z.boolean(), focus: z.boolean(), habits: z.boolean(), search: z.boolean(), order: activityRailOrderSchema }).partial().optional(),
  appearance: z.object({
    interfaceStyle: z.enum(['classic', 'card']), themeSource: z.enum(['color', 'image']), colorTheme: z.enum(['blue', 'sky', 'mint', 'teal', 'reed', 'amber', 'rose', 'purple', 'brown', 'navy', 'gray', 'custom']), accentColor: colorSchema,
    customThemeColors: z.array(colorSchema).max(8), appIcon: z.enum(['default', 'rose', 'sky', 'mint', 'amber', 'purple', 'navy', 'night']),
    backgroundPreset: z.enum(['spring-lantern', 'spring-garden', 'spring-fireworks', 'city-tokyo', 'city-newyork', 'city-guangzhou', 'city-shenzhen', 'photo-tower', 'photo-tide', 'photo-dune', 'photo-leaves', 'photo-birds', 'photo-night', 'photo-bloom', 'photo-snow', 'photo-meadow', 'photo-ridge']).nullable(),
    backgroundAssetId: idSchema.nullable(), backgroundBrightness: z.number().min(0).max(100), backgroundBlur: z.number().min(0).max(40), surfaceOpacity: z.number().min(20).max(100),
    density: z.enum(['compact', 'comfortable', 'spacious']), fontFamily: z.string().min(1).max(300).regex(/^[^\x00-\x1f;{}<>]+$/, '字体名称无效'), fontAssetId: idSchema.nullable(), fontSize: z.number().int().min(11).max(20), showListColors: z.boolean(),
    showSidebarCounts: z.boolean(), sidebarCountMode: z.enum(['all', 'tasks', 'hidden']), completedTaskStyle: z.enum(['line-through', 'fade', 'plain'])
  }).partial().optional(),
  profile: z.object({
    nickname: profileNicknameSchema,
    gender: z.enum(['unset', 'male', 'female', 'other', 'prefer-not-to-say']),
    phone: profilePhoneSchema,
    email: profileEmailSchema,
    signature: profileSignatureSchema,
    avatarAssetId: idSchema.nullable()
  }).partial().optional(),
  focus: z.object({
    focusMinutes: z.number().int().min(1).max(180), shortBreakMinutes: z.number().int().min(1).max(60), longBreakMinutes: z.number().int().min(1).max(120), longBreakEvery: z.number().int().min(1).max(12),
    autoStartBreak: z.boolean(), autoStartFocus: z.boolean(), notificationSound: z.boolean(), whiteNoise: z.enum(['none', 'white', 'pink', 'brown', 'rain', 'cafe', 'water']), whiteNoiseVolume: z.number().int().min(0).max(100),
    commonFocusPresets: z.array(z.object({ id: idSchema, name: z.string().trim().min(1).max(120), icon: z.string().trim().min(1).max(32), mode: z.enum(['pomodoro', 'stopwatch']), minutes: z.number().int().min(5).max(180).nullable() }).refine((value) => value.mode === 'stopwatch' ? value.minutes === null : value.minutes !== null, { message: '常用专注时长无效' })).max(30)
  }).partial().optional(),
  smartDateParsing: z.boolean().optional(),
  smartDateRemoveText: z.boolean().optional(),
  smartTagParsing: z.boolean().optional(),
  smartTagRemoveText: z.boolean().optional(),
  smartUrlParsing: z.boolean().optional(),
  defaultPriority: z.enum(['none', 'low', 'medium', 'high']).optional(),
  defaultDate: z.enum(['none', 'today', 'tomorrow']).optional(),
  defaultReminderMinutes: z.number().int().min(-525600).max(525600).nullable().optional(),
  defaultDurationMinutes: z.number().int().min(1).max(10080).nullable().optional(),
  defaultTimedReminderMinutes: z.number().int().min(-525600).max(525600).nullable().optional(),
  defaultAllDayReminderMinutes: z.number().int().min(-525600).max(525600).nullable().optional(),
  defaultTagIds: z.array(idSchema).max(100).optional(),
  defaultTaskPosition: z.enum(['top', 'bottom']).optional(),
  smartLists: z.object({ inbox: smartListVisibilitySchema, today: smartListVisibilitySchema, tomorrow: smartListVisibilitySchema, next7: smartListVisibilitySchema, all: smartListVisibilitySchema, completed: smartListVisibilitySchema, abandoned: smartListVisibilitySchema, trash: smartListVisibilitySchema }).partial().optional(),
  sidebarSections: z.object({ tags: z.boolean(), filters: z.boolean() }).partial().optional()
})

export const focusSessionSchema = z.object({
  mode: z.enum(['pomodoro', 'stopwatch']), phase: z.enum(['focus', 'short-break', 'long-break']).optional(),
  linkKind: z.enum(['task', 'habit']).optional(), linkId: idSchema.optional(), targetSeconds: z.number().int().positive().max(86400).optional(), note: z.string().max(5000).optional()
}).refine((value) => Boolean(value.linkKind) === Boolean(value.linkId), { message: '专注关联类型与对象必须同时提供' })
const focusRecordFields = z.object({
  mode: z.enum(['pomodoro', 'stopwatch']), linkedKind: z.enum(['task', 'habit']).nullable().optional(), linkedId: idSchema.nullable().optional(), linkedTitle: z.string().max(500).nullable().optional(),
  startedAt: z.iso.datetime(), endedAt: z.iso.datetime(), durationSeconds: z.number().int().positive().max(604800), pomodoroCount: z.number().int().min(0).max(10000).optional(), note: z.string().max(5000).optional()
})
export const focusRecordSchema = focusRecordFields.refine((value) => Date.parse(value.endedAt) > Date.parse(value.startedAt), { message: '专注结束时间必须晚于开始时间' })
  .refine((value) => Boolean(value.linkedKind) === Boolean(value.linkedId), { message: '专注关联类型与对象必须同时提供' })
  .refine((value) => value.mode !== 'stopwatch' || (value.pomodoroCount ?? 0) === 0, { message: '正计时记录不能包含番茄个数' })
const focusRecordPatchSchema = focusRecordFields.partial()
  .refine((value) => !value.startedAt || !value.endedAt || Date.parse(value.endedAt) > Date.parse(value.startedAt), { message: '专注结束时间必须晚于开始时间' })
  .refine((value) => {
    const kindProvided = Object.prototype.hasOwnProperty.call(value, 'linkedKind')
    const idProvided = Object.prototype.hasOwnProperty.call(value, 'linkedId')
    return !kindProvided && !idProvided || kindProvided && idProvided && Boolean(value.linkedKind) === Boolean(value.linkedId)
  }, { message: '修改专注关联时，类型与对象必须同时提供' })
  .refine((value) => value.mode !== 'stopwatch' || (value.pomodoroCount ?? 0) === 0, { message: '正计时记录不能包含番茄个数' })
export const habitFrequencySchema = z.object({
  type: z.enum(['daily', 'weekly', 'specific-days', 'interval']), target: z.number().int().min(1).max(7), daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7), intervalDays: z.number().int().min(1).max(3650).optional(),
  startDate: localDateSchema.optional(), endDate: localDateSchema.nullable().optional()
}).refine((value) => !value.startDate || !value.endDate || value.endDate >= value.startDate, { message: '结束日期不能早于开始日期' })
  .refine((value) => value.type !== 'specific-days' || value.daysOfWeek.length > 0, { message: '指定星期至少选择一天' })
  .refine((value) => value.type !== 'interval' || Boolean(value.startDate && value.intervalDays), { message: '按时间间隔需要开始日期和间隔天数' })
const habitInputSchema = z.object({
  name: titleSchema, encouragement: z.string().max(500).optional(), icon: z.string().min(1).max(64).optional(), color: colorSchema.optional(), section: z.enum(['morning', 'afternoon', 'evening', 'other']).optional(),
  frequency: habitFrequencySchema.optional(), checkInMode: z.enum(['auto', 'manual', 'complete']).optional(), targetAmount: z.number().positive().max(1000000).optional(), unit: z.string().min(1).max(30).optional(),
  reminderTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(20).optional(), showInToday: z.boolean().optional(), showInNext7: z.boolean().optional(), logsEnabled: z.boolean().optional(), checkedStyle: z.enum(['check', 'icon']).optional()
})
const habitPatchSchema = habitInputSchema.partial().extend({ position: positionSchema.optional() })
const calendarEntryOptionsSchema = z.object({ tasks: z.boolean().optional(), habits: z.boolean().optional(), focus: z.boolean().optional() }).optional()

function isRealLocalDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1900 || year > 9999 || month < 1 || month > 12 || day < 1) return false
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate()
}

interface IpcOptions {
  database: DoitDatabase
  backups: BackupManager
  assets: AssetManager
  getWindow: () => BrowserWindow | null
  openStickyTask: (taskId: string) => void
  openScopeWindow: (kind: 'list' | 'tag' | 'filter', id: string) => void
  consumePendingTaskLink: () => string | null
  onDataChanged: (event: EntityChangedEvent) => void
  onSettingsChanged: (settings: SettingsDTO, patch: SettingsPatchDTO) => void
  isTrustedRenderer: (url: string) => boolean
}

export function registerIpc(options: IpcOptions): void {
  const { database, backups, assets, getWindow, openStickyTask, openScopeWindow, consumePendingTaskLink, onDataChanged, onSettingsChanged, isTrustedRenderer } = options
  const recoveryChannels = new Set([
    'doit:backup:health',
    'doit:backup:list',
    'doit:backup:export',
    'doit:backup:import',
    'doit:backup:restore'
  ])
  const handle = <TArgs extends unknown[], TResult>(channel: string, callback: (...args: TArgs) => TResult | Promise<TResult>) => {
    ipcMain.handle(channel, async (event, ...args: TArgs): Promise<Result<TResult>> => {
      try {
        if (!isTrustedIpcEvent(event, isTrustedRenderer)) throw new AppException('PERMISSION_ERROR', '拒绝非 Doit 页面调用')
        if (database.requiresRecovery() && !recoveryChannels.has(channel)) {
          throw new AppException('DATABASE_ERROR', '数据库处于安全恢复模式，只能执行备份与恢复操作')
        }
        return { ok: true, data: toIpcData(await callback(...args)) }
      }
      catch (error) { return { ok: false, error: toIpcData(normalizeError(error)) } }
    })
  }

  handle('doit:tasks:list', (query) => database.listTasks(taskQuerySchema.parse(query)))
  handle('doit:tasks:get', (id) => database.getTask(idSchema.parse(id)))
  handle('doit:tasks:create', (input) => {
    const parsedInput = taskInputSchema.parse(input)
    const task = database.createTask(parsedInput)
    onDataChanged({ entity: 'task', id: task.id })
    onDataChanged({ entity: 'activity', id: task.listId, action: 'created' })
    if (database.getSettings().smartUrlParsing !== false) {
      const originalUrl = task.title
      void resolveWebPageTitle(originalUrl).then((pageTitle) => {
        if (!pageTitle || pageTitle === originalUrl) return
        const current = database.getTask(task.id)
        if (current.title !== originalUrl) return
        database.updateTask(task.id, { title: pageTitle, descriptionText: current.descriptionText || originalUrl }, current.revision)
        onDataChanged({ entity: 'task', id: task.id })
      }).catch(() => undefined)
    }
    return task
  })
  handle('doit:tasks:duplicate', (id) => {
    const task = database.duplicateTask(idSchema.parse(id))
    onDataChanged({ entity: 'task', id: task.id, action: 'created' })
    onDataChanged({ entity: 'activity', id: task.listId, action: 'created' })
    return task
  })
  handle('doit:tasks:convert-to-note', (id, revision) => {
    const parsedId = idSchema.parse(id)
    const note = database.convertTaskToNote(parsedId, z.number().int().positive().parse(revision))
    onDataChanged({ entity: 'task', id: parsedId, action: 'deleted' })
    onDataChanged({ entity: 'note', id: note.id, action: 'created' })
    onDataChanged({ entity: 'activity', id: note.listId, action: 'created' })
    return note
  })
  handle('doit:tasks:update', (id, patch, revision) => {
    const task = database.updateTask(idSchema.parse(id), taskPatchSchema.parse(patch), z.number().int().positive().parse(revision))
    onDataChanged({ entity: 'task', id: task.id })
    return task
  })
  handle('doit:tasks:relocate', (input) => {
    const parsed = z.object({
      taskId: idSchema, parentTaskId: idSchema.nullable().optional(), listId: idSchema.optional(), sectionId: idSchema.nullable().optional(),
      position: z.number().finite().optional(), expectedRevision: z.number().int().positive()
    }).parse(input)
    const task = database.relocateTask(parsed)
    onDataChanged({ entity: 'task', id: task.id })
    return task
  })
  handle('doit:tasks:complete', (id, occurrenceKey, includeDescendants) => {
    const task = database.completeTask(idSchema.parse(id), occurrenceKeySchema.parse(occurrenceKey), z.boolean().optional().parse(includeDescendants))
    onDataChanged({ entity: 'task', id: task.id })
    onDataChanged({ entity: 'activity', id: task.listId, action: 'created' })
    return task
  })
  handle('doit:tasks:abandon', (id) => {
    const task = database.abandonTask(idSchema.parse(id))
    onDataChanged({ entity: 'task', id: task.id, action: 'updated' })
    onDataChanged({ entity: 'activity', id: task.listId, action: 'created' })
    return task
  })
  handle('doit:tasks:skip-occurrence', (id, occurrenceKey) => {
    const parsedId = idSchema.parse(id)
    database.skipTaskOccurrence(parsedId, z.iso.datetime().parse(occurrenceKey))
    onDataChanged({ entity: 'task', id: parsedId, action: 'updated' })
  })
  handle('doit:tasks:remove', (id) => { const parsedId = idSchema.parse(id); const task = database.getTask(parsedId); database.removeTask(parsedId); onDataChanged({ entity: 'task', id: parsedId }); onDataChanged({ entity: 'activity', id: task.listId, action: 'created' }); })
  handle('doit:tasks:restore', (id) => { const task = database.restoreTask(idSchema.parse(id)); onDataChanged({ entity: 'task', id: task.id }); onDataChanged({ entity: 'activity', id: task.listId, action: 'created' }); return task })

  handle('doit:activities:list', (listId, cursor, limit) => {
    const parsed = activityListInputSchema.parse({ listId, cursor, limit })
    return database.listActivities(parsed.listId, parsed.cursor, parsed.limit)
  })

  handle('doit:notes:list', (listId, status) => database.listNotes(idSchema.optional().parse(listId), z.enum(['active', 'deleted']).optional().parse(status)))
  handle('doit:notes:get', (id) => database.getNote(idSchema.parse(id)))
  handle('doit:notes:create', (input) => { const note = database.createNote(noteInputSchema.parse(input)); onDataChanged({ entity: 'note', id: note.id }); return note })
  handle('doit:notes:update', (id, patch, revision) => {
    const note = database.updateNote(idSchema.parse(id), notePatchSchema.parse(patch), z.number().int().positive().parse(revision))
    onDataChanged({ entity: 'note', id: note.id })
    return note
  })
  handle('doit:notes:remove', (id) => { const parsedId = idSchema.parse(id); database.removeNote(parsedId); onDataChanged({ entity: 'note', id: parsedId }); })
  handle('doit:notes:restore', (id) => { const note = database.restoreNote(idSchema.parse(id)); onDataChanged({ entity: 'note', id: note.id }); return note })

  handle('doit:lists:all', (includeArchived) => database.getLists(z.boolean().optional().parse(includeArchived)))
  handle('doit:lists:create', (input) => { const list = database.createList(createListSchema.parse(input)); onDataChanged({ entity: 'list', id: list.id }); return list })
  handle('doit:lists:update', (id, patch) => { const list = database.updateList(idSchema.parse(id), updateListSchema.parse(patch)); onDataChanged({ entity: 'list', id: list.id }); return list })
  handle('doit:lists:pin', (id, pinned) => { const list = database.pinList(idSchema.parse(id), z.boolean().parse(pinned)); onDataChanged({ entity: 'list', id: list.id }); return list })
  handle('doit:lists:duplicate', (id) => { const list = database.duplicateList(idSchema.parse(id)); onDataChanged({ entity: 'list', id: list.id, action: 'created' }); return list })
  handle('doit:lists:archive', (id) => { const list = database.archiveList(idSchema.parse(id)); onDataChanged({ entity: 'list', id: list.id, action: 'updated' }); return list })
  handle('doit:lists:restore', (id) => { const list = database.restoreList(idSchema.parse(id)); onDataChanged({ entity: 'list', id: list.id, action: 'updated' }); return list })
  handle('doit:lists:remove', (id) => { const parsedId = idSchema.parse(id); database.removeList(parsedId); onDataChanged({ entity: 'list', id: parsedId }); })

  handle('doit:folders:create', (name) => { const folder = database.createFolder(titleSchema.parse(name)); onDataChanged({ entity: 'folder', id: folder.id }); return folder })
  handle('doit:folders:update', (id, patch) => { const folder = database.updateFolder(idSchema.parse(id), namedPositionPatchSchema.parse(patch)); onDataChanged({ entity: 'folder', id: folder.id }); return folder })
  handle('doit:folders:dissolve', (id) => { const parsedId = idSchema.parse(id); database.dissolveFolder(parsedId); onDataChanged({ entity: 'folder', id: parsedId }); })
  handle('doit:folders:reorder', (ids) => { const folders = database.reorderFolders(orderedIdsSchema.parse(ids)); onDataChanged({ entity: 'folder' }); return folders })

  handle('doit:sections:list', (listId) => database.getSections(idSchema.parse(listId)))
  handle('doit:sections:create', (listId, name) => { const section = database.createSection(idSchema.parse(listId), titleSchema.parse(name)); onDataChanged({ entity: 'section', id: section.id }); return section })
  handle('doit:sections:update', (id, patch) => { const section = database.updateSection(idSchema.parse(id), namedPositionPatchSchema.parse(patch)); onDataChanged({ entity: 'section', id: section.id }); return section })
  handle('doit:sections:move', (id, targetListId) => { const section = database.moveSection(idSchema.parse(id), idSchema.parse(targetListId)); onDataChanged({ entity: 'section', id: section.id, action: 'updated' }); return section })
  handle('doit:sections:remove', (id) => { const parsedId = idSchema.parse(id); database.removeSection(parsedId); onDataChanged({ entity: 'section', id: parsedId }); })
  handle('doit:sections:reorder', (listId, ids) => { const sections = database.reorderSections(idSchema.parse(listId), orderedIdsSchema.parse(ids)); onDataChanged({ entity: 'section' }); return sections })

  handle('doit:check-items:create', (taskId, title) => { const item = database.createCheckItem(idSchema.parse(taskId), titleSchema.parse(title)); onDataChanged({ entity: 'task', id: item.taskId }); return item })
  handle('doit:check-items:update', (id, patch) => { const item = database.updateCheckItem(idSchema.parse(id), checkItemPatchSchema.parse(patch)); onDataChanged({ entity: 'task', id: item.taskId }); return item })
  handle('doit:check-items:remove', (id) => { const parsedId = idSchema.parse(id); database.removeCheckItem(parsedId); onDataChanged({ entity: 'task' }); })
  handle('doit:check-items:reorder', (taskId, ids) => { const parsedTaskId = idSchema.parse(taskId); const items = database.reorderCheckItems(parsedTaskId, orderedIdsSchema.parse(ids)); onDataChanged({ entity: 'task', id: parsedTaskId }); return items })

  handle('doit:templates:list', () => database.listTemplates())
  handle('doit:templates:create', (name, taskId) => { const template = database.createTemplate(titleSchema.parse(name), idSchema.parse(taskId)); onDataChanged({ entity: 'template', id: template.id, action: 'created' }); return template })
  handle('doit:templates:create-task', (templateId, overrides) => { const task = database.createTaskFromTemplate(idSchema.parse(templateId), taskInputSchema.partial().optional().parse(overrides)); onDataChanged({ entity: 'task', id: task.id, action: 'created' }); return task })
  handle('doit:templates:remove', (id) => { const parsedId = idSchema.parse(id); database.removeTemplate(parsedId); onDataChanged({ entity: 'template', id: parsedId, action: 'deleted' }) })

  handle('doit:tags:all', () => database.getTags())
  handle('doit:tags:create', (name, color, parentTagId, icon) => { const tag = database.createTag(titleSchema.parse(name), colorSchema.optional().parse(color), idSchema.nullable().optional().parse(parentTagId), z.string().min(1).max(100).nullable().optional().parse(icon)); onDataChanged({ entity: 'tag', id: tag.id }); return tag })
  handle('doit:tags:update', (id, patch) => { const tag = database.updateTag(idSchema.parse(id), tagPatchSchema.parse(patch)); onDataChanged({ entity: 'tag', id: tag.id }); return tag })
  handle('doit:tags:merge', (sourceId, targetId) => { const tag = database.mergeTags(idSchema.parse(sourceId), idSchema.parse(targetId)); onDataChanged({ entity: 'tag', id: tag.id, action: 'updated' }); return tag })
  handle('doit:tags:remove', (id) => { const parsedId = idSchema.parse(id); database.removeTag(parsedId); onDataChanged({ entity: 'tag', id: parsedId }); })
  handle('doit:tags:reorder', (parentTagId, ids) => { const tags = database.reorderTags(idSchema.nullable().parse(parentTagId), orderedIdsSchema.parse(ids)); onDataChanged({ entity: 'tag' }); return tags })

  handle('doit:filters:list', () => database.getFilters())
  handle('doit:filters:create', (name, expression) => { const filter = database.createFilter(titleSchema.parse(name), filterExpressionSchema.parse(expression) as FilterExpression); onDataChanged({ entity: 'filter', id: filter.id }); return filter })
  handle('doit:filters:duplicate', (id) => { const filter = database.duplicateFilter(idSchema.parse(id)); onDataChanged({ entity: 'filter', id: filter.id, action: 'created' }); return filter })
  handle('doit:filters:update', (id, patch) => { const filter = database.updateFilter(idSchema.parse(id), filterPatchSchema.parse(patch) as { name?: string; expression?: FilterExpression; position?: number; pinned?: boolean }); onDataChanged({ entity: 'filter', id: filter.id }); return filter })
  handle('doit:filters:remove', (id) => { const parsedId = idSchema.parse(id); database.removeFilter(parsedId); onDataChanged({ entity: 'filter', id: parsedId }); })
  handle('doit:filters:preview', (expression, limit) => database.previewFilter(filterExpressionSchema.parse(expression) as FilterExpression, z.number().int().positive().max(1000).optional().parse(limit)))

  handle('doit:view-preferences:get', (scope) => database.getViewPreference(scopeSchema.parse(scope)))
  handle('doit:view-preferences:update', (scope, patch) => { const preference = database.updateViewPreference(scopeSchema.parse(scope), viewPreferencePatchSchema.parse(patch)); onDataChanged({ entity: 'view-preference' }); return preference })

  handle('doit:samples:status', () => database.sampleWorkspaceStatus())
  handle('doit:samples:add', () => { database.addSampleWorkspace(); onDataChanged({ entity: 'sample' }); })
  handle('doit:samples:remove', () => { database.removeSampleWorkspace(); onDataChanged({ entity: 'sample' }); })
  handle('doit:samples:dismiss', () => { database.dismissSamplePrompt(); onDataChanged({ entity: 'sample' }); })

  handle('doit:calendar:range', (start, end) => { const range = calendarRangeInputSchema.parse({ start, end }); return database.calendarRange(range.start, range.end) })
  handle('doit:calendar:entries', (start, end, entryOptions) => { const range = calendarRangeInputSchema.parse({ start, end }); return database.calendarEntries(range.start, range.end, calendarEntryOptionsSchema.parse(entryOptions)) })
  handle('doit:calendar:update', (input) => { const parsed = occurrenceSchema.parse(input); database.updateOccurrence(parsed); onDataChanged({ entity: 'task', id: parsed.taskId }); })

  handle('doit:focus:current', () => database.currentFocus())
  handle('doit:focus:start', (input) => { const session = database.startFocus(focusSessionSchema.parse(input)); onDataChanged({ entity: 'focus', id: session.id, action: 'created' }); return session })
  handle('doit:focus:pause', () => { const session = database.pauseFocus(); onDataChanged({ entity: 'focus', id: session.id, action: 'updated' }); return session })
  handle('doit:focus:resume', () => { const session = database.resumeFocus(); onDataChanged({ entity: 'focus', id: session.id, action: 'updated' }); return session })
  handle('doit:focus:finish', (note) => { const record = database.finishFocus(z.string().max(5000).optional().parse(note)); onDataChanged({ entity: 'focus', id: record?.id, action: 'updated' }); return record })
  handle('doit:focus:cancel', () => { database.cancelFocus(); onDataChanged({ entity: 'focus', action: 'deleted' }) })
  handle('doit:focus:records', (start, end) => database.listFocusRecords(z.iso.datetime().optional().parse(start), z.iso.datetime().optional().parse(end)))
  handle('doit:focus:add-record', (input) => { const record = database.addFocusRecord(focusRecordSchema.parse(input)); onDataChanged({ entity: 'focus', id: record.id, action: 'created' }); return record })
  handle('doit:focus:update-record', (id, patch) => { const record = database.updateFocusRecord(idSchema.parse(id), focusRecordPatchSchema.parse(patch)); onDataChanged({ entity: 'focus', id: record.id, action: 'updated' }); return record })
  handle('doit:focus:remove-record', (id) => { const parsedId = idSchema.parse(id); database.removeFocusRecord(parsedId); onDataChanged({ entity: 'focus', id: parsedId, action: 'deleted' }) })
  handle('doit:focus:stats', (start, end) => {
    const range = focusStatsRangeInputSchema.parse({ start, end })
    return database.focusStats(range.start, range.end)
  })

  handle('doit:habits:list', (includeArchived) => database.listHabits(z.boolean().optional().parse(includeArchived)))
  handle('doit:habits:create', (input) => { const habit = database.createHabit(habitInputSchema.parse(input)); onDataChanged({ entity: 'habit', id: habit.id, action: 'created' }); return habit })
  handle('doit:habits:update', (id, patch) => { const habit = database.updateHabit(idSchema.parse(id), habitPatchSchema.parse(patch)); onDataChanged({ entity: 'habit', id: habit.id, action: 'updated' }); return habit })
  handle('doit:habits:archive', (id) => { const habit = database.archiveHabit(idSchema.parse(id)); onDataChanged({ entity: 'habit', id: habit.id, action: 'updated' }); return habit })
  handle('doit:habits:restore', (id) => { const habit = database.restoreHabit(idSchema.parse(id)); onDataChanged({ entity: 'habit', id: habit.id, action: 'restored' }); return habit })
  handle('doit:habits:remove', (id) => { const parsedId = idSchema.parse(id); database.removeHabit(parsedId); onDataChanged({ entity: 'habit', id: parsedId, action: 'deleted' }) })
  handle('doit:habits:stats', (id, start, end) => {
    const year = new Date().getFullYear()
    const range = habitStatsRangeInputSchema.parse({ start: localDateSchema.optional().parse(start) ?? `${year}-01-01`, end: localDateSchema.optional().parse(end) ?? `${year + 1}-01-01` })
    return database.habitStats(idSchema.parse(id), range.start, range.end)
  })
  handle('doit:habit-checkins:list', (habitId, start, end) => database.listHabitCheckIns(idSchema.parse(habitId), localDateSchema.optional().parse(start), localDateSchema.optional().parse(end)))
  handle('doit:habit-checkins:set', (habitId, localDate, amount, note, mood) => { const item = database.setHabitCheckIn(idSchema.parse(habitId), localDateSchema.parse(localDate), z.number().nonnegative().max(1000000).parse(amount), z.string().max(5000).optional().parse(note), z.enum(['great', 'good', 'neutral', 'bad']).nullable().optional().parse(mood)); onDataChanged({ entity: 'habit', id: item.habitId, action: 'updated' }); return item })
  handle('doit:habit-checkins:remove', (habitId, localDate) => { const parsedId = idSchema.parse(habitId); database.removeHabitCheckIn(parsedId, localDateSchema.parse(localDate)); onDataChanged({ entity: 'habit', id: parsedId, action: 'updated' }) })

  handle('doit:assets:task-attachments', (taskId) => assets.taskAttachments(idSchema.parse(taskId)))
  handle('doit:assets:import-task-attachment', async (taskId) => { const attachment = await assets.importTaskAttachment(idSchema.parse(taskId)); if (attachment) onDataChanged({ entity: 'asset', id: attachment.assetId, action: 'created' }); return attachment })
  handle('doit:assets:import-background', async () => { const asset = await assets.importBackground(); if (asset) onDataChanged({ entity: 'asset', id: asset.id, action: 'created' }); return asset })
  handle('doit:assets:import-avatar', async () => { const asset = await assets.importAvatar(); if (asset) onDataChanged({ entity: 'asset', id: asset.id, action: 'created' }); return asset })
  handle('doit:assets:open', (id) => assets.open(idSchema.parse(id)))
  handle('doit:assets:remove-task-attachment', (id) => { const taskId = assets.removeTaskAttachment(idSchema.parse(id)); onDataChanged({ entity: 'task', id: taskId, action: 'updated' }) })
  handle('doit:assets:remove', (id) => { const parsedId = idSchema.parse(id); assets.remove(parsedId); onDataChanged({ entity: 'asset', id: parsedId, action: 'deleted' }) })
  handle('doit:fonts:system', () => assets.systemFonts())
  handle('doit:fonts:imported', () => assets.importedFonts())
  handle('doit:fonts:import', async () => { const font = await assets.importFont(); if (font) onDataChanged({ entity: 'asset', id: font.id, action: 'created' }); return font })
  handle('doit:fonts:remove', (id) => { const parsedId = idSchema.parse(id); assets.remove(parsedId); onDataChanged({ entity: 'asset', id: parsedId, action: 'deleted' }) })
  handle('doit:search', (query) => database.search(parseSearchQuery(query)))
  handle('doit:trash:empty', () => {
    assets.removeStoredFiles(database.emptyTrash())
    onDataChanged({ entity: 'task' })
    onDataChanged({ entity: 'note' })
  })

  handle('doit:backup:health', () => backups.health())
  handle('doit:backup:list', () => backups.list())
  handle('doit:backup:export', () => backups.export())
  handle('doit:backup:import', () => backups.import())
  handle('doit:backup:restore', (fileName) => backups.restore(z.string().min(1).max(255).parse(fileName)))

  handle('doit:settings:get', () => database.getSettings())
  handle('doit:settings:update', (patch) => {
    const parsed = settingsPatchSchema.parse(patch)
    const current = database.getSettings()
    if (parsed.defaultListId !== undefined) {
      const list = database.getLists().lists.find((item) => item.id === parsed.defaultListId)
      if (!list || list.contentType === 'note') throw new AppException('VALIDATION_ERROR', '默认清单必须是可存放任务的清单')
    }
    if (parsed.defaultTagIds !== undefined) {
      const validTagIds = new Set(database.getTags().map((tag) => tag.id))
      if (parsed.defaultTagIds.some((id) => !validTagIds.has(id))) throw new AppException('VALIDATION_ERROR', '默认标签不存在')
    }
    if (parsed.appearance?.backgroundAssetId) {
      if (database.getAsset(parsed.appearance.backgroundAssetId).kind !== 'background') throw new AppException('VALIDATION_ERROR', '背景资源类型无效')
    }
    if (parsed.appearance?.fontAssetId) {
      if (database.getAsset(parsed.appearance.fontAssetId).kind !== 'font') throw new AppException('VALIDATION_ERROR', '字体资源类型无效')
    }
    if (parsed.profile?.avatarAssetId) {
      if (database.getAsset(parsed.profile.avatarAssetId).kind !== 'avatar') throw new AppException('VALIDATION_ERROR', '头像资源类型无效')
    }
    const settings = database.updateSettings({
      ...parsed,
      features: parsed.features ? { ...current.features!, ...parsed.features } : undefined,
      appearance: parsed.appearance ? { ...current.appearance!, ...parsed.appearance } : undefined,
      profile: parsed.profile ? { ...current.profile!, ...parsed.profile } : undefined,
      focus: parsed.focus ? { ...current.focus!, ...parsed.focus } : undefined,
      smartLists: parsed.smartLists ? { ...current.smartLists!, ...parsed.smartLists } : undefined,
      sidebarSections: parsed.sidebarSections ? { ...current.sidebarSections!, ...parsed.sidebarSections } : undefined
    })
    onSettingsChanged(settings, parsed)
    onDataChanged({ entity: 'settings' })
    return settings
  })

  handle('doit:window:open-sticky-task', (id) => {
    const parsedId = idSchema.parse(id)
    database.getTask(parsedId)
    openStickyTask(parsedId)
  })
  handle('doit:window:open-scope', (kind, id) => {
    const parsedKind = z.enum(['list', 'tag', 'filter']).parse(kind)
    const parsedId = idSchema.parse(id)
    database.getViewPreference(parsedKind === 'list' ? { kind: 'list', listId: parsedId } : parsedKind === 'tag' ? { kind: 'tag', tagId: parsedId } : { kind: 'filter', filterId: parsedId })
    openScopeWindow(parsedKind, parsedId)
  })
  ipcMain.on('doit:window:minimize', (event) => { if (isTrustedIpcEvent(event, isTrustedRenderer)) BrowserWindow.fromWebContents(event.sender)?.minimize() })
  ipcMain.on('doit:window:maximize', (event) => { if (!isTrustedIpcEvent(event, isTrustedRenderer)) return; const window = BrowserWindow.fromWebContents(event.sender); if (window?.isMaximized()) window.unmaximize(); else window?.maximize() })
  ipcMain.on('doit:window:close', (event) => { if (isTrustedIpcEvent(event, isTrustedRenderer)) BrowserWindow.fromWebContents(event.sender)?.close() })
  ipcMain.on('doit:window:show', (event) => { if (!isTrustedIpcEvent(event, isTrustedRenderer)) return; const window = BrowserWindow.fromWebContents(event.sender) ?? getWindow(); window?.show(); window?.focus() })
  ipcMain.on('doit:renderer-ready', (event) => {
    if (!isTrustedIpcEvent(event, isTrustedRenderer)) return
    const taskId = consumePendingTaskLink()
    if (taskId) event.sender.send('doit:open-task', taskId)
  })
  ipcMain.handle('doit:app:version', (event) => isTrustedIpcEvent(event, isTrustedRenderer)
    ? { ok: true, data: app.getVersion() }
    : { ok: false, error: { code: 'PERMISSION_ERROR', message: '拒绝非 Doit 页面调用' } })
}

function isTrustedIpcEvent(event: IpcMainInvokeEvent | IpcMainEvent, isTrustedRenderer: (url: string) => boolean): boolean {
  const frame = event.senderFrame
  return Boolean(frame && frame === frame.top && BrowserWindow.fromWebContents(event.sender) && isTrustedRenderer(frame.url))
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppException) return { code: error.code, message: error.message, details: error.details }
  if (error instanceof z.ZodError) return { code: 'VALIDATION_ERROR', message: error.issues[0]?.message ?? '输入内容不正确' }
  log.error('IPC operation failed', { name: error instanceof Error ? error.name : 'Unknown', stack: error instanceof Error ? error.stack : undefined })
  return { code: 'INTERNAL_ERROR', message: '操作失败，请稍后重试' }
}

function toIpcData<T>(value: T): T {
  if (value === undefined) return value
  const serialized = JSON.stringify(value)
  return (serialized === undefined ? undefined : JSON.parse(serialized)) as T
}

export function broadcast(event: EntityChangedEvent): void {
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send('doit:entity-changed', event)
}
