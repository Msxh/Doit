import { useEffect, useRef, useState } from 'react'
import { ArchiveRestore, Bell, DatabaseBackup, Download, Hash, Keyboard, Laptop, Moon, Palette, Plus, RotateCcw, Sun, Upload, X } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { SettingsDTO, ThemeMode } from '../../shared/types'
import { unwrap } from '../api'

interface Props {
  open: boolean
  settings?: SettingsDTO
  onClose: () => void
  onChanged: () => Promise<void>
}

export default function SettingsDialog({ open, settings, onClose, onChanged }: Props) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'appearance' | 'general' | 'backup'>('appearance')
  const [shortcut, setShortcut] = useState(settings?.globalShortcut ?? 'CommandOrControl+Shift+A')
  const [tagName, setTagName] = useState('')
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const settingsReady = Boolean(settings)
  const backups = useQuery({ queryKey: ['backups'], queryFn: async () => unwrap(await window.doit.backup.list()), enabled: open && tab === 'backup' })
  useEffect(() => { if (settings) setShortcut(settings.globalShortcut) }, [settings?.globalShortcut])
  useEffect(() => {
    if (!open || !settingsReady) return
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const frame = requestAnimationFrame(() => closeRef.current?.focus())
    return () => {
      cancelAnimationFrame(frame)
      if (trigger?.isConnected) requestAnimationFrame(() => trigger.focus())
    }
  }, [open, settingsReady])
  if (!open || !settings) return null

  const update = async (patch: Partial<SettingsDTO>) => { unwrap(await window.doit.settings.update(patch)); await onChanged() }
  const createTag = async () => { if (!tagName.trim()) return; unwrap(await window.doit.tags.create(tagName.trim())); setTagName(''); await queryClient.invalidateQueries({ queryKey: ['tags'] }) }
  const trapFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
    if (event.key !== 'Tab') return
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])') ?? [])]
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={dialogRef} className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title" onKeyDown={trapFocus}>
        <aside className="settings-nav">
          <h2 id="settings-title">设置</h2>
          <button className={tab === 'appearance' ? 'active' : ''} onClick={() => setTab('appearance')}><Palette size={17} />外观</button>
          <button className={tab === 'general' ? 'active' : ''} onClick={() => setTab('general')}><Keyboard size={17} />通用</button>
          <button className={tab === 'backup' ? 'active' : ''} onClick={() => setTab('backup')}><DatabaseBackup size={17} />备份与恢复</button>
        </aside>
        <section className="settings-content">
          <button ref={closeRef} className="modal-close" onClick={onClose} aria-label="关闭设置"><X size={18} /></button>
          {tab === 'appearance' && <Appearance settings={settings} update={update} />}
          {tab === 'general' && (
            <div className="settings-page"><header><h3>通用</h3><p>调整 Doit 在 Windows 中的行为。</p></header>
              <SettingRow icon={<Keyboard size={18} />} title="全局快速添加" description="在其他应用中也能呼出 Doit"><input value={shortcut} onChange={(event) => setShortcut(event.target.value)} onBlur={() => { if (shortcut.trim()) update({ globalShortcut: shortcut.trim() }) }} aria-label="全局快速添加快捷键" /></SettingRow>
              <SettingRow icon={<Laptop size={18} />} title="开机时启动" description="默认关闭，可随时修改"><Switch checked={settings.launchAtLogin} onChange={(checked) => update({ launchAtLogin: checked })} label="开机时启动" /></SettingRow>
              <SettingRow icon={<Bell size={18} />} title="桌面提醒" description="允许任务到期时发送 Windows 通知"><Switch checked={settings.notificationsEnabled} onChange={(checked) => update({ notificationsEnabled: checked })} label="桌面提醒" /></SettingRow>
              <div className="settings-card tag-manager"><div className="setting-copy"><span className="setting-icon"><Hash size={18} /></span><div><strong>标签</strong><p>创建扁平标签，用于任务和笔记分类。</p></div></div><div className="inline-setting-form"><input value={tagName} onChange={(event) => setTagName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') createTag() }} placeholder="新标签名称" aria-label="新标签名称" /><button onClick={createTag} disabled={!tagName.trim()} aria-label="创建标签"><Plus size={17} /></button></div></div>
            </div>
          )}
          {tab === 'backup' && (
            <div className="settings-page"><header><h3>备份与恢复</h3><p>每天自动备份，也可以导出完整数据包。</p></header>
              <div className="backup-actions"><button className="primary-button" onClick={async () => unwrap(await window.doit.backup.export())}><Download size={16} />导出完整备份</button><button className="secondary-button" onClick={async () => { if (window.confirm('导入将替换当前数据，继续吗？')) unwrap(await window.doit.backup.import()) }}><Upload size={16} />导入备份</button></div>
              <div className="backup-list"><h4>本机备份</h4>{backups.isLoading ? <div className="search-loading"><span className="spinner" />读取中</div> : backups.data?.length ? backups.data.map((backup) => <div className="backup-row" key={backup.fileName}><span className="backup-icon"><ArchiveRestore size={17} /></span><div><strong>{backup.kind === 'daily' ? '每日备份' : backup.kind === 'weekly' ? '每周备份' : '保护备份'}</strong><small>{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(backup.createdAt))} · {(backup.size / 1024 / 1024).toFixed(1)} MB</small></div><button onClick={async () => { if (window.confirm('恢复后应用将重新启动，继续吗？')) unwrap(await window.doit.backup.restore(backup.fileName)) }} aria-label={`恢复 ${backup.fileName}`}><RotateCcw size={16} /></button></div>) : <div className="backup-empty"><ArchiveRestore size={22} /><p>自动备份将在首次数据变更后生成</p></div>}</div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Appearance({ settings, update }: { settings: SettingsDTO; update: (patch: Partial<SettingsDTO>) => Promise<void> }) {
  const themes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [{ id: 'light', label: '浅色', icon: Sun }, { id: 'dark', label: '深色', icon: Moon }, { id: 'system', label: '跟随系统', icon: Laptop }]
  return <div className="settings-page"><header><h3>外观</h3><p>选择与你的工作环境一致的显示方式。</p></header><fieldset className="theme-options"><legend>主题</legend>{themes.map(({ id, label, icon: Icon }) => <button key={id} className={settings.theme === id ? 'active' : ''} onClick={() => update({ theme: id })} aria-pressed={settings.theme === id}><span className={`theme-preview theme-${id}`}><span /><i /></span><span><Icon size={16} />{label}</span></button>)}</fieldset><div className="accent-preview"><div><strong>Doit 蓝</strong><p>用于选中态、主操作和键盘焦点。</p></div><span className="accent-dot" /></div></div>
}

function SettingRow({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return <div className="settings-card"><div className="setting-copy"><span className="setting-icon">{icon}</span><div><strong>{title}</strong><p>{description}</p></div></div>{children}</div>
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button className={`switch${checked ? ' checked' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>
}
