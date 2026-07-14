const SOLAR_HOLIDAYS: Record<string, string> = {
  '01-01': '元旦',
  '03-08': '妇女节',
  '05-01': '劳动节',
  '06-01': '儿童节',
  '09-10': '教师节',
  '10-01': '国庆节'
}

const LUNAR_HOLIDAYS: Record<string, string> = {
  '正月-1': '春节',
  '正月-15': '元宵节',
  '五月-5': '端午节',
  '七月-7': '七夕',
  '七月-15': '中元节',
  '八月-15': '中秋节',
  '九月-9': '重阳节',
  '腊月-8': '腊八节'
}

const LUNAR_DAYS = [
  '', '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'
]

const SOLAR_TERMS = [
  '小寒', '大寒', '立春', '雨水', '惊蛰', '春分', '清明', '谷雨', '立夏', '小满', '芒种', '夏至',
  '小暑', '大暑', '立秋', '处暑', '白露', '秋分', '寒露', '霜降', '立冬', '小雪', '大雪', '冬至'
]

const SOLAR_TERM_MINUTES = [
  0, 21208, 42467, 63836, 85337, 107014, 128867, 150921, 173149, 195551, 218072, 240693,
  263343, 285989, 308563, 331033, 353350, 375494, 397447, 419210, 440795, 462224, 483532, 504758
]

function solarTermLabel(date: Date): string {
  const year = date.getFullYear()
  if (year < 1900 || year > 2100) return ''
  const month = date.getMonth()
  for (const termIndex of [month * 2, month * 2 + 1]) {
    const instant = Date.UTC(1900, 0, 6, 2, 5) + 31556925974.7 * (year - 1900) + SOLAR_TERM_MINUTES[termIndex] * 60_000
    if (new Date(instant).getUTCDate() === date.getDate()) return SOLAR_TERMS[termIndex]
  }
  return ''
}

function lunarParts(date: Date): { month: string; day: number } | null {
  try {
    const parts = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' }).formatToParts(date)
    const month = parts.find((part) => part.type === 'month')?.value
    const day = Number(parts.find((part) => part.type === 'day')?.value)
    return month && Number.isInteger(day) && day > 0 ? { month, day } : null
  } catch {
    return null
  }
}

export function calendarSecondaryLabel(date: Date): string {
  const monthDay = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  if (SOLAR_HOLIDAYS[monthDay]) return SOLAR_HOLIDAYS[monthDay]

  const lunar = lunarParts(date)
  if (!lunar) return ''
  const lunarHoliday = LUNAR_HOLIDAYS[`${lunar.month}-${lunar.day}`]
  if (lunarHoliday) return lunarHoliday

  const term = solarTermLabel(date)
  if (term) return term
  if (lunar.day === 1) return lunar.month
  return LUNAR_DAYS[lunar.day] ?? ''
}
