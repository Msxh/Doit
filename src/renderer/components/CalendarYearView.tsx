import { addDays, addMonths, startOfMonth, startOfWeek } from 'date-fns'
import type { CalendarEntryDTO } from '../../shared/types'
import { calendarEventDensity } from '../calendarEvents'
import { localDateKey } from '../calendarDates'
import { calendarSecondaryLabel, chinaHolidayStatus } from '../calendarLunar'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

interface CalendarYearViewProps {
  year: number
  items: CalendarEntryDTO[]
  showLunar: boolean
  showHolidays?: boolean
  showWeekends?: boolean
  showHeatmap?: boolean
  weekStartsOn: 0 | 1
  onSelectMonth: (date: Date) => void
  onSelectDate: (date: Date) => void
}

export default function CalendarYearView({ year, items, showLunar, showHolidays = true, showWeekends = true, showHeatmap = true, weekStartsOn, onSelectMonth, onSelectDate }: CalendarYearViewProps) {
  const density = calendarEventDensity(items)
  const weekdays = weekStartsOn === 1 ? [...WEEKDAYS.slice(1), WEEKDAYS[0]] : WEEKDAYS
  return (
    <div className={`calendar-year-grid${showWeekends ? '' : ' calendar-without-weekends'}`} aria-label={`${year}年日历`}>
      {Array.from({ length: 12 }, (_, month) => {
        const monthStart = new Date(year, month, 1)
        const gridStart = startOfWeek(startOfMonth(monthStart), { weekStartsOn })
        return (
          <section className="calendar-year-month" key={month} aria-label={`${month + 1}月`}>
            <button className="calendar-year-month-title" type="button" onClick={() => onSelectMonth(monthStart)}>{month + 1}月</button>
            <div className="calendar-year-weekdays" aria-hidden="true">{(showWeekends ? weekdays : weekdays.filter((day) => day !== '日' && day !== '六')).map((day) => <span key={day}>{day}</span>)}</div>
            <div className="calendar-year-days">
              {(showWeekends ? Array.from({ length: 42 }, (_, index) => addDays(gridStart, index)) : Array.from({ length: 42 }, (_, index) => addDays(gridStart, index)).filter((date) => date.getDay() !== 0 && date.getDay() !== 6)).map((date) => {
                const key = localDateKey(date)
                const count = density.get(key) ?? 0
                const secondary = calendarSecondaryLabel(date, { showLunar, showHolidays })
                const holidayStatus = showHolidays ? chinaHolidayStatus(date) : null
                const today = key === localDateKey(new Date())
                return (
                  <button
                    key={key}
                    type="button"
                    className={['calendar-year-day', date.getMonth() !== month ? 'outside' : '', today ? 'today' : '', holidayStatus ? `holiday-${holidayStatus}` : '', showHeatmap && count ? `density-${Math.min(count, 4)}` : ''].filter(Boolean).join(' ')}
                    aria-label={`${key}${secondary ? ` ${secondary}` : ''}${holidayStatus ? ` ${holidayStatus === 'rest' ? '休' : '班'}` : ''}${count ? ` ${count}项日程` : ''}`}
                    onClick={() => onSelectDate(date)}
                  >
                    {date.getDate()}
                  </button>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
