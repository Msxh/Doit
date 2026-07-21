// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { activityListInputSchema, calendarRangeInputSchema, conditionSchema, filterPatchSchema, focusRecordSchema, focusSessionSchema, focusStatsRangeInputSchema, habitFrequencySchema, habitStatsRangeInputSchema, idSchema, occurrenceKeySchema, occurrenceSchema, orderedIdsSchema, settingsPatchSchema, taskInputSchema, viewPreferencePatchSchema } from './ipc'

describe('IPC validation boundaries', () => {
  it('accepts valid task schedules and rejects impossible dates or timezones', () => {
    expect(taskInputSchema.safeParse({ title: '任务', localDate: '2026-02-28', timezone: 'Asia/Shanghai' }).success).toBe(true)
    expect(taskInputSchema.safeParse({ title: '任务', localDate: '2026-02-30' }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: '任务', timezone: 'Mars/Olympus_Mons' }).success).toBe(false)
  })

  it('rejects invalid, control-character, and injected recurrence rules', () => {
    expect(taskInputSchema.safeParse({ title: '任务', repeatRule: { rrule: 'FREQ=WEEKLY;BYDAY=MO,WE', mode: 'scheduled' } }).success).toBe(true)
    expect(taskInputSchema.safeParse({ title: '任务', repeatRule: { rrule: 'FREQ=NEVER', mode: 'scheduled' } }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: '任务', repeatRule: { rrule: 'FREQ=DAILY\r\nX-INJECTED:YES', mode: 'scheduled' } }).success).toBe(false)
  })

  it('requires one reminder mode and caps each task at 20 reminders', () => {
    const relative = { offsetMinutes: -10, triggerAt: null }
    const absolute = { offsetMinutes: null, triggerAt: '2026-07-16T10:00:00.000Z' }
    expect(taskInputSchema.safeParse({ title: '任务', reminders: [relative, absolute] }).success).toBe(true)
    expect(taskInputSchema.safeParse({ title: '任务', reminders: [{ offsetMinutes: null, triggerAt: null }] }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: '任务', reminders: [{ offsetMinutes: -10, triggerAt: absolute.triggerAt }] }).success).toBe(false)
    expect(taskInputSchema.safeParse({ title: '任务', reminders: Array.from({ length: 21 }, () => relative) }).success).toBe(false)
  })

  it('bounds entity identifiers, occurrence keys, and reorder payloads', () => {
    expect(idSchema.safeParse('list-one').success).toBe(true)
    expect(idSchema.safeParse('').success).toBe(false)
    expect(idSchema.safeParse('x'.repeat(129)).success).toBe(false)
    expect(occurrenceKeySchema.safeParse('2026-07-16T10:00:00.000Z').success).toBe(true)
    expect(occurrenceKeySchema.safeParse('not-a-date').success).toBe(false)
    expect(orderedIdsSchema.safeParse(['one', 'two']).success).toBe(true)
    expect(orderedIdsSchema.safeParse(['one', 'one']).success).toBe(false)
  })

  it('bounds calendar expansion and habit day-by-day statistics ranges', () => {
    expect(calendarRangeInputSchema.safeParse({ start: '2026-01-01T00:00:00.000Z', end: '2027-01-01T00:00:00.000Z' }).success).toBe(true)
    expect(calendarRangeInputSchema.safeParse({ start: '2026-01-01T00:00:00Z', end: '2026-01-01T00:00:00.500Z' }).success).toBe(true)
    expect(calendarRangeInputSchema.safeParse({ start: '2026-01-01T00:00:00.000Z', end: '2025-12-31T00:00:00.000Z' }).success).toBe(false)
    expect(calendarRangeInputSchema.safeParse({ start: '2026-01-01T00:00:00.000Z', end: '2028-01-01T00:00:00.000Z' }).success).toBe(false)
    expect(habitStatsRangeInputSchema.safeParse({ start: '2026-01-01', end: '2027-01-01' }).success).toBe(true)
    expect(habitStatsRangeInputSchema.safeParse({ start: '2026-01-01', end: '2028-01-01' }).success).toBe(false)
  })

  it('rejects reversed or empty focus statistics ranges', () => {
    expect(focusStatsRangeInputSchema.safeParse({ start: '1970-01-01T00:00:00.000Z', end: '2026-08-01T00:00:00.000Z' }).success).toBe(true)
    expect(focusStatsRangeInputSchema.safeParse({ start: '2026-08-01T00:00:00.000Z', end: '2026-08-01T00:00:00.000Z' }).success).toBe(false)
    expect(focusStatsRangeInputSchema.safeParse({ start: '2026-08-02T00:00:00.000Z', end: '2026-08-01T00:00:00.000Z' }).success).toBe(false)
  })

  it('accepts the abandoned smart-filter status', () => {
    expect(conditionSchema.safeParse({ kind: 'condition', field: 'status', operator: 'is', value: 'abandoned' }).success).toBe(true)
  })

  it('bounds list activity pagination parameters', () => {
    expect(activityListInputSchema.safeParse({ listId: 'inbox', limit: 50 }).success).toBe(true)
    expect(activityListInputSchema.safeParse({ listId: 'inbox', cursor: '', limit: 50 }).success).toBe(false)
    expect(activityListInputSchema.safeParse({ listId: 'inbox', limit: 101 }).success).toBe(false)
  })

  it('accepts the extended grouping, sorting, and date-display preferences', () => {
    expect(viewPreferencePatchSchema.safeParse({ groupMode: 'created', sortMode: 'updated', timelineScale: 'week', dateDisplayMode: 'countdown' }).success).toBe(true)
    expect(viewPreferencePatchSchema.safeParse({ sortMode: 'tag' }).success).toBe(true)
    expect(viewPreferencePatchSchema.safeParse({ timelineScale: 'month' }).success).toBe(false)
    expect(viewPreferencePatchSchema.safeParse({ dateDisplayMode: 'relative-hours' }).success).toBe(false)
  })

  it('accepts only boolean filter pin updates', () => {
    expect(filterPatchSchema.safeParse({ pinned: true }).success).toBe(true)
    expect(filterPatchSchema.safeParse({ pinned: false }).success).toBe(true)
    expect(filterPatchSchema.safeParse({ pinned: 'true' }).success).toBe(false)
  })

  it('accepts tri-state smart lists, appearance icons, expanded color themes, and sidebar count modes while keeping legacy booleans compatible', () => {
    expect(settingsPatchSchema.safeParse({ smartLists: { abandoned: 'nonempty', tomorrow: 'hide', today: true }, sidebarSections: { tags: false }, appearance: { colorTheme: 'teal', accentColor: '#6AAEB3', customThemeColors: ['#123456'], appIcon: 'rose', sidebarCountMode: 'tasks', showListColors: false } }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ smartLists: { abandoned: 'sometimes' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ sidebarSections: { filters: 'sometimes' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ appearance: { sidebarCountMode: 'notes' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ appearance: { colorTheme: 'proprietary-season' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ appearance: { customThemeColors: Array.from({ length: 9 }, () => '#123456') } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ appearance: { appIcon: 'proprietary-season' } }).success).toBe(false)
  })

  it('validates the exclusive appearance theme source with image presets', () => {
    const result = settingsPatchSchema.safeParse({ appearance: { themeSource: 'image', backgroundPreset: 'city-tokyo' } })

    expect(result.success).toBe(true)
    if (result.success) expect(result.data.appearance?.backgroundPreset).toBe('city-tokyo')
    if (result.success) expect(result.data.appearance?.themeSource).toBe('image')
    expect(settingsPatchSchema.safeParse({ appearance: { themeSource: 'gradient' } }).success).toBe(false)
  })

  it('accepts only supported task detail presentation settings', () => {
    expect(settingsPatchSchema.safeParse({ taskDetailStyle: 'sidebar' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ taskDetailStyle: 'modal' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ taskDetailStyle: 'window' }).success).toBe(false)
  })

  it('normalizes and validates local personal information', () => {
    const result = settingsPatchSchema.safeParse({ profile: { nickname: '  小明  ', gender: 'prefer-not-to-say', phone: '+86 138-0013-8000', email: ' name@example.com ', signature: '  保持专注\r\n持续前进  ', avatarAssetId: 'avatar-one' } })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data.profile).toEqual({ nickname: '小明', gender: 'prefer-not-to-say', phone: '+86 138-0013-8000', email: 'name@example.com', signature: '保持专注\n持续前进', avatarAssetId: 'avatar-one' })
    expect(settingsPatchSchema.safeParse({ profile: { phone: '123' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ profile: { email: 'not-an-email' } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ profile: { signature: 'x'.repeat(201) } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ profile: { gender: 'unknown' } }).success).toBe(false)
  })

  it('requires a complete and unique activity rail order', () => {
    const order = ['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search']
    expect(settingsPatchSchema.safeParse({ features: { order } }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ features: { order: order.slice(0, 5) } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ features: { order: ['tasks', 'tasks', 'quadrant', 'focus', 'calendar', 'search'] } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ features: { order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'unknown'] } }).success).toBe(false)
  })

  it('validates date and time display settings', () => {
    expect(settingsPatchSchema.safeParse({ timeFormat: '12h', showLunar: false, showWeekNumbers: true, showHolidays: false, showTimeZone: true }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ timeFormat: 'military' }).success).toBe(false)
  })

  it('preserves the TickTick-inspired calendar display preferences', () => {
    const result = settingsPatchSchema.safeParse({
      calendarColorMode: 'tag', calendarContentStyle: 'classic', calendarShowWeekends: false,
      calendarShowCompleted: false, calendarShowRepeating: false, calendarShowHabits: false, calendarShowFocusRecords: true, calendarShowHeatmap: false, calendarShowTypeIcons: false
    })
    expect(result.success).toBe(true)
    if (result.success) expect(result.data).toMatchObject({
      calendarColorMode: 'tag', calendarContentStyle: 'classic', calendarShowWeekends: false,
      calendarShowCompleted: false, calendarShowRepeating: false, calendarShowHabits: false, calendarShowFocusRecords: true, calendarShowHeatmap: false, calendarShowTypeIcons: false
    })
    expect(settingsPatchSchema.safeParse({ calendarColorMode: 'rainbow' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ calendarColorMode: 'theme' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ calendarContentStyle: 'skeuomorphic' }).success).toBe(false)
  })

  it('validates notification privacy, persistence, and volume settings', () => {
    expect(settingsPatchSchema.safeParse({ notificationDetails: 'private', persistentReminders: true, completionSoundEnabled: false, notificationVolume: 80 }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ notificationDetails: 'everything', notificationVolume: 101 }).success).toBe(false)
  })

  it('validates TickTick-style common focus presets', () => {
    expect(settingsPatchSchema.safeParse({ focus: { commonFocusPresets: [
      { id: 'focus-preset-1', name: '深度阅读', icon: '🙂', mode: 'pomodoro', minutes: 25 },
      { id: 'focus-preset-2', name: '自由专注', icon: '🎯', mode: 'stopwatch', minutes: null }
    ] } }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ focus: { commonFocusPresets: [{ id: 'focus-preset-3', name: '无效时长', icon: '🙂', mode: 'pomodoro', minutes: null }] } }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ focus: { commonFocusPresets: [{ id: 'focus-preset-4', name: '无效正计时', icon: '🙂', mode: 'stopwatch', minutes: 25 }] } }).success).toBe(false)
  })

  it('validates advanced task defaults', () => {
    expect(settingsPatchSchema.safeParse({ smartDateParsing: true, smartDateRemoveText: false, smartTagParsing: false, smartTagRemoveText: false, smartUrlParsing: true, defaultDurationMinutes: 45, defaultTimedReminderMinutes: -10, defaultAllDayReminderMinutes: -540, defaultTagIds: ['tag-one'], defaultTaskPosition: 'top' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ defaultDurationMinutes: 0, defaultTaskPosition: 'middle' }).success).toBe(false)
  })

  it('validates custom quadrant names and unique order', () => {
    const rules = {
      enabled: false,
      names: { 'important-urgent': '马上做' },
      order: ['important-not-urgent', 'important-urgent', 'not-important-urgent', 'not-important-not-urgent'],
      quadrants: Object.fromEntries(['important-urgent', 'important-not-urgent', 'not-important-urgent', 'not-important-not-urgent'].map((id) => [id, { operator: 'and', listIds: [], tagIds: [], priorities: [], date: 'any', taskIds: [] }]))
    }
    expect(settingsPatchSchema.safeParse({ quadrantRules: rules }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ quadrantRules: { ...rules, order: ['important-urgent', 'important-urgent', 'not-important-urgent', 'not-important-not-urgent'] } }).success).toBe(false)
  })

  it('caps serialized rich text at the IPC boundary', () => {
    expect(taskInputSchema.safeParse({ title: '任务', description: { type: 'doc', content: [{ type: 'text', text: 'x'.repeat(1_000_001) }] } }).success).toBe(false)
  })

  it('requires coherent occurrence and focus ranges', () => {
    expect(occurrenceSchema.safeParse({ taskId: 'task', occurrenceKey: null, startAt: '2026-07-16T10:00:00.000Z', dueAt: null, allDay: false, localDate: null, scope: 'occurrence' }).success).toBe(false)
    expect(occurrenceSchema.safeParse({ taskId: 'task', occurrenceKey: null, startAt: '2026-07-16T10:00:00.000Z', dueAt: '2026-07-16T09:00:00.000Z', allDay: false, localDate: null, scope: 'series' }).success).toBe(false)
    expect(focusSessionSchema.safeParse({ mode: 'pomodoro', linkKind: 'task' }).success).toBe(false)
    expect(focusRecordSchema.safeParse({ mode: 'stopwatch', startedAt: '2026-07-16T10:00:00.000Z', endedAt: '2026-07-16T09:00:00.000Z', durationSeconds: 60 }).success).toBe(false)
    expect(focusRecordSchema.safeParse({ mode: 'stopwatch', startedAt: '2026-07-16T10:00:00.000Z', endedAt: '2026-07-16T10:00:00.000Z', durationSeconds: 60 }).success).toBe(false)
    expect(focusRecordSchema.safeParse({ mode: 'stopwatch', linkedKind: 'task', startedAt: '2026-07-16T09:00:00.000Z', endedAt: '2026-07-16T10:00:00.000Z', durationSeconds: 3600 }).success).toBe(false)
    expect(focusRecordSchema.safeParse({ mode: 'stopwatch', linkedKind: null, linkedId: null, startedAt: '2026-07-16T09:00:00.000Z', endedAt: '2026-07-16T10:00:00.000Z', durationSeconds: 3600 }).success).toBe(true)
    expect(focusRecordSchema.safeParse({ mode: 'pomodoro', startedAt: '2026-07-16T09:00:00.000Z', endedAt: '2026-07-16T10:00:00.000Z', durationSeconds: 3600, pomodoroCount: 3 }).success).toBe(true)
    expect(focusRecordSchema.safeParse({ mode: 'stopwatch', startedAt: '2026-07-16T09:00:00.000Z', endedAt: '2026-07-16T10:00:00.000Z', durationSeconds: 3600, pomodoroCount: 1 }).success).toBe(false)
  })

  it('requires real habit dates and at least one selected weekday', () => {
    expect(habitFrequencySchema.safeParse({ type: 'specific-days', target: 1, daysOfWeek: [], startDate: '2026-02-28' }).success).toBe(false)
    expect(habitFrequencySchema.safeParse({ type: 'daily', target: 1, daysOfWeek: [], startDate: '2026-02-30' }).success).toBe(false)
    expect(habitFrequencySchema.safeParse({ type: 'interval', target: 1, daysOfWeek: [], intervalDays: 3, startDate: '2026-02-28' }).success).toBe(true)
    expect(habitFrequencySchema.safeParse({ type: 'interval', target: 1, daysOfWeek: [], intervalDays: 0, startDate: '2026-02-28' }).success).toBe(false)
    expect(habitFrequencySchema.safeParse({ type: 'interval', target: 1, daysOfWeek: [], intervalDays: 3 }).success).toBe(false)
  })
})
