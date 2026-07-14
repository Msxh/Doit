import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleDotDashed,
  Folder, ListTodo, MoreHorizontal, Plus, Trash2, X
} from 'lucide-react'
import type { FolderDTO, ListDTO, ViewId } from '../../shared/types'
import ListIcon from './ListIcon'

interface Props {
  view: ViewId
  listId: string | null
  folders: FolderDTO[]
  lists: ListDTO[]
  onNavigate: (view: ViewId, listId?: string | null) => void
  onAddList: () => void
  onEditList: (list: ListDTO) => void
  onRemoveList: (list: ListDTO) => void
  onCreateFolder: (name: string) => Promise<void>
}

const smartItems = [
  { id: 'today' as const, label: '今天', icon: CircleDotDashed },
  { id: 'next7' as const, label: '最近 7 天', icon: CalendarDays },
]

export default function Sidebar(props: Props) {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [name, setName] = useState('')
  const [menuId, setMenuId] = useState<string | null>(null)
  const menuTriggers = useRef<Record<string, HTMLButtonElement | null>>({})
  const inbox = props.lists.find((list) => list.id === 'inbox')
  const customLists = props.lists.filter((list) => !list.system)
  const ungrouped = customLists.filter((list) => !list.folderId)
  const folders = useMemo(() => props.folders.map((folder) => ({ ...folder, lists: customLists.filter((list) => list.folderId === folder.id) })), [props.folders, customLists])

  useEffect(() => {
    if (!menuId) return
    const closeOutside = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest('[data-list-menu]')) setMenuId(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [menuId])

  const submitFolder = async () => {
    if (!name.trim()) return
    await props.onCreateFolder(name.trim())
    setName('')
    setCreatingFolder(false)
  }

  const closeMenu = (id: string, restoreFocus = false) => {
    setMenuId(null)
    if (restoreFocus) requestAnimationFrame(() => menuTriggers.current[id]?.focus())
  }

  return (
    <aside className="sidebar" aria-label="任务导航">
      <nav className="sidebar-scroll">
        <div className="nav-section">
          {smartItems.map(({ id, label, icon: Icon }) => (
            <NavButton key={id} active={!props.listId && props.view === id} onClick={() => props.onNavigate(id)} icon={<Icon size={18} />} label={label} />
          ))}
          <NavButton active={!props.listId && props.view === 'inbox'} onClick={() => props.onNavigate('inbox')} icon={<ListIcon icon="inbox" decorative />} label="收集箱" count={inbox?.itemCount} />
          <NavButton active={props.view === 'all' && !props.listId} onClick={() => props.onNavigate('all')} icon={<ListTodo size={18} />} label="任务" />
        </div>

        <div className="sidebar-heading">
          <span>清单</span>
          <div className="sidebar-heading-actions">
            <button onClick={() => setCreatingFolder(true)} aria-label="新建文件夹" title="新建文件夹"><Folder size={15} /></button>
            <button onClick={props.onAddList} aria-label="新建清单" title="新建清单"><Plus size={16} /></button>
          </div>
        </div>

        {creatingFolder && (
          <div className="inline-creator">
            <input autoFocus value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void submitFolder(); if (event.key === 'Escape') setCreatingFolder(false) }} placeholder="文件夹名称" aria-label="文件夹名称" />
            <button onClick={() => setCreatingFolder(false)} aria-label="取消"><X size={15} /></button>
          </div>
        )}

        {ungrouped.map((list) => (
          <ListNavRow key={list.id} list={list} active={props.listId === list.id} menuOpen={menuId === list.id} triggerRef={(node) => { menuTriggers.current[list.id] = node }} onNavigate={() => props.onNavigate('all', list.id)} onToggleMenu={() => setMenuId((current) => current === list.id ? null : list.id)} onCloseMenu={(restore) => closeMenu(list.id, restore)} onEdit={() => { closeMenu(list.id); props.onEditList(list) }} onRemove={() => { closeMenu(list.id); props.onRemoveList(list) }} />
        ))}

        {folders.map((folder) => (
          <div className="folder-group" key={folder.id}>
            <button className="folder-heading" onClick={() => setCollapsed((state) => ({ ...state, [folder.id]: !state[folder.id] }))} aria-expanded={!collapsed[folder.id]}>
              {collapsed[folder.id] ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
              <span>{folder.name}</span>
            </button>
            {!collapsed[folder.id] && folder.lists.map((list) => (
              <ListNavRow key={list.id} inset list={list} active={props.listId === list.id} menuOpen={menuId === list.id} triggerRef={(node) => { menuTriggers.current[list.id] = node }} onNavigate={() => props.onNavigate('all', list.id)} onToggleMenu={() => setMenuId((current) => current === list.id ? null : list.id)} onCloseMenu={(restore) => closeMenu(list.id, restore)} onEdit={() => { closeMenu(list.id); props.onEditList(list) }} onRemove={() => { closeMenu(list.id); props.onRemoveList(list) }} />
            ))}
          </div>
        ))}

      </nav>
      <nav className="sidebar-footer" aria-label="任务归档">
        <NavButton active={props.view === 'completed'} onClick={() => props.onNavigate('completed')} icon={<CheckCircle2 size={18} />} label="已完成" />
        <NavButton active={props.view === 'trash'} onClick={() => props.onNavigate('trash')} icon={<Trash2 size={18} />} label="回收站" />
      </nav>
    </aside>
  )
}

function ListNavRow({ list, active, inset, menuOpen, triggerRef, onNavigate, onToggleMenu, onCloseMenu, onEdit, onRemove }: {
  list: ListDTO
  active: boolean
  inset?: boolean
  menuOpen: boolean
  triggerRef: (node: HTMLButtonElement | null) => void
  onNavigate: () => void
  onToggleMenu: () => void
  onCloseMenu: (restoreFocus: boolean) => void
  onEdit: () => void
  onRemove: () => void
}) {
  const menuId = `list-menu-${list.id}`
  return (
    <div className={`list-nav-row${active ? ' active' : ''}${inset ? ' inset' : ''}`} data-list-menu>
      <button className="list-nav-main" onClick={onNavigate} aria-current={active ? 'page' : undefined}>
        <ListIcon icon={list.icon} decorative />
        <span className="nav-label">{list.name}</span>
        {list.itemCount > 0 && <span className="nav-count">{list.itemCount}</span>}
      </button>
      <button ref={triggerRef} className="list-more" onClick={onToggleMenu} aria-label={`管理清单：${list.name}`} aria-haspopup="menu" aria-expanded={menuOpen} aria-controls={menuOpen ? menuId : undefined}><MoreHorizontal size={16} /></button>
      {menuOpen && (
        <div id={menuId} className="list-menu" role="menu" onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onCloseMenu(true) } }}>
          <button role="menuitem" autoFocus onClick={onEdit}>编辑清单</button>
          <button role="menuitem" className="danger" onClick={onRemove}>删除清单</button>
        </div>
      )}
    </div>
  )
}

function NavButton({ active, icon, label, count, onClick }: { active: boolean; icon: React.ReactNode; label: string; count?: number; onClick: () => void }) {
  return (
    <button className={`nav-item${active ? ' active' : ''}`} onClick={onClick} aria-current={active ? 'page' : undefined}>
      <span className="nav-icon" aria-hidden="true">{icon}</span>
      <span className="nav-label">{label}</span>
      {count !== undefined && count > 0 && <span className="nav-count">{count}</span>}
    </button>
  )
}
