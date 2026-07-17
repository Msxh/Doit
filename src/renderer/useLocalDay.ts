import { useEffect, useState } from 'react'

const MIDNIGHT_SETTLE_MS = 50

export function localDayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function millisecondsUntilNextLocalDay(date = new Date()): number {
  const next = new Date(date)
  next.setHours(24, 0, 0, MIDNIGHT_SETTLE_MS)
  return Math.max(1, next.getTime() - date.getTime())
}

export function localMonthWindow(today: string): { start: string; end: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today)
  if (!match) throw new Error('Invalid local month')
  const [, year, month] = match
  const start = new Date(Number(year), Number(month) - 1, 1, 0, 0, 0, 0)
  const end = new Date(Number(year), Number(month), 1, 0, 0, 0, 0)
  return { start: start.toISOString(), end: end.toISOString() }
}

export function useLocalDayKey(): string {
  const [today, setToday] = useState(() => localDayKey())
  useEffect(() => {
    let timer = 0
    const schedule = () => {
      timer = window.setTimeout(() => {
        setToday(localDayKey())
        schedule()
      }, millisecondsUntilNextLocalDay())
    }
    schedule()
    return () => window.clearTimeout(timer)
  }, [])
  return today
}
