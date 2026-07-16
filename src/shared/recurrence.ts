import rrule from 'rrule'
import type { RepeatRuleDTO } from './types'

const { rrulestr } = rrule

export function remainingRepeatCount(rule: RepeatRuleDTO, processed: number): number | null {
  const match = rule.rrule.match(/(?:^|;)COUNT=(\d+)(?:;|$)/i)
  if (!match) return null
  return Math.max(0, Number(match[1]) - Math.max(0, processed))
}

export function withRepeatCount(value: string, count: number | null): string {
  if (count === null) return value
  return value.replace(/(^|;)COUNT=\d+(?=;|$)/i, `$1COUNT=${Math.max(1, count)}`)
}

export function repeatOccurrencesBetween(input: {
  rule: RepeatRuleDTO
  currentAnchor: Date
  seriesAnchor: Date
  processedCount: number
  rangeStart: Date
  rangeEnd: Date
}): Date[] {
  const remaining = remainingRepeatCount(input.rule, input.processedCount)
  if (remaining === 0) return []
  const anchor = input.rule.mode === 'scheduled' ? input.seriesAnchor : input.currentAnchor
  const rule = input.rule.mode === 'scheduled' ? input.rule.rrule : withRepeatCount(input.rule.rrule, remaining)
  try { return rrulestr(rule, { dtstart: anchor }).between(input.rangeStart, input.rangeEnd, true) }
  catch { return [input.currentAnchor] }
}

export function nextUnprocessedRepeatOccurrence(input: {
  rule: RepeatRuleDTO
  cursor: Date
  seriesAnchor: Date
  processedCount: number
  processedKeys: ReadonlySet<string>
}): Date | null {
  const remaining = remainingRepeatCount(input.rule, input.processedCount)
  if (remaining === 0) return null
  try {
    const anchor = input.rule.mode === 'scheduled' ? input.seriesAnchor : input.cursor
    const rule = input.rule.mode === 'scheduled' ? input.rule.rrule : withRepeatCount(input.rule.rrule, remaining === null ? null : remaining + 1)
    const recurrence = rrulestr(rule, { dtstart: anchor })
    let cursor = input.cursor
    for (let guard = 0; guard < 4000; guard += 1) {
      const next = recurrence.after(cursor, false)
      if (!next) return null
      if (!input.processedKeys.has(next.toISOString())) return next
      cursor = next
    }
    return null
  } catch { return null }
}
