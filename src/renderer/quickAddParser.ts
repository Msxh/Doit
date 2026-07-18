import type { CreateTaskInput, ListDTO, Priority, SettingsDTO, TagDTO } from '../shared/types'
import { buildAllDayPatch, runtimeTimeZone, todayDateKey } from './taskDates'
import type { TaskScheduleValue } from './components/TaskSchedulePicker'

interface QuickAddContext {
  lists: ListDTO[]
  tags: TagDTO[]
  settings?: SettingsDTO
  now?: Date
}

const PRIORITIES: Record<string, Priority> = {
  高: 'high', high: 'high', p1: 'high',
  中: 'medium', medium: 'medium', p2: 'medium',
  低: 'low', low: 'low', p3: 'low',
  无: 'none', none: 'none', p4: 'none'
}

/** Parses the local-only subset shown by TickTick quick add. Unknown tokens stay in the title. */
export function parseQuickAdd(title: string, schedule: TaskScheduleValue, context: QuickAddContext): CreateTaskInput {
  let clean = title.trim()
  const result: CreateTaskInput = scheduleInput(clean, schedule)
  const parseDates = context.settings?.smartDateParsing !== false
  const removeDates = context.settings?.smartDateRemoveText !== false
  const parseTags = context.settings?.smartTagParsing !== false
  const removeTags = context.settings?.smartTagRemoveText !== false

  clean = consumeNamedTokens(clean, '~', (name) => {
    const list = context.lists.find((item) => item.contentType !== 'note' && item.name.localeCompare(name, undefined, { sensitivity: 'accent' }) === 0)
    if (!list) return false
    result.listId = list.id
    return true
  })

  if (parseTags) {
    const tagIds: string[] = []
    clean = consumeNamedTokens(clean, '#', (name) => {
      const tag = context.tags.find((item) => item.name.localeCompare(name, undefined, { sensitivity: 'accent' }) === 0)
      if (!tag) return false
      tagIds.push(tag.id)
      return removeTags
    })
    if (tagIds.length) result.tags = [...new Set(tagIds)]
  }

  clean = clean.replace(/(^|\s)!([^\s#~!]+)/gu, (token, prefix: string, value: string) => {
    const priority = PRIORITIES[value.toLowerCase()]
    if (!priority) return token
    result.priority = priority
    return prefix
  })

  if (parseDates) {
    const dateMatch = clean.match(/(^|\s)(今天|明天|后天|下周[一二三四五六日天])(?=\s|$)/u)
    const timeMatch = clean.match(/(^|\s)([01]?\d|2[0-3]):([0-5]\d)(?=\s|$)/u)
    if (dateMatch || timeMatch) {
      const day = resolveDateWord(dateMatch?.[2], context.now ?? new Date())
      if (timeMatch) {
        const due = new Date(`${day}T${timeMatch[2]!.padStart(2, '0')}:${timeMatch[3]}:00`)
        result.startAt = null; result.dueAt = due.toISOString(); result.localDate = null; result.allDay = false; result.timezone = runtimeTimeZone()
      } else Object.assign(result, buildAllDayPatch(day, runtimeTimeZone()), { timezone: runtimeTimeZone() })
      if (removeDates && dateMatch) clean = clean.replace(dateMatch[0], dateMatch[1] ?? ' ')
      if (removeDates && timeMatch) clean = clean.replace(timeMatch[0], timeMatch[1] ?? ' ')
    }
  }

  result.title = clean.replace(/\s{2,}/g, ' ').trim() || title.trim()
  return result
}

function scheduleInput(title: string, schedule: TaskScheduleValue): CreateTaskInput {
  if (!schedule.localDate && !schedule.dueAt && !schedule.startAt && !schedule.repeatRule && !schedule.reminders?.length) return { title }
  return { title, ...schedule, timezone: schedule.timezone || runtimeTimeZone() }
}

function consumeNamedTokens(value: string, marker: '#' | '~', accept: (name: string) => boolean): string {
  const expression = marker === '#' ? /(^|\s)#(?:"([^"]+)"|([^\s#~!]+))/gu : /(^|\s)~(?:"([^"]+)"|([^\s#~!]+))/gu
  return value.replace(expression, (token, prefix: string, quoted: string | undefined, plain: string | undefined) => accept((quoted ?? plain ?? '').trim()) ? prefix : token)
}

function resolveDateWord(word: string | undefined, now: Date): string {
  const today = todayDateKey(now)
  if (!word || word === '今天') return today
  if (word === '明天') return addDays(today, 1)
  if (word === '后天') return addDays(today, 2)
  const weekday = '日一二三四五六'.indexOf(word.at(-1) === '天' ? '日' : word.at(-1) ?? '')
  const current = new Date(`${today}T12:00:00`).getDay()
  return addDays(today, 7 + ((weekday - current + 7) % 7))
}

function addDays(value: string, amount: number): string {
  const date = new Date(`${value}T12:00:00`)
  date.setDate(date.getDate() + amount)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
