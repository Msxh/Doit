import type { TimeFormat } from '../shared/types'

export function timeFormatOptions(timeFormat: TimeFormat = 'system'): Intl.DateTimeFormatOptions {
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
  if (timeFormat === '12h') options.hour12 = true
  if (timeFormat === '24h') options.hour12 = false
  return options
}

export function formatTime(value: string | Date, timeFormat: TimeFormat = 'system'): string {
  return new Intl.DateTimeFormat('zh-CN', timeFormatOptions(timeFormat)).format(typeof value === 'string' ? new Date(value) : value)
}
