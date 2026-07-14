import {
  BookOpen, BriefcaseBusiness, FolderKanban, House, Inbox, List, PersonStanding,
  Plane, ShoppingBag, Sparkles, type LucideIcon
} from 'lucide-react'
import { LIST_ICON_META, normalizeListIcon, type ListIconGlyph, type ListIconKey } from '../../shared/listIcons'

const GLYPHS: Record<ListIconGlyph, LucideIcon> = {
  List,
  Inbox,
  BriefcaseBusiness,
  House,
  BookOpen,
  PersonStanding,
  Sparkles,
  ShoppingBag,
  Plane,
  FolderKanban
}

export default function ListIcon({ icon, size = 17, decorative = false, className = '' }: { icon: ListIconKey | string; size?: number; decorative?: boolean; className?: string }) {
  const normalized = normalizeListIcon(icon, icon === 'inbox')
  const meta = LIST_ICON_META[normalized]
  const Glyph = GLYPHS[meta.glyph]
  return (
    <span
      className={`list-semantic-icon tone-${meta.tone}${className ? ` ${className}` : ''}`}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : meta.label}
      title={decorative ? undefined : meta.label}
    >
      <Glyph size={size} strokeWidth={1.8} />
    </span>
  )
}
