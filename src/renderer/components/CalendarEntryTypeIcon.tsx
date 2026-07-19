import { ListTodo, Repeat2, Timer } from 'lucide-react'

type CalendarEntryKind = 'task' | 'habit' | 'focus'

interface CalendarEntryTypeIconProps {
  kind: CalendarEntryKind
  size?: number
}

export default function CalendarEntryTypeIcon({ kind, size = 13 }: CalendarEntryTypeIconProps) {
  if (kind === 'task') return <ListTodo className="calendar-entry-type-icon calendar-entry-type-icon-task" size={size} strokeWidth={1.9} aria-hidden="true" />
  if (kind === 'habit') return <Repeat2 className="calendar-entry-type-icon calendar-entry-type-icon-habit" size={size} strokeWidth={1.9} aria-hidden="true" />
  return <Timer className="calendar-entry-type-icon calendar-entry-type-icon-focus" size={size} strokeWidth={1.9} aria-hidden="true" />
}
