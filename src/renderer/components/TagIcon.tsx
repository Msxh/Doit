import { Tag } from 'lucide-react'
import { isCustomListIcon } from '../../shared/listIcons'
import type { TagDTO } from '../../shared/types'
import ListIcon from './ListIcon'

export default function TagIcon({ tag, size = 16, className = '' }: { tag: Pick<TagDTO, 'icon'>; size?: number; className?: string }) {
  if (isCustomListIcon(tag.icon)) return <ListIcon icon={tag.icon} decorative size={size} className={className} />
  return <Tag className={className} size={size} />
}
