import { useMemo, useState } from 'react'
import type { TagDTO } from '../../shared/types'
import SettingsSelect from './SettingsSelect'

interface Props {
  source: TagDTO
  tags: TagDTO[]
  onMerge: (target: TagDTO) => Promise<void>
  onClose: () => void
}

export default function TagMergeDialog({ source, tags, onMerge, onClose }: Props) {
  const targets = useMemo(() => tags.filter((tag) => tag.id !== source.id), [source.id, tags])
  const [targetId, setTargetId] = useState(() => targets[0]?.id ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const target = targets.find((tag) => tag.id === targetId) ?? null

  const submit = async () => {
    if (!target || saving) return
    setSaving(true)
    setError(null)
    try {
      await onMerge(target)
      onClose()
    } catch {
      setError('合并标签失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return <div className="tag-merge-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose() }}>
    <section className="tag-merge-dialog" role="dialog" aria-modal="true" aria-label="合并标签">
      <h2>合并标签</h2>
      <p>“{source.name}”关联的任务、笔记和筛选条件会迁移到目标标签。</p>
      <label>合并到<SettingsSelect className="tag-merge-select" ariaLabel="合并目标标签" value={targetId} disabled={saving || targets.length === 0} onChange={setTargetId} options={targets.map((tag) => ({ value: tag.id, label: tag.name }))} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <footer><button className="primary-button" type="button" disabled={!target || saving} onClick={() => void submit()}>{saving ? '合并中…' : '合并标签'}</button><button type="button" disabled={saving} onClick={onClose}>取消</button></footer>
    </section>
  </div>
}
