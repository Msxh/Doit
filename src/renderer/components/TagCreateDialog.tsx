import { useEffect, useId, useRef, useState } from 'react'
import { RotateCcw, Search, Shuffle, Tag, X } from 'lucide-react'
import { CUSTOM_LIST_ICON_KEYS, findListIcons, LIST_ICON_CATEGORIES, LIST_ICON_META, type CustomListIconKey, type ListIconCategoryId } from '../../shared/listIcons'
import type { TagDTO } from '../../shared/types'
import ColorPalettePicker, { PRIMARY_COLORS } from './ColorPalettePicker'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import SettingsSelect from './SettingsSelect'

export interface TagCreateInput {
  name: string
  color: string
  icon: string | null
  parentTagId: string | null
}

interface Props {
  tags: TagDTO[]
  onCreate?: (input: TagCreateInput) => Promise<void>
  tag?: TagDTO
  initialParentTagId?: string | null
  onUpdate?: (tag: TagDTO, input: TagCreateInput) => Promise<void>
  onClose: () => void
}

const colors = [
  ['无颜色', '#A8ABB1'],
  ['珊瑚红', PRIMARY_COLORS[0]],
  ['橙色', PRIMARY_COLORS[1]],
  ['黄色', PRIMARY_COLORS[2]],
  ['青柠', PRIMARY_COLORS[3]],
  ['绿色', PRIMARY_COLORS[4]],
  ['天蓝', PRIMARY_COLORS[5]],
  ['靛蓝', PRIMARY_COLORS[6]]
] as const

export default function TagCreateDialog({ tags, onCreate, tag, initialParentTagId = null, onUpdate, onClose }: Props) {
  const editing = Boolean(tag)
  const [name, setName] = useState(tag?.name ?? '')
  const [color, setColor] = useState<string>(tag?.color ?? '#F28D94')
  const [icon, setIcon] = useState<CustomListIconKey | ''>((tag?.icon && CUSTOM_LIST_ICON_KEYS.includes(tag.icon as CustomListIconKey)) ? tag.icon as CustomListIconKey : '')
  const [parentTagId, setParentTagId] = useState(tag?.parentTagId ?? initialParentTagId ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [iconPickerOpen, setIconPickerOpen] = useState(false)
  const [iconQuery, setIconQuery] = useState('')
  const [iconCategory, setIconCategory] = useState<ListIconCategoryId>('all')
  const nameRef = useRef<HTMLInputElement>(null)
  const iconTriggerRef = useRef<HTMLButtonElement>(null)
  const iconSearchRef = useRef<HTMLInputElement>(null)
  const iconPickerId = useId()
  const parentTags = tags.filter((candidate) => !candidate.parentTagId && candidate.id !== tag?.id)
  const visibleIcons = findListIcons(iconQuery, iconCategory)
  const selectedIconCategory = LIST_ICON_CATEGORIES.find((category) => category.id === iconCategory)

  useEffect(() => {
    const frame = requestAnimationFrame(() => nameRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const nextName = name.trim()
    if (!nextName || saving) return
    setSaving(true)
    setError(null)
    try {
      const input = { name: nextName, color, icon: icon || null, parentTagId: parentTagId || null }
      if (tag && onUpdate) await onUpdate(tag, input)
      else if (onCreate) await onCreate(input)
      else throw new Error('标签保存不可用')
      onClose()
    } catch {
      setError(editing ? '保存标签失败，请重试' : '添加标签失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return <div className="tag-create-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <form className="tag-create-dialog" style={{ width: 'min(360px, calc(100vw - 48px))', padding: '23px 20px 17px' }} role="dialog" aria-modal="true" aria-labelledby="tag-create-title" onSubmit={submit} onKeyDown={(event) => { if (event.key === 'Escape' && !saving) { event.preventDefault(); onClose() } }}>
      <button className="tag-create-close" type="button" aria-label={editing ? '取消编辑标签' : '取消添加标签'} disabled={saving} onClick={onClose}><X size={16} /></button>
      <h2 id="tag-create-title">{editing ? '编辑标签' : '添加标签'}</h2>
      <div className="tag-create-name"><button ref={iconTriggerRef} type="button" className="tag-create-icon-trigger" disabled={saving} aria-label="选择标签图标" aria-expanded={iconPickerOpen} aria-controls={iconPickerId} onClick={() => { setIconPickerOpen((open) => { const next = !open; if (next) { setIconQuery(''); setIconCategory('all'); requestAnimationFrame(() => iconSearchRef.current?.focus()) } return next }) }}>{icon ? <ListIcon icon={icon} decorative size={20} /> : <Tag size={19} strokeWidth={1.7} aria-hidden="true" />}</button><input ref={nameRef} value={name} onChange={(event) => { setName(event.target.value); setError(null) }} aria-label="标签名称" placeholder="名称" disabled={saving} /></div>
      {iconPickerOpen && iconTriggerRef.current && <FloatingMenu anchor={iconTriggerRef.current} placement="bottom-start" treeId={`tag-icon-picker-${iconPickerId}`} id={iconPickerId} className="list-icon-picker tag-icon-picker" label="标签图标" role="dialog" autoFocus={false} onClose={() => setIconPickerOpen(false)}>
        <label className="list-icon-search"><Search size={18} aria-hidden="true" /><input ref={iconSearchRef} value={iconQuery} disabled={saving} onChange={(event) => setIconQuery(event.target.value)} placeholder="搜索" aria-label="搜索标签图标" /></label>
        <div className="list-icon-category-row" role="toolbar" aria-label="标签图标分类">
          {LIST_ICON_CATEGORIES.map((category) => <button key={category.id} type="button" disabled={saving} className={iconCategory === category.id ? 'active' : ''} onClick={() => setIconCategory(category.id)} aria-label={`图标分类：${category.label}`} aria-pressed={iconCategory === category.id} title={category.label}><span aria-hidden="true">{category.symbol}</span></button>)}
          <span className="list-icon-category-divider" aria-hidden="true" />
          <button className="list-icon-category-action" type="button" disabled={saving || visibleIcons.length === 0} onClick={() => { const candidates = visibleIcons.filter((candidate) => candidate !== icon); setIcon(candidates[Math.floor(Math.random() * candidates.length)] ?? CUSTOM_LIST_ICON_KEYS[0]) }} aria-label="随机选择标签图标" title="随机"><Shuffle size={16} /><span>随机</span></button>
          <button className="list-icon-category-action" type="button" disabled={saving} onClick={() => { setIcon(''); setIconQuery(''); setIconCategory('all') }} aria-label="重置标签图标" title="重置"><RotateCcw size={16} /><span>重置</span></button>
        </div>
        {iconCategory !== 'all' && <p className="list-icon-category-title">⌄ {selectedIconCategory?.label}</p>}
        <div className="list-icon-grid" aria-label="标签图标结果"><button type="button" className={!icon ? 'active' : ''} disabled={saving} onClick={() => { setIcon(''); setIconPickerOpen(false) }} aria-label="默认标签图标" aria-pressed={!icon}><Tag size={22} /></button>{visibleIcons.map((item) => <button key={item} type="button" disabled={saving} className={icon === item ? 'active' : ''} onClick={() => { setIcon(item); setIconPickerOpen(false) }} aria-label={LIST_ICON_META[item].label} aria-pressed={icon === item} title={LIST_ICON_META[item].label}><ListIcon icon={item} color={color} decorative size={22} /></button>)}{visibleIcons.length === 0 && <p>没有匹配的图标</p>}</div>
      </FloatingMenu>}
      <div className="tag-create-setting">
        <span>颜色</span>
        <div className="tag-create-colors" role="radiogroup" aria-label="标签颜色">
          {colors.map(([label, value], index) => <button key={value} type="button" role="radio" aria-checked={color === value} aria-label={`颜色：${label}`} className={`tag-create-color${color === value ? ' selected' : ''}${index === 0 ? ' neutral' : ''}`} style={{ '--tag-create-color': value } as React.CSSProperties} disabled={saving} onClick={() => setColor(value)}><i /></button>)}
          <ColorPalettePicker color={color} onChange={setColor} disabled={saving} ariaLabel="标签颜色" className="tag-create-color-picker" />
        </div>
      </div>
      <div className="tag-create-setting tag-create-parent"><span>上级标签</span><SettingsSelect ariaLabel="上级标签" className="tag-create-select" value={parentTagId} disabled={saving} options={[{ value: '', label: '无' }, ...parentTags.map((parent) => ({ value: parent.id, label: parent.name }))]} onChange={setParentTagId} /></div>
      {error && <p className="tag-create-error" role="alert">{error}</p>}
      <footer><button type="submit" className="tag-create-save" disabled={saving || !name.trim()} aria-label="保存标签">{saving ? '保存中…' : '保存'}</button><button type="button" className="tag-create-cancel" disabled={saving} onClick={onClose}>取消</button></footer>
    </form>
  </div>
}
