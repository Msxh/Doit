import { useMemo, useState } from 'react'
import {
  CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleDotDashed,
  Folder, Inbox, LayoutGrid, ListTodo, Plus, Settings, Trash2, X
} from 'lucide-react'
import type { FolderDTO, ListDTO, ViewId } from '../../shared/types'

interface Props {
  view: ViewId
  listId: string | null
  folders: FolderDTO[]
  lists: ListDTO[]
  onNavigate: (view: ViewId, listId?: string | null) => void
  onSettings: () => void
  onCreateList: (name: string) => Promise<void>
  onCreateFolder: (name: string) => Promise<void>
}

const smartItems = [
  { id: 'inbox' as const, label: '收集箱', icon: Inbox },
  { id: 'today' as const, label: '今天', icon: CircleDotDashed },
  { id: 'next7' as const, label: '最近 7 天', icon: CalendarDays },
  { id: 'all' as const, label: '全部', icon: ListTodo }
]

const featureItems = [
  { id: 'quadrant' as const, label: '四象限', icon: LayoutGrid },
  { id: 'calendar' as const, label: '日历', icon: CalendarDays }
]

export default function Sidebar(props: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [creator, setCreator] = useState<'list' | 'folder' | null>(null)
  const [name, setName] = useState('')
  const inbox = props.lists.find((list) => list.id === 'inbox')
  const customLists = props.lists.filter((list) => !list.system)
  const ungrouped = customLists.filter((list) => !list.folderId)

  const folders = useMemo(() => props.folders.map((folder) => ({ ...folder, lists: customLists.filter((list) => list.folderId === folder.id) })), [props.folders, customLists])

  const submit = async () => {
    if (!name.trim() || !creator) return
    if (creator === 'list') await props.onCreateList(name)
    else await props.onCreateFolder(name)
    setName(''); setCreator(null)
  }

  return (
    <aside className="sidebar" aria-label="主导航">
      <nav className="sidebar-scroll">
        <div className="nav-section">
          {smartItems.map(({ id, label, icon: Icon }) => (
            <NavButton key={id} active={!props.listId && props.view === id} onClick={() => props.onNavigate(id)} icon={<Icon size={18} />} label={label} count={id === 'inbox' ? inbox?.taskCount : undefined} />
          ))}
        </div>

        <div className="nav-section nav-section-spaced">
          {featureItems.map(({ id, label, icon: Icon }) => (
            <NavButton key={id} active={props.view === id} onClick={() => props.onNavigate(id)} icon={<Icon size={18} />} label={label} />
          ))}
        </div>

        <div className="sidebar-heading">
          <span>清单</span>
          <div className="sidebar-heading-actions">
            <button onClick={() => setCreator('folder')} aria-label="新建文件夹" title="新建文件夹"><Folder size={15} /></button>
            <button onClick={() => setCreator('list')} aria-label="新建清单" title="新建清单"><Plus size={16} /></button>
          </div>
        </div>

        {creator && (
          <div className="inline-creator">
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') submit(); if (event.key === 'Escape') setCreator(null) }}
              placeholder={creator === 'list' ? '清单名称' : '文件夹名称'}
              aria-label={creator === 'list' ? '清单名称' : '文件夹名称'}
            />
            <button onClick={() => setCreator(null)} aria-label="取消"><X size={15} /></button>
          </div>
        )}

        {ungrouped.map((list) => (
          <NavButton key={list.id} active={props.listId === list.id} onClick={() => props.onNavigate('all', list.id)} icon={<span className="list-color" style={{ background: list.color }} />} label={list.name} count={list.taskCount} />
        ))}

        {folders.map((folder) => (
          <div className="folder-group" key={folder.id}>
            <button className="folder-heading" onClick={() => setCollapsed((state) => ({ ...state, [folder.id]: !state[folder.id] }))} aria-expanded={!collapsed[folder.id]}>
              {collapsed[folder.id] ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
              <span>{folder.name}</span>
            </button>
            {!collapsed[folder.id] && folder.lists.map((list) => (
              <NavButton key={list.id} inset active={props.listId === list.id} onClick={() => props.onNavigate('all', list.id)} icon={<span className="list-color" style={{ background: list.color }} />} label={list.name} count={list.taskCount} />
            ))}
          </div>
        ))}

        <div className="nav-section nav-section-footer">
          <NavButton active={props.view === 'completed'} onClick={() => props.onNavigate('completed')} icon={<CheckCircle2 size={18} />} label="已完成" />
          <NavButton active={props.view === 'trash'} onClick={() => props.onNavigate('trash')} icon={<Trash2 size={18} />} label="回收站" />
        </div>
      </nav>
      <button className="sidebar-settings" onClick={props.onSettings}><Settings size={18} /><span>设置</span></button>
    </aside>
  )
}

function NavButton({ active, icon, label, count, inset, onClick }: { active: boolean; icon: React.ReactNode; label: string; count?: number; inset?: boolean; onClick: () => void }) {
  return (
    <button className={`nav-item${active ? ' active' : ''}${inset ? ' inset' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      <span className="nav-icon" aria-hidden="true">{icon}</span>
      <span className="nav-label">{label}</span>
      {count !== undefined && count > 0 && <span className="nav-count">{count}</span>}
    </button>
  )
}
