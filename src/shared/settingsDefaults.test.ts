import { describe, expect, it } from 'vitest'
import { migrateLegacySmartLists, TICKTICK_WEEK_STARTS_ON } from './settingsDefaults'

describe('migrateLegacySmartLists', () => {
  it('uses Sunday as the desktop TickTick calendar baseline', () => {
    expect(TICKTICK_WEEK_STARTS_ON).toBe(0)
  })

  it('replaces only the untouched pre-parity smart-list default', () => {
    expect(migrateLegacySmartLists({
      inbox: 'show', today: 'show', tomorrow: 'show', next7: 'show', all: 'show', completed: 'show', abandoned: 'nonempty', trash: 'show'
    })).toMatchObject({
      inbox: 'show', today: 'show', next7: 'show', tomorrow: 'hide', all: 'hide'
    })
  })

  it('preserves a user-modified smart-list preference', () => {
    const userChoice = {
      inbox: 'show' as const, today: 'show' as const, tomorrow: 'show' as const, next7: 'show' as const,
      all: 'show' as const, completed: 'hide' as const, abandoned: 'nonempty' as const, trash: 'show' as const
    }
    expect(migrateLegacySmartLists(userChoice)).toBe(userChoice)
  })
})
