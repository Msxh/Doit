import { Plus, Trash2 } from 'lucide-react'
import type { SectionDTO } from '../../shared/types'

interface Props {
  sections: SectionDTO[]
  onCreate: (name: string) => Promise<void>
  onUpdate: (section: SectionDTO, name: string) => Promise<void>
  onRemove: (section: SectionDTO) => Promise<void>
  onReorder: (ids: string[]) => Promise<void>
}

export default function SectionManager({ sections, onCreate, onUpdate, onRemove, onReorder }: Props) {
  const move = (from: number, to: number) => {
    const ids = sections.map((section) => section.id)
    const [id] = ids.splice(from, 1)
    ids.splice(to, 0, id)
    void onReorder(ids)
  }
  return (
    <details className="section-manager">
      <summary>管理栏目</summary>
      <div>
        {sections.map((section, index) => (
          <span key={section.id}>
            <button onClick={() => { const name = window.prompt('栏目名称', section.name)?.trim(); if (name) void onUpdate(section, name) }}>{section.name}</button>
            <button disabled={index === 0} aria-label={`上移栏目：${section.name}`} onClick={() => move(index, index - 1)}>↑</button>
            <button disabled={index === sections.length - 1} aria-label={`下移栏目：${section.name}`} onClick={() => move(index, index + 1)}>↓</button>
            <button aria-label={`删除栏目：${section.name}`} onClick={() => { if (window.confirm(`删除栏目“${section.name}”？内容会移到未分组。`)) void onRemove(section) }}><Trash2 size={12} /></button>
          </span>
        ))}
        <button onClick={() => { const name = window.prompt('新栏目名称')?.trim(); if (name) void onCreate(name) }}><Plus size={14} />添加栏目</button>
      </div>
    </details>
  )
}
