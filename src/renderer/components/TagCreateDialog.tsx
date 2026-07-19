import { useEffect, useRef, useState } from 'react'
import { Tag, X } from 'lucide-react'
import type { TagDTO } from '../../shared/types'
import ColorPalettePicker, { PRIMARY_COLORS } from './ColorPalettePicker'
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
  const icon = tag?.icon ?? null
  const [parentTagId, setParentTagId] = useState(tag?.parentTagId ?? initialParentTagId ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const parentTags = tags.filter((candidate) => !candidate.parentTagId && candidate.id !== tag?.id)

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
      const input = { name: nextName, color, icon, parentTagId: parentTagId || null }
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
    <form className="tag-create-dialog" style={{ width: 'min(370px, calc(100vw - 48px))', padding: '20px 22px 17px' }} role="dialog" aria-modal="true" aria-labelledby="tag-create-title" onSubmit={submit} onKeyDown={(event) => { if (event.key === 'Escape' && !saving) { event.preventDefault(); onClose() } }}>
      <button className="tag-create-close" type="button" aria-label={editing ? '取消编辑标签' : '取消添加标签'} disabled={saving} onClick={onClose}><X size={16} /></button>
      <h2 id="tag-create-title">{editing ? '编辑标签' : '添加标签'}</h2>
      <div className="tag-create-name"><span className="tag-create-fixed-icon" aria-hidden="true"><Tag size={19} strokeWidth={1.7} /></span><input ref={nameRef} value={name} onChange={(event) => { setName(event.target.value); setError(null) }} aria-label="标签名称" placeholder="名称" disabled={saving} /></div>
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
