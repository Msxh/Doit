import { useRef } from 'react'
import { Check, ChevronLeft, ChevronRight, Tag } from 'lucide-react'
import type { ListDTO, TagDTO } from '../../shared/types'
import ListIcon from './ListIcon'

interface CalendarSidePanelProps {
  anchorDate: Date
  lists: ListDTO[]
  tags?: TagDTO[]
  weekStartsOn?: 0 | 1
  hiddenListIds?: Set<string>
  selectedListIds: Set<string>
  selectedTagIds: Set<string>
  onAnchorDateChange: (date: Date) => void
  onToggleListSelection: (listId: string) => void
  onToggleTagSelection: (tagId: string) => void
  onShowAllSources: () => void
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function moveMonth(date: Date, amount: number) {
  const targetMonth = date.getMonth() + amount
  const target = new Date(date.getFullYear(), targetMonth, 1)
  target.setDate(Math.min(date.getDate(), new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()))
  return target
}

function monthCells(anchorDate: Date, weekStartsOn: 0 | 1) {
  const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1)
  const offset = (first.getDay() - weekStartsOn + 7) % 7
  return Array.from({ length: 42 }, (_, index) => new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1 - offset + index))
}

function wheelDeltaInPixels(event: Pick<WheelEvent, 'deltaMode' | 'deltaY'>) {
  // Chromium reports a physical mouse wheel in either pixels or lines,
  // depending on the device driver.  Accumulating raw line values makes one
  // ordinary notch too small to change the mini calendar at all.
  if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16
  if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * 320
  return event.deltaY
}

export default function CalendarSidePanel({ anchorDate, lists, tags = [], weekStartsOn = 0, hiddenListIds = new Set(), selectedListIds, selectedTagIds, onAnchorDateChange, onToggleListSelection, onToggleTagSelection, onShowAllSources }: CalendarSidePanelProps) {
  const calendarLists = lists.filter((list) => list.contentType !== 'note')
  const cells = monthCells(anchorDate, weekStartsOn)
  const wheelDelta = useRef(0)
  const allSourcesSelected = hiddenListIds.size === 0 && selectedListIds.size === 0 && selectedTagIds.size === 0
  const weekdays = [...WEEKDAYS.slice(weekStartsOn), ...WEEKDAYS.slice(0, weekStartsOn)]
  const isToday = (date: Date) => {
    const today = new Date()
    return date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()
  }

  return (
    <aside className="calendar-side-panel" aria-label="日历导航">
      <header className="calendar-side-month-header">
        <h2>{anchorDate.getFullYear()}年{anchorDate.getMonth() + 1}月</h2>
        <div>
          <button type="button" aria-label="上个月" onClick={() => onAnchorDateChange(moveMonth(anchorDate, -1))}><ChevronLeft size={14} /></button>
          <button type="button" aria-label="下个月" onClick={() => onAnchorDateChange(moveMonth(anchorDate, 1))}><ChevronRight size={14} /></button>
        </div>
      </header>
      <div className="calendar-mini-grid" role="grid" aria-label={`${anchorDate.getFullYear()}年${anchorDate.getMonth() + 1}月迷你日历`} onWheel={(event) => {
        // The mini calendar owns the wheel gesture.  Letting it bubble to the
        // continuous month stream causes the parent to immediately emit a
        // competing anchor and visually jump back to the month just left.
        event.preventDefault()
        event.stopPropagation()
        wheelDelta.current += wheelDeltaInPixels(event.nativeEvent)
        if (Math.abs(wheelDelta.current) < 40) return
        const amount = wheelDelta.current > 0 ? 1 : -1
        wheelDelta.current = 0
        onAnchorDateChange(moveMonth(anchorDate, amount))
      }}>
        {weekdays.map((weekday) => <span key={weekday} role="columnheader">{weekday}</span>)}
        {cells.map((date) => {
          const inMonth = date.getMonth() === anchorDate.getMonth()
          const active = date.getFullYear() === anchorDate.getFullYear() && date.getMonth() === anchorDate.getMonth() && date.getDate() === anchorDate.getDate()
          return <button key={date.toISOString()} type="button" role="gridcell" aria-label={`${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`} aria-selected={active} className={`${inMonth ? '' : 'outside'}${isToday(date) ? ' today' : ''}`} onClick={() => onAnchorDateChange(date)}>{date.getDate()}</button>
        })}
      </div>
      <div className="calendar-side-scroll">
        <button type="button" role="radio" aria-checked={allSourcesSelected} className="calendar-side-all" aria-label="显示全部日历" onClick={onShowAllSources}><span>所有</span><i className={allSourcesSelected ? 'checked' : ''} aria-hidden="true">{allSourcesSelected && <Check size={12} />}</i></button>
        <section aria-labelledby="calendar-side-lists">
          <h3 id="calendar-side-lists">清单</h3>
          {calendarLists.map((list) => {
            const selected = selectedListIds.has(list.id)
            return <button key={list.id} type="button" role="checkbox" aria-checked={selected} className="calendar-side-list" onClick={() => onToggleListSelection(list.id)}><ListIcon icon={list.icon} color={list.color} decorative /><span>{list.name}</span><i className={selected ? 'checked' : ''} aria-hidden="true">{selected && <Check size={13} />}</i></button>
          })}
        </section>
        {tags.length > 0 && <section aria-labelledby="calendar-side-tags">
          <h3 id="calendar-side-tags">标签</h3>
          {tags.map((tag) => {
            const selected = selectedTagIds.has(tag.id)
            return <button key={tag.id} type="button" role="checkbox" aria-checked={selected} className="calendar-side-tag" style={tag.parentTagId ? { paddingLeft: 29 } : undefined} onClick={() => onToggleTagSelection(tag.id)}><Tag size={15} /><span>{tag.name}</span><i className={selected ? 'checked' : ''} aria-hidden="true">{selected ? <Check size={13} /> : <b style={{ background: tag.color }} />}</i></button>
          })}
        </section>}
      </div>
    </aside>
  )
}
