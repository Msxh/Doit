import { describe, expect, it } from 'vitest'
import { formatTime, timeFormatOptions } from './timeFormat'

describe('time format', () => {
  it('only forces an hour cycle when the user chooses one', () => {
    expect(timeFormatOptions('system')).not.toHaveProperty('hour12')
    expect(timeFormatOptions('12h')).toMatchObject({ hour12: true })
    expect(timeFormatOptions('24h')).toMatchObject({ hour12: false })
  })

  it('formats local time in 12-hour and 24-hour modes', () => {
    const value = new Date(2026, 6, 16, 13, 5)
    expect(formatTime(value, '24h')).toMatch(/13:05/)
    expect(formatTime(value, '12h')).toMatch(/01:05/)
  })
})
