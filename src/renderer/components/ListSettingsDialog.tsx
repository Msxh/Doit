import { useEffect, useId, useRef, useState } from 'react'
import {
  BriefcaseBusiness, Clock3, Columns3, Flag, Folder, GanttChartSquare, GraduationCap,
  ListTree, MapPin, Package, PawPrint, Plus, RotateCcw, Search, Shapes, Shuffle, Smile,
  Trophy, UserRound, UtensilsCrossed, type LucideIcon
} from 'lucide-react'
import { CUSTOM_LIST_ICON_KEYS, findListIcons, LIST_ICON_CATEGORIES, LIST_ICON_META, type CustomListIconKey, type ListIconCategoryId } from '../../shared/listIcons'
import type { CreateListInput, FolderDTO, ListContentType, ListDTO, ListViewType, SmartVisibility, UpdateListInput } from '../../shared/types'
import FloatingMenu from './FloatingMenu'
import ListIcon from './ListIcon'
import SettingsSelect from './SettingsSelect'
import ColorPalettePicker from './ColorPalettePicker'
import { trapModalKeyDown } from '../dialogFocus'

interface Props {
  open: boolean
  mode: 'create' | 'edit'
  list: ListDTO | null
  defaultFolderId?: string | null
  folders: FolderDTO[]
  saving: boolean
  error: string | null
  onClose: () => void
  onSubmit: (input: CreateListInput | UpdateListInput) => Promise<void>
  onCreateFolder?: (name: string) => Promise<FolderDTO>
}

const DEFAULT_COLOR = '#3974F6'
const COLORS = ['#FF5D5D', '#FFA12B', '#FFC928', '#D8DF31', '#35C97A', '#42A5F5', '#6976F2']
const CATEGORY_ICONS: Record<ListIconCategoryId, LucideIcon> = {
  common: Clock3,
  study: GraduationCap,
  work: BriefcaseBusiness,
  emoji: Smile,
  people: UserRound,
  nature: PawPrint,
  food: UtensilsCrossed,
  travel: MapPin,
  activity: Trophy,
  objects: Package,
  symbols: Shapes,
  flags: Flag
}

export default function ListSettingsDialog({ open, mode, list, defaultFolderId = null, folders, saving, error, onClose, onSubmit, onCreateFolder }: Props) {
  const [name, setName] = useState('')
  const [color, setColor] = useState('#3974F6')
  const [icon, setIcon] = useState<CustomListIconKey>('list')
  const [viewType, setViewType] = useState<ListViewType>('list')
  const [folderId, setFolderId] = useState<string | null>(null)
  const [contentType, setContentType] = useState<ListContentType>('task')
  const [smartVisibility, setSmartVisibility] = useState<SmartVisibility>('all')
  const [iconPickerOpen, setIconPickerOpen] = useState(false)
  const [iconQuery, setIconQuery] = useState('')
  const [iconCategory, setIconCategory] = useState<ListIconCategoryId>('common')
  const [folderCreateOpen, setFolderCreateOpen] = useState(false)
  const [folderCreateName, setFolderCreateName] = useState('')
  const [folderCreateError, setFolderCreateError] = useState<string | null>(null)
  const [folderCreating, setFolderCreating] = useState(false)
  const [createdFolder, setCreatedFolder] = useState<FolderDTO | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const iconPickerTriggerRef = useRef<HTMLButtonElement>(null)
  const iconSearchRef = useRef<HTMLInputElement>(null)
  const folderCreateNameRef = useRef<HTMLInputElement>(null)
  const iconPickerId = useId()

  useEffect(() => {
    if (!open) return
    setName(list?.name ?? '')
    setColor(list?.color ?? DEFAULT_COLOR)
    setIcon(list?.system ? 'list' : (list?.icon as CustomListIconKey | undefined) ?? 'list')
    setViewType(list?.viewType ?? 'list')
    setFolderId(list?.folderId ?? defaultFolderId)
    setContentType(list?.contentType ?? 'task')
    setSmartVisibility(list?.smartVisibility ?? 'all')
    setIconPickerOpen(false)
    setIconQuery('')
    setIconCategory('common')
    setFolderCreateOpen(false)
    setFolderCreateName('')
    setFolderCreateError(null)
    setFolderCreating(false)
    setCreatedFolder(null)
  }, [defaultFolderId, open, list])

  useEffect(() => {
    if (!open) return
    const trigger = document.activeElement as HTMLElement | null
    requestAnimationFrame(() => nameRef.current?.focus())
    return () => trigger?.focus()
  }, [open])

  useEffect(() => {
    if (!folderCreateOpen) return
    const frame = requestAnimationFrame(() => folderCreateNameRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [folderCreateOpen])

  if (!open) return null

  const chooseContentType = (next: ListContentType) => {
    setContentType(next)
    if (next !== 'task') setViewType('list')
    if (next === 'note') setSmartVisibility('all')
  }

  const toggleIconPicker = () => {
    setIconPickerOpen((current) => {
      const next = !current
      if (next) {
        setIconQuery('')
        setIconCategory('common')
        requestAnimationFrame(() => iconSearchRef.current?.focus())
      }
      return next
    })
  }

  const visibleIcons = findListIcons(iconQuery, iconCategory)
  const selectedIconCategory = LIST_ICON_CATEGORIES.find((category) => category.id === iconCategory)
  const gridTabStopIcon = visibleIcons.includes(icon) ? icon : visibleIcons[0]
  const pickRandomIcon = () => {
    const candidates = visibleIcons.filter((item) => item !== icon)
    const next = candidates[Math.floor(Math.random() * candidates.length)] ?? CUSTOM_LIST_ICON_KEYS[0]
    setIcon(next)
  }

  const selectIcon = (next: CustomListIconKey) => {
    setIcon(next)
    setIconPickerOpen(false)
    requestAnimationFrame(() => iconPickerTriggerRef.current?.focus())
  }

  const navigateCategories = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (current < 0 || !buttons.length) return
    event.preventDefault()
    const next = buttons[(current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]
    next?.focus()
    next?.click()
  }

  const navigateIconGrid = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (current < 0 || !buttons.length) return
    let next = current
    if (event.key === 'ArrowLeft') next = Math.max(0, current - 1)
    else if (event.key === 'ArrowRight') next = Math.min(buttons.length - 1, current + 1)
    else if (event.key === 'ArrowUp') next = Math.max(0, current - 9)
    else if (event.key === 'ArrowDown') next = Math.min(buttons.length - 1, current + 9)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = buttons.length - 1
    else return
    event.preventDefault()
    buttons[next]?.focus()
  }

  const closeFolderCreate = () => {
    if (folderCreating) return
    setFolderCreateOpen(false)
    setFolderCreateName('')
    setFolderCreateError(null)
  }

  const createFolder = async () => {
    const nextName = folderCreateName.trim()
    if (!nextName) {
      setFolderCreateError('文件夹名称不能为空')
      return
    }
    if (!onCreateFolder || folderCreating) return
    setFolderCreating(true)
    setFolderCreateError(null)
    try {
      const folder = await onCreateFolder(nextName)
      setCreatedFolder(folder)
      setFolderId(folder.id)
      setFolderCreateOpen(false)
      setFolderCreateName('')
    } catch {
      setFolderCreateError('创建文件夹失败，请重试')
    } finally {
      setFolderCreating(false)
    }
  }

  const submit = async () => {
    if (!name.trim() || !/^#[0-9A-Fa-f]{6}$/.test(color)) return
    const values = { name: name.trim(), folderId, color, icon, viewType, smartVisibility }
    if (mode === 'create') {
      await onSubmit({ ...values, contentType: contentType === 'note' ? 'note' : 'task' })
      return
    }
    const patch: UpdateListInput = values
    if (contentType !== 'mixed') patch.contentType = contentType
    await onSubmit(patch)
  }

  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
    if (event.key !== 'Tab') return
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  const selectableFolders = createdFolder && !folders.some((folder) => folder.id === createdFolder.id) ? [...folders, createdFolder] : folders
  const folderOptions = [
    { value: '', label: '无' },
    ...selectableFolders.map((folder) => ({ value: folder.id, label: folder.name })),
    ...(onCreateFolder ? [{ value: '__create-folder__', label: '添加文件夹', icon: <Plus size={16} />, dividerBefore: true, action: () => { setFolderCreateName(''); setFolderCreateError(null); setFolderCreateOpen(true) } }] : [])
  ]

  return (
    <div className="modal-layer list-settings-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="list-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="list-settings-title" onKeyDown={trapFocus}>
        <form className="list-settings-form" aria-busy={saving} onSubmit={(event) => { event.preventDefault(); void submit() }}>
          <h2 id="list-settings-title">{mode === 'create' ? '添加清单' : '编辑清单'}</h2>

          <div className="list-name-control">
            <div className="list-name-field">
              <button ref={iconPickerTriggerRef} type="button" disabled={saving} aria-label={`选择清单图标：${LIST_ICON_META[icon].label}`} aria-controls={iconPickerId} aria-expanded={iconPickerOpen} onClick={toggleIconPicker} title="选择清单图标"><ListIcon icon={icon} color="currentColor" decorative size={18} /></button>
              <input ref={nameRef} value={name} maxLength={500} disabled={saving} onChange={(event) => setName(event.target.value)} placeholder="名称" aria-label="清单名称" />
            </div>
            {iconPickerOpen && iconPickerTriggerRef.current && <FloatingMenu anchor={iconPickerTriggerRef.current} placement="bottom-start" treeId={`list-icon-picker-${iconPickerId}`} id={iconPickerId} className="list-icon-picker" label="清单图标" role="dialog" autoFocus={false} onClose={() => setIconPickerOpen(false)}>
              <label className="list-icon-search"><Search size={18} aria-hidden="true" /><input ref={iconSearchRef} value={iconQuery} disabled={saving} onChange={(event) => setIconQuery(event.target.value)} placeholder="搜索" aria-label="搜索清单图标" /></label>
              <div className="list-icon-category-controls">
                <div className="list-icon-category-row" role="toolbar" aria-label="图标分类" onKeyDown={navigateCategories}>
                  {LIST_ICON_CATEGORIES.map((category) => {
                    const CategoryIcon = CATEGORY_ICONS[category.id]
                    return <button key={category.id} type="button" disabled={saving} className={iconCategory === category.id ? 'active' : ''} onClick={() => setIconCategory(category.id)} aria-label={`图标分类：${category.label}`} aria-pressed={iconCategory === category.id} title={category.label}><CategoryIcon size={14} strokeWidth={1.7} aria-hidden="true" /></button>
                  })}
                </div>
              </div>
              <div className="list-icon-category-summary">
                <p className="list-icon-category-title">⌄ {iconQuery.trim() ? '搜索结果' : selectedIconCategory?.label}</p>
                <div className="list-icon-category-actions">
                  <button className="list-icon-category-action" type="button" disabled={saving || visibleIcons.length < 2} onClick={pickRandomIcon} aria-label="随机选择图标" title="随机"><Shuffle size={14} aria-hidden="true" /><span>随机</span></button>
                  <button className="list-icon-category-action" type="button" disabled={saving} onClick={() => { setIcon('list'); setIconQuery(''); setIconCategory('common') }} aria-label="重置图标" title="重置"><RotateCcw size={14} aria-hidden="true" /><span>重置</span></button>
                </div>
              </div>
              <div className="list-icon-grid" aria-label="清单图标结果" onKeyDown={navigateIconGrid}>
                {visibleIcons.map((item) => <button key={item} type="button" disabled={saving} tabIndex={gridTabStopIcon === item ? 0 : -1} className={icon === item ? 'active' : ''} onClick={() => selectIcon(item)} aria-label={LIST_ICON_META[item].label} aria-pressed={icon === item} title={LIST_ICON_META[item].label}><ListIcon icon={item} decorative size={18} /></button>)}
                {visibleIcons.length === 0 && <p>没有匹配的图标</p>}
              </div>
            </FloatingMenu>}
          </div>

          <fieldset className="list-setting-row color-setting">
            <legend>颜色</legend>
            <div className="color-options">
              <button type="button" disabled={saving} className={`default-color${color.toLowerCase() === DEFAULT_COLOR.toLowerCase() ? ' active' : ''}`} style={{ '--list-color': DEFAULT_COLOR } as React.CSSProperties} onClick={() => setColor(DEFAULT_COLOR)} aria-label="跟随主题颜色" aria-pressed={color.toLowerCase() === DEFAULT_COLOR.toLowerCase()} />
              {COLORS.map((item) => <button key={item} type="button" disabled={saving} className={color.toLowerCase() === item.toLowerCase() ? 'active' : ''} style={{ '--list-color': item } as React.CSSProperties} onClick={() => setColor(item)} aria-label={`选择颜色 ${item}`} aria-pressed={color.toLowerCase() === item.toLowerCase()} />)}
              <ColorPalettePicker color={color} onChange={setColor} disabled={saving} ariaLabel="自定义清单颜色" className="custom-color" />
            </div>
          </fieldset>

          <fieldset className="list-setting-row view-setting">
            <legend>视图</legend>
            <div className="view-options">
              <ViewButton value="list" current={viewType} onClick={setViewType} label="列表视图" icon={<ListTree size={20} />} disabled={saving} />
              <ViewButton value="board" current={viewType} onClick={setViewType} label="看板视图" icon={<Columns3 size={19} />} disabled={saving || contentType !== 'task'} />
              <ViewButton value="timeline" current={viewType} onClick={setViewType} label="时间线视图" icon={<GanttChartSquare size={19} />} disabled={saving || contentType !== 'task'} />
            </div>
          </fieldset>

          <div className="list-setting-row select-setting"><span>文件夹</span><SettingsSelect ariaLabel="文件夹" className="list-settings-select" value={folderId ?? ''} disabled={saving} options={folderOptions} onChange={(value) => setFolderId(value || null)} /></div>

          <div className="list-setting-row select-setting"><span>类型</span><SettingsSelect ariaLabel="类型" className="list-settings-select" value={contentType} disabled={saving} options={[
            ...(mode === 'edit' && list?.contentType === 'mixed' ? [{ value: 'mixed', label: '兼容混合（保留）' }] : []),
            { value: 'task', label: '任务清单' }, { value: 'note', label: '笔记清单' }
          ]} onChange={(value) => chooseContentType(value as ListContentType)} /></div>

          {contentType !== 'note' && <div className="list-setting-row select-setting"><span>在智能清单中显示</span><SettingsSelect ariaLabel="在智能清单中显示" className="list-settings-select" value={smartVisibility} disabled={saving} options={[{ value: 'all', label: '所有任务' }, { value: 'list-only', label: '仅本清单' }]} onChange={(value) => setSmartVisibility(value as SmartVisibility)} /></div>}
          {contentType === 'mixed' && <p className="compatibility-note">这是旧版兼容清单。你可以继续编辑设置，或在整理内容后改为任务/笔记清单。</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="list-settings-actions"><button type="submit" className="primary-button" disabled={saving || !name.trim()}>{saving ? '保存中…' : mode === 'create' ? '添加' : '保存'}</button><button type="button" className="secondary-button" onClick={onClose}>取消</button></div>
        </form>
        <ListPreview viewType={viewType} color={color} icon={icon} contentType={contentType} />
        {folderCreateOpen && <div role="dialog" aria-modal="true" aria-labelledby="folder-create-title" onMouseDown={(event) => event.stopPropagation()} onKeyDown={(event) => { event.stopPropagation(); if (!folderCreating) trapModalKeyDown(event, closeFolderCreate) }} style={{ position: 'absolute', zIndex: 10, left: '50%', top: '50%', width: 'min(360px, calc(100% - 64px))', transform: 'translate(-50%, -50%)', padding: '20px', border: '1px solid color-mix(in srgb, var(--border) 75%, transparent)', borderRadius: 15, background: 'var(--surface-raised)', boxShadow: '0 12px 30px rgb(15 23 42 / 20%)' }}>
          <form onSubmit={(event) => { event.preventDefault(); void createFolder() }}>
            <h3 id="folder-create-title" style={{ margin: '0 0 16px', fontSize: 17, lineHeight: 1.25 }}>添加文件夹</h3>
            <label style={{ minHeight: 38, display: 'flex', alignItems: 'center', gap: 9, padding: '0 11px', border: '1px solid var(--primary)', borderRadius: 8, color: 'var(--text-muted)', boxShadow: '0 0 0 2px color-mix(in srgb, var(--primary) 13%, transparent)' }}><Folder size={17} aria-hidden="true" /><input ref={folderCreateNameRef} value={folderCreateName} maxLength={500} disabled={folderCreating} onChange={(event) => { setFolderCreateName(event.target.value); setFolderCreateError(null) }} placeholder="名称" aria-label="文件夹名称" style={{ minWidth: 0, flex: 1, border: 0, outline: 0, background: 'transparent', color: 'var(--text)', font: 'inherit' }} /></label>
            {folderCreateError && <p role="alert" style={{ margin: '8px 0 0', color: 'var(--danger)', fontSize: 12 }}>{folderCreateError}</p>}
            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 14 }}><button type="submit" className="primary-button" disabled={folderCreating || !folderCreateName.trim()} style={{ minWidth: 108 }}>{folderCreating ? '保存中…' : '保存'}</button><button type="button" className="secondary-button" disabled={folderCreating} onClick={closeFolderCreate} style={{ minWidth: 108 }}>取消</button></div>
          </form>
        </div>}
      </div>
    </div>
  )
}

function ViewButton({ value, current, onClick, label, icon, disabled }: { value: ListViewType; current: ListViewType; onClick: (value: ListViewType) => void; label: string; icon: React.ReactNode; disabled?: boolean }) {
  return <button type="button" className={current === value ? 'active' : ''} onClick={() => onClick(value)} disabled={disabled} aria-label={label} aria-pressed={current === value}>{icon}</button>
}

function ListPreview({ viewType, color, icon, contentType }: { viewType: ListViewType; color: string; icon: CustomListIconKey; contentType: ListContentType }) {
  return (
    <div className={`list-settings-preview preview-${viewType}`} style={{ '--list-color': color } as React.CSSProperties} aria-hidden="true">
      <div className="preview-card">
        <div className="preview-card-head"><ListIcon icon={icon} color={color} decorative size={10} /><strong>{contentType === 'note' ? '笔记' : '任务'}</strong></div>
        {viewType === 'board' ? <div className="preview-columns">{[0, 1, 2].map((column) => <span key={column}>{[0, 1, 2].slice(0, 3 - column).map((row) => <i key={row} />)}</span>)}</div> : viewType === 'timeline' ? <div className="preview-timeline">{[72, 48, 84, 60].map((width, index) => <i key={index} style={{ width: `${width}%` }} />)}</div> : <div className="preview-list-layout"><div className="preview-list-pane"><b /><small /><div className="preview-lines">{[0, 1, 2, 3, 4, 5].map((item) => <i key={item} />)}</div></div><div className="preview-detail-pane"><i /><b /><b /><b /></div></div>}
      </div>
    </div>
  )
}
