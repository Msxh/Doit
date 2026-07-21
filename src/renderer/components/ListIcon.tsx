import { useState } from 'react'
import {
  BookOpen, BriefcaseBusiness, CalendarDays, Camera, Car, Clapperboard, Code2,
  Flower2, FolderKanban, Headphones, HeartPulse, House, Inbox, Library, Lightbulb,
  List, PawPrint, PersonStanding, Plane, ShoppingBag, Sparkles, UsersRound, Utensils,
  WalletCards, type LucideIcon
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
  FolderKanban,
  CalendarDays,
  WalletCards,
  Utensils,
  UsersRound,
  HeartPulse,
  Headphones,
  Library,
  Lightbulb,
  Code2,
  Camera,
  Clapperboard,
  PawPrint,
  Car,
  Flower2
}

function FluentEmoji({ assetId, emoji, size }: { assetId: string; emoji: string; size: number }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <span data-list-icon-fallback="unicode" style={{ fontSize: size }}>{emoji}</span>

  return (
    <img
      src={new URL(`../assets/fluent-emoji-flat/${assetId}.svg`, import.meta.url).href}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-list-icon-asset={assetId}
      onError={() => setFailed(true)}
    />
  )
}

export default function ListIcon({ icon, size = 17, decorative = false, className = '', color }: { icon: ListIconKey | string; size?: number; decorative?: boolean; className?: string; color?: string }) {
  const normalized = normalizeListIcon(icon, icon === 'inbox')
  const meta = LIST_ICON_META[normalized]
  const Glyph = GLYPHS[meta.glyph]
  return (
    <span
      className={`list-semantic-icon tone-${meta.tone}${meta.emoji ? ' list-semantic-emoji' : ''}${meta.assetId ? ' list-semantic-fluent' : ''}${className ? ` ${className}` : ''}`}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : meta.label}
      title={decorative ? undefined : meta.label}
      style={color ? { color } : undefined}
    >
      {meta.assetId && meta.emoji
        ? <FluentEmoji key={meta.assetId} assetId={meta.assetId} emoji={meta.emoji} size={size} />
        : meta.emoji
          ? <span style={{ fontSize: size }}>{meta.emoji}</span>
          : <Glyph size={size} strokeWidth={1.8} />}
    </span>
  )
}
