import type { SmartListSettingsDTO } from './types'

/** TickTick's desktop calendar starts every week on Sunday by default. */
export const TICKTICK_WEEK_STARTS_ON = 0 as const

export const TICKTICK_PRIMARY_SMART_LISTS: SmartListSettingsDTO = {
  inbox: 'show',
  today: 'show',
  tomorrow: 'hide',
  next7: 'show',
  all: 'hide',
  completed: 'show',
  abandoned: 'nonempty',
  trash: 'show'
}

const LEGACY_SMART_LIST_DEFAULTS: SmartListSettingsDTO = {
  inbox: 'show',
  today: 'show',
  tomorrow: 'show',
  next7: 'show',
  all: 'show',
  completed: 'show',
  abandoned: 'nonempty',
  trash: 'show'
}

export function migrateLegacySmartLists(value: SmartListSettingsDTO | undefined): SmartListSettingsDTO | undefined {
  if (!value) return value
  const matchesLegacyDefaults = Object.entries(LEGACY_SMART_LIST_DEFAULTS).every(([key, expected]) => value[key as keyof SmartListSettingsDTO] === expected)
    && Object.keys(value).length === Object.keys(LEGACY_SMART_LIST_DEFAULTS).length
  return matchesLegacyDefaults ? { ...TICKTICK_PRIMARY_SMART_LISTS } : value
}
