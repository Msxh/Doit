import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { SectionDTO } from '../../shared/types'
import { useConfirmDialog } from './ConfirmDialog'

interface Props {
  sections: SectionDTO[]
  onCreate: (name: string) => Promise<void>
  onUpdate: (section: SectionDTO, name: string) => Promise<void>
  onRemove: (section: SectionDTO) => Promise<void>
  onReorder: (ids: string[]) => Promise<void>
}

export default function SectionManager({ sections, onCreate, onUpdate, onRemove, onReorder }: Props) {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const managerRef = useRef<HTMLDetailsElement>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const move = (from: number, to: number) => {
    const ids = sections.map((section) => section.id)
    const [id] = ids.splice(from, 1)
    ids.splice(to, 0, id)
    void onReorder(ids)
  }

  const cancelEdit = () => { setEditingId(null); setCreating(false); setDraft(''); setError('') }
  const commitUpdate = async (section: SectionDTO) => {
    const name = draft.trim()
    if (!name || name === section.name) { cancelEdit(); return }
    setEditingId(null); setBusy(true); setError('')
    try { await onUpdate(section, name); setDraft('') }
    catch { setEditingId(section.id); setDraft(name); setError('重命名栏目失败，请重试') }
    finally { setBusy(false) }
  }
  const commitCreate = async () => {
    const name = draft.trim()
    if (!name) { cancelEdit(); return }
    setCreating(false); setBusy(true); setError('')
    try { await onCreate(name); setDraft('') }
    catch { setCreating(true); setDraft(name); setError('添加栏目失败，请重试') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      const manager = managerRef.current
      if (manager?.open && event.target instanceof Node && !manager.contains(event.target)) manager.open = false
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [])

  return <>
    <details ref={managerRef} className="section-manager">
      <summary>管理栏目</summary>
      <div>
        {sections.map((section, index) => (
          <span key={section.id}>
            {editingId === section.id ? <input autoFocus aria-label={`编辑栏目：${section.name}`} value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)} onBlur={() => void commitUpdate(section)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void commitUpdate(section) } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelEdit() } }} /> : <button disabled={busy} onClick={() => { setEditingId(section.id); setCreating(false); setDraft(section.name); setError('') }}>{section.name}</button>}
            <button disabled={busy || index === 0} aria-label={`上移栏目：${section.name}`} onClick={() => move(index, index - 1)}>↑</button>
            <button disabled={busy || index === sections.length - 1} aria-label={`下移栏目：${section.name}`} onClick={() => move(index, index + 1)}>↓</button>
            <button disabled={busy} aria-label={`删除栏目：${section.name}`} onClick={() => void (async () => { if (await confirmAction({ title: '删除栏目', message: `删除“${section.name}”后，其中内容会移到未分组。`, confirmLabel: '删除', tone: 'danger' })) await onRemove(section) })()}><Trash2 size={12} /></button>
          </span>
        ))}
        {creating ? <span className="section-create-row"><Plus size={14} /><input autoFocus aria-label="新栏目名称" value={draft} disabled={busy} onChange={(event) => setDraft(event.target.value)} onBlur={() => void commitCreate()} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void commitCreate() } else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelEdit() } }} /></span> : <button disabled={busy} onClick={() => { setCreating(true); setEditingId(null); setDraft(''); setError('') }}><Plus size={14} />添加栏目</button>}
        {error && <p className="section-manager-error" role="alert">{error}</p>}
      </div>
    </details>
    {confirmDialog}
  </>
}
