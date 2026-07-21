import { useEffect, useRef, useState } from 'react'
import { ArchiveRestore, ArrowLeft, Bell, CalendarDays, ChevronRight, Clock3, Cloud, Download, Filter, Focus, FolderOpen, Image, Info, Keyboard, Laptop, LayoutGrid, Link2, Mail, MessageCircle, Monitor, Palette, Plug, RotateCcw, Server, Settings2, SlidersHorizontal, Sun, Timer, Type, Upload, UserRound, X } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import type { AppearanceAppIcon, AppearanceSettingsDTO, FocusSettingsDTO, ProfileSettingsDTO, SettingsDTO, SettingsPatchDTO } from '../../shared/types'
import { DEFAULT_ACTIVITY_RAIL_ORDER, normalizeActivityRailOrder } from '../../shared/types'
import { APPEARANCE_BACKGROUND_PRESETS } from '../../shared/appearancePresets'
import { APPEARANCE_APP_ICON_OPTIONS, appearanceAppIconSvg } from '../../shared/appearanceAppIcon'
import { unwrap } from '../api'
import { resolveAppearanceImageTheme } from '../appearanceThemeAssets'
import ColorPalettePicker from './ColorPalettePicker'
import { useConfirmDialog } from './ConfirmDialog'
import ProfileAvatar from './ProfileAvatar'
import SettingsSelect, { SettingsMultiSelect, type SettingsSelectOption } from './SettingsSelect'

export type SettingsTab = 'profile' | 'features' | 'smartLists' | 'reminders' | 'dateTime' | 'appearance' | 'more' | 'focus' | 'backup' | 'shortcuts' | 'about'

interface Props {
  open: boolean
  settings?: SettingsDTO
  initialTab?: SettingsTab
  onClose: () => void
  onChanged: () => Promise<void>
}

interface DialogDragState {
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  dialogBounds: DOMRect
  layerBounds: DOMRect
}

export default function SettingsDialog({ open, settings, initialTab = 'appearance', onClose, onChanged }: Props) {
  const { confirm: confirmAction, dialog: confirmDialog } = useConfirmDialog()
  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const [shortcut, setShortcut] = useState(settings?.globalShortcut ?? 'CommandOrControl+Shift+A')
  const [error, setError] = useState<string | null>(null)
  const [backupBusy, setBackupBusy] = useState(false)
  const [dialogOffset, setDialogOffset] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const layerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const dragRef = useRef<DialogDragState | null>(null)
  const settingsReady = Boolean(settings)
  const backups = useQuery({ queryKey: ['backups'], queryFn: async () => unwrap(await window.doit.backup.list()), enabled: open && tab === 'backup' })
  useEffect(() => { if (open) setTab(initialTab) }, [initialTab, open])
  useEffect(() => { if (settings) setShortcut(settings.globalShortcut) }, [settings?.globalShortcut])
  useEffect(() => {
    if (open) return
    dragRef.current = null
    setDragging(false)
    setDialogOffset({ x: 0, y: 0 })
  }, [open])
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

  const update = async (patch: SettingsPatchDTO): Promise<boolean> => {
    try {
      unwrap(await window.doit.settings.update(patch))
      await onChanged()
      setError(null)
      return true
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '设置保存失败，请重试')
      return false
    }
  }
  const runBackupAction = async (label: string, action: () => Promise<unknown>) => {
    if (backupBusy) return
    setBackupBusy(true)
    try {
      await action()
      setError(null)
    } catch (reason) {
      setError(`${label}失败：${reason instanceof Error ? reason.message : '请重试'}`)
    } finally {
      setBackupBusy(false)
    }
  }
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
  const startDragging = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || event.isPrimary === false || !(event.target instanceof Element) || !event.target.closest('[data-settings-drag-handle]') || event.target.closest('button, input, select, textarea, a, [role="button"], [role="tab"], [contenteditable="true"]')) return
    const dialogBounds = dialogRef.current?.getBoundingClientRect()
    const layerBounds = layerRef.current?.getBoundingClientRect()
    if (!dialogBounds || !layerBounds) return
    dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: dialogOffset.x, offsetY: dialogOffset.y, dialogBounds, layerBounds }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDragging(true)
  }
  const drag = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current
    if (!state || state.pointerId !== event.pointerId) return
    const minX = state.layerBounds.left + 16 - state.dialogBounds.left
    const maxX = state.layerBounds.right - 16 - state.dialogBounds.right
    const minY = state.layerBounds.top + 16 - state.dialogBounds.top
    const maxY = state.layerBounds.bottom - 16 - state.dialogBounds.bottom
    const deltaX = Math.min(Math.max(event.clientX - state.startX, Math.min(minX, maxX)), Math.max(minX, maxX))
    const deltaY = Math.min(Math.max(event.clientY - state.startY, Math.min(minY, maxY)), Math.max(minY, maxY))
    setDialogOffset({ x: state.offsetX + deltaX, y: state.offsetY + deltaY })
  }
  const stopDragging = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture?.(event.pointerId)
    dragRef.current = null
    setDragging(false)
  }
  const moved = dialogOffset.x !== 0 || dialogOffset.y !== 0

  return (
    <div ref={layerRef} className="modal-layer settings-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div ref={dialogRef} className={`settings-dialog${dragging ? ' is-dragging' : ''}${moved ? ' is-positioned' : ''}`} style={moved ? { transform: `translate3d(${dialogOffset.x}px, ${dialogOffset.y}px, 0)` } : undefined} role="dialog" aria-modal="true" aria-labelledby="settings-title" onKeyDown={trapFocus} onPointerDown={startDragging} onPointerMove={drag} onPointerUp={stopDragging} onPointerCancel={stopDragging}>
        <aside className="settings-nav">
          <h2 id="settings-title" data-settings-drag-handle>设置</h2>
          <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => setTab('profile')}><UserRound size={17} />个人信息</button>
          <button type="button" className={tab === 'features' ? 'active' : ''} onClick={() => setTab('features')}><LayoutGrid size={17} />功能模块</button>
          <button type="button" className={tab === 'smartLists' ? 'active' : ''} onClick={() => setTab('smartLists')}><Filter size={17} />智能清单</button>
          <button type="button" className={tab === 'reminders' ? 'active' : ''} onClick={() => setTab('reminders')}><Bell size={17} />提醒与通知</button>
          <button type="button" className={tab === 'dateTime' ? 'active' : ''} onClick={() => setTab('dateTime')}><Clock3 size={17} />日期与时间</button>
          <button type="button" className={tab === 'appearance' ? 'active' : ''} onClick={() => setTab('appearance')}><Monitor size={17} />外观</button>
          <button type="button" className={tab === 'more' ? 'active' : ''} onClick={() => setTab('more')}><Settings2 size={17} />更多设置</button>
          <div role="separator" aria-hidden="true" style={{ height: 1, margin: '8px 12px', background: 'var(--border)' }} />
          <button type="button" className={tab === 'focus' ? 'active' : ''} onClick={() => setTab('focus')}><Timer size={17} />专注</button>
          <button type="button" className={tab === 'backup' ? 'active' : ''} onClick={() => setTab('backup')}><Plug size={17} />关联与导入</button>
          <button type="button" className={tab === 'shortcuts' ? 'active' : ''} onClick={() => setTab('shortcuts')}><Keyboard size={17} />快捷键</button>
          <div role="separator" aria-hidden="true" style={{ height: 1, margin: '8px 12px', background: 'var(--border)' }} />
          <button type="button" className={tab === 'about' ? 'active' : ''} onClick={() => setTab('about')}><Info size={17} />关于</button>
        </aside>
        <section className="settings-content">
          <header className="settings-content-header" data-settings-drag-handle>
            <button ref={closeRef} className="modal-close" onClick={onClose} aria-label="关闭设置"><X size={18} /></button>
          </header>
          <div className={`settings-scroll${tab === 'appearance' ? ' settings-scroll-appearance' : ''}`}>
            {error && <div className="settings-error" role="alert">{error}</div>}
            {tab === 'profile' && <ProfileSettings settings={settings} update={update} onError={setError} />}
            {tab === 'appearance' && <Appearance settings={settings} update={update} onError={setError} />}
            {tab === 'features' && <div className="settings-page"><header><h3>功能模块</h3><p>选择显示在主导航中的本地功能。</p></header><FeatureSettings settings={settings} update={update} /></div>}
            {tab === 'smartLists' && <div className="settings-page"><header><h3>智能清单</h3><p>分别控制智能清单与侧栏分区的显示方式。</p></header><SmartListSettings settings={settings} update={update} /></div>}
            {tab === 'reminders' && <div className="settings-page"><header><h3>提醒与通知</h3><p>设置 Windows 通知内容、声音和持续方式。</p></header>
                <SettingRow icon={<Bell size={18} />} title="桌面提醒" description="允许任务到期时发送 Windows 通知"><Switch checked={settings.notificationsEnabled} onChange={(checked) => update({ notificationsEnabled: checked })} label="桌面提醒" /></SettingRow>
                <SettingRow icon={<Bell size={18} />} title="通知声音" description="提醒和专注结束时播放声音"><Switch checked={settings.notificationSoundEnabled ?? true} onChange={(checked) => update({ notificationSoundEnabled: checked })} label="通知声音" /></SettingRow>
                <SettingRow icon={<Bell size={18} />} title="通知内容" description="控制锁屏和横幅中显示的任务信息"><SettingsSelect ariaLabel="通知内容" value={settings.notificationDetails ?? 'full'} options={[{ value: 'full', label: '标题与详情' }, { value: 'title-only', label: '仅标题' }, { value: 'private', label: '隐藏任务内容' }]} onChange={(value) => void update({ notificationDetails: value as NonNullable<SettingsDTO['notificationDetails']> })} /></SettingRow>
                <SettingRow icon={<Bell size={18} />} title="持续提醒" description="通知保持显示，直到手动关闭"><Switch checked={settings.persistentReminders ?? false} onChange={(checked) => update({ persistentReminders: checked })} label="持续提醒" /></SettingRow>
                <SettingRow icon={<Bell size={18} />} title="完成提示音" description="完成任务时播放 Doit 本地合成音"><Switch checked={settings.completionSoundEnabled ?? true} onChange={(checked) => update({ completionSoundEnabled: checked })} label="完成提示音" /></SettingRow>
                <SettingRow icon={<Bell size={18} />} title="提示音量" description={`${settings.notificationVolume ?? 50}%`}><input aria-label="提示音量" type="range" min="0" max="100" value={settings.notificationVolume ?? 50} onChange={(event) => update({ notificationVolume: Number(event.target.value) })} /></SettingRow>
              </div>}
            {tab === 'dateTime' && <div className="settings-page"><header><h3>日期与时间</h3><p>设置时间格式、周起始日和日历辅助信息。</p></header>
                <SettingRow icon={<CalendarDays size={18} />} title="时间格式" description="应用于日历、日程与提醒时间"><SettingsSelect ariaLabel="时间格式" value={settings.timeFormat ?? 'system'} options={[{ value: 'system', label: '跟随系统' }, { value: '12h', label: '12 小时制' }, { value: '24h', label: '24 小时制' }]} onChange={(value) => void update({ timeFormat: value as NonNullable<SettingsDTO['timeFormat']> })} /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="一周开始于" description="用于日历、重复规则和统计"><SettingsSelect ariaLabel="一周开始于" value={String(settings.weekStartsOn)} options={[{ value: '1', label: '周一' }, { value: '0', label: '周日' }]} onChange={(value) => void update({ weekStartsOn: Number(value) as 0 | 1 })} /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="显示农历" description="在年、月和日程视图显示农历与节气"><Switch checked={settings.showLunar ?? true} onChange={(checked) => update({ showLunar: checked })} label="显示农历" /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="显示周数" description="在日历视图左侧显示周序号"><Switch checked={settings.showWeekNumbers ?? false} onChange={(checked) => update({ showWeekNumbers: checked })} label="显示周数" /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="显示节假日调休" description="显示中国法定节假日及调休班次"><Switch checked={settings.showHolidays ?? true} onChange={(checked) => update({ showHolidays: checked })} label="显示节假日调休" /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="显示任务时区" description="在日期弹层显示任务保存的 IANA 时区"><Switch checked={settings.showTimeZone ?? false} onChange={(checked) => update({ showTimeZone: checked })} label="显示任务时区" /></SettingRow>
                <SettingRow icon={<CalendarDays size={18} />} title="智能日期识别" description="快速添加时识别日期、清单、标签与优先级"><Switch checked={settings.smartDateParsing ?? true} onChange={(checked) => update({ smartDateParsing: checked })} label="智能日期识别" /></SettingRow>
              </div>}
            {tab === 'more' && <div className="settings-page more-settings-page">
                <div className="more-language-row"><span>语言</span><span>简体中文<ChevronRight size={15} /></span></div>
                <TaskTitleRecognition settings={settings} update={update} />
                <div className="task-defaults-surface"><TaskDefaults settings={settings} update={update} /></div>
                <SettingRow icon={<Laptop size={18} />} title="开机时启动" description="默认关闭，可随时修改"><Switch checked={settings.launchAtLogin} onChange={(checked) => update({ launchAtLogin: checked })} label="开机时启动" /></SettingRow>
              </div>}
            {tab === 'shortcuts' && <div className="settings-page"><header><h3>快捷键</h3><p>设置全局快速添加并查看应用内快捷键。</p></header>
                <SettingRow icon={<Keyboard size={18} />} title="全局快速添加" description="在其他应用中也能呼出 Doit"><input value={shortcut} onChange={(event) => setShortcut(event.target.value)} onBlur={() => { if (shortcut.trim()) update({ globalShortcut: shortcut.trim() }) }} aria-label="全局快速添加快捷键" /></SettingRow>
                <div className="settings-section"><h4>应用内快捷键</h4><div className="shortcut-reference" aria-label="应用内快捷键">
                  <span><kbd>Ctrl</kbd><kbd>K</kbd><em>搜索与命令</em></span>
                  <span><kbd>N</kbd><em>聚焦快速添加</em></span>
                  <span><kbd>Ctrl</kbd><kbd>,</kbd><em>打开设置</em></span>
                  <span><kbd>Shift</kbd><kbd>F10</kbd><em>任务右键菜单</em></span>
                  <span><kbd>Esc</kbd><em>关闭当前弹层</em></span>
                </div></div>
              </div>}
            {tab === 'focus' && <FocusSettings settings={settings} update={update} />}
            {tab === 'backup' && (
              <div className="settings-page"><header><h3>关联与导入</h3><p>连接日历服务，或管理 Doit 本地备份与恢复。</p></header>
                <CalendarConnections />
                <div className="backup-actions"><button className="primary-button" disabled={backupBusy} onClick={() => void runBackupAction('导出完整备份', async () => unwrap(await window.doit.backup.export()))}><Download size={16} />导出完整备份</button><button className="secondary-button" disabled={backupBusy} onClick={() => void (async () => { if (await confirmAction({ title: '导入备份', message: '导入会替换当前本地数据。Doit 会在操作前创建保护备份。', confirmLabel: '选择并导入', tone: 'danger' })) await runBackupAction('导入备份', async () => unwrap(await window.doit.backup.import())) })()}><Upload size={16} />导入备份</button></div>
                <div className="backup-list"><h4>本机备份</h4>{backups.isLoading ? <div className="search-loading"><span className="spinner" />读取中</div> : backups.isError ? <div className="backup-empty" role="alert"><ArchiveRestore size={22} /><p>读取备份失败</p><button type="button" onClick={() => void backups.refetch()}>重试</button></div> : backups.data?.length ? backups.data.map((backup) => <div className="backup-row" key={backup.fileName}><span className="backup-icon"><ArchiveRestore size={17} /></span><div><strong>{backup.kind === 'daily' ? '每日备份' : backup.kind === 'weekly' ? '每周备份' : '保护备份'}</strong><small>{new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(backup.createdAt))} · {(backup.size / 1024 / 1024).toFixed(1)} MB</small></div><button disabled={backupBusy} onClick={() => void (async () => { if (await confirmAction({ title: '恢复备份', message: '恢复会替换当前本地数据并重新启动 Doit。是否继续？', confirmLabel: '恢复并重启', tone: 'danger' })) await runBackupAction('恢复备份', async () => unwrap(await window.doit.backup.restore(backup.fileName))) })()} aria-label={`恢复 ${backup.fileName}`}><RotateCcw size={16} /></button></div>) : <div className="backup-empty"><ArchiveRestore size={22} /><p>应用启动后会自动生成每日和每周备份</p></div>}</div>
              </div>
            )}
            {tab === 'about' && <AboutSettings />}
          </div>
        </section>
      </div>
      {confirmDialog}
    </div>
  )
}

const EMPTY_PROFILE: ProfileSettingsDTO = { nickname: '', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: null }
type ProfileDraft = Omit<ProfileSettingsDTO, 'avatarAssetId'>
type ProfileField = keyof ProfileDraft

function ProfileSettings({ settings, update, onError }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<boolean>; onError: (message: string | null) => void }) {
  const profile = settings.profile ?? EMPTY_PROFILE
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<ProfileDraft>(() => profileDraft(profile))
  const [touched, setTouched] = useState<Partial<Record<ProfileField, boolean>>>({})
  const [saving, setSaving] = useState(false)
  const [resourceBusy, setResourceBusy] = useState(false)
  const resourceBusyRef = useRef(false)
  useEffect(() => { setDraft(profileDraft(profile)); setTouched({}) }, [profile.nickname, profile.gender, profile.phone, profile.email, profile.signature])

  const validation = validateProfileDraft(draft)
  const changed = (Object.keys(draft) as ProfileField[]).some((key) => validation.value[key] !== profile[key])
  const change = <K extends ProfileField>(key: K, value: ProfileDraft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const touch = (key: ProfileField) => setTouched((current) => ({ ...current, [key]: true }))
  const reset = () => { setDraft(profileDraft(profile)); setTouched({}); onError(null) }
  const beginEditing = () => { reset(); setEditing(true) }
  const cancelEditing = () => { reset(); setEditing(false) }
  const save = async () => {
    setTouched({ nickname: true, gender: true, phone: true, email: true, signature: true })
    if (Object.keys(validation.errors).length || saving || !changed) return
    setSaving(true)
    if (await update({ profile: validation.value })) { setDraft(validation.value); setEditing(false) }
    setSaving(false)
  }
  const removeAssetQuietly = async (id: string) => { try { unwrap(await window.doit.assets.remove(id)) } catch { /* Keep the active avatar even if orphan cleanup fails. */ } }
  const runAvatarAction = async (label: string, action: () => Promise<void>) => {
    if (resourceBusyRef.current) return
    resourceBusyRef.current = true
    setResourceBusy(true)
    onError(null)
    try { await action() }
    catch (reason) { onError(`${label}失败：${reason instanceof Error ? reason.message : '请重试'}`) }
    finally { resourceBusyRef.current = false; setResourceBusy(false) }
  }
  const chooseAvatar = () => runAvatarAction('修改头像', async () => {
    const asset = unwrap(await window.doit.assets.importAvatar())
    if (!asset) return
    const previous = profile.avatarAssetId
    const applied = await update({ profile: { avatarAssetId: asset.id } })
    if (applied && previous && previous !== asset.id) await removeAssetQuietly(previous)
    if (!applied) await removeAssetQuietly(asset.id)
  })
  const restoreAvatar = () => runAvatarAction('恢复默认头像', async () => {
    const previous = profile.avatarAssetId
    if (previous && await update({ profile: { avatarAssetId: null } })) await removeAssetQuietly(previous)
  })

  if (!editing) return <div className="settings-page profile-settings-page profile-overview-page">
    <section className="profile-overview" aria-label="个人信息概览">
      <div className="profile-overview-avatar" aria-label="头像"><ProfileAvatar assetId={profile.avatarAssetId} /></div>
      <h3>{profile.nickname || '未设置昵称'}</h3>
      <p className={`profile-overview-signature${profile.signature ? '' : ' is-empty'}`}>{profile.signature || '添加一句个性签名'}</p>
      <dl className="profile-overview-details">
        {profile.phone && <div><dt>手机号</dt><dd>{maskPhone(profile.phone)}</dd></div>}
        {profile.email && <div><dt>邮箱</dt><dd>{maskEmail(profile.email)}</dd></div>}
      </dl>
      <button type="button" className="primary-button profile-edit-button" onClick={beginEditing}>修改个人信息</button>
      <small className="profile-local-note">资料仅保存在本机和你的本地备份中</small>
    </section>
  </div>

  return <div className="settings-page profile-settings-page profile-edit-page">
    <header className="profile-edit-header"><button type="button" aria-label="返回个人信息" onClick={cancelEditing}><ArrowLeft size={18} /></button><div><h3>修改个人信息</h3><p>头像会立即应用，其他资料保存后生效。</p></div></header>
    <section className="profile-avatar-editor" aria-label="头像设置">
      <div className="profile-avatar-preview" aria-label="头像预览"><ProfileAvatar assetId={profile.avatarAssetId} /></div>
      <div><strong>个人头像</strong><p>支持 PNG、JPEG、WebP、BMP，最大 10 MB</p><div className="profile-avatar-actions"><button type="button" disabled={resourceBusy} onClick={() => void chooseAvatar()}><Upload size={15} />选择图片</button>{profile.avatarAssetId && <button type="button" disabled={resourceBusy} onClick={() => void restoreAvatar()}><RotateCcw size={15} />恢复默认</button>}</div></div>
    </section>
    <section className="profile-form" aria-label="个人资料">
      <label><span>昵称</span><input aria-label="昵称" value={draft.nickname} maxLength={50} disabled={saving} onChange={(event) => change('nickname', event.target.value)} onBlur={() => touch('nickname')} placeholder="输入昵称" />{touched.nickname && validation.errors.nickname && <small role="alert">{validation.errors.nickname}</small>}</label>
      <label><span>性别</span><SettingsSelect ariaLabel="性别" value={draft.gender} options={[{ value: 'unset', label: '未设置' }, { value: 'male', label: '男' }, { value: 'female', label: '女' }, { value: 'other', label: '其他' }, { value: 'prefer-not-to-say', label: '不愿透露' }]} onChange={(value) => change('gender', value as ProfileSettingsDTO['gender'])} /></label>
      <label><span>手机号</span><input aria-label="手机号" type="tel" value={draft.phone} maxLength={32} disabled={saving} onChange={(event) => change('phone', event.target.value)} onBlur={() => touch('phone')} placeholder="可选" />{touched.phone && validation.errors.phone && <small role="alert">{validation.errors.phone}</small>}</label>
      <label><span>邮箱</span><input aria-label="邮箱" type="email" value={draft.email} maxLength={254} disabled={saving} onChange={(event) => change('email', event.target.value)} onBlur={() => touch('email')} placeholder="可选" />{touched.email && validation.errors.email && <small role="alert">{validation.errors.email}</small>}</label>
      <label className="profile-signature-field"><span>个性签名 <em>{draft.signature.length}/200</em></span><textarea aria-label="个性签名" value={draft.signature} maxLength={200} disabled={saving} onChange={(event) => change('signature', event.target.value)} onBlur={() => touch('signature')} placeholder="写下你的个性签名" />{touched.signature && validation.errors.signature && <small role="alert">{validation.errors.signature}</small>}</label>
    </section>
    <div className="profile-form-actions"><button type="button" onClick={cancelEditing} disabled={saving}>取消</button><button type="button" className="primary-button" onClick={() => void save()} disabled={saving || !changed || Object.keys(validation.errors).length > 0}>{saving ? '保存中…' : '保存'}</button></div>
  </div>
}

function maskPhone(phone: string): string {
  const digitCount = phone.match(/\d/g)?.length ?? 0
  let index = 0
  return phone.replace(/\d/g, (digit) => { index += 1; return index > 3 && index <= digitCount - 4 ? '•' : digit })
}

function maskEmail(email: string): string {
  const separator = email.lastIndexOf('@')
  if (separator <= 0) return email
  const local = email.slice(0, separator)
  const visibleLocal = local.length === 1 ? local : `${local[0]}•••${local.at(-1)}`
  return `${visibleLocal}${email.slice(separator)}`
}

function profileDraft(profile: ProfileSettingsDTO): ProfileDraft {
  return { nickname: profile.nickname, gender: profile.gender, phone: profile.phone, email: profile.email, signature: profile.signature }
}

function validateProfileDraft(draft: ProfileDraft): { value: ProfileDraft; errors: Partial<Record<ProfileField, string>> } {
  const value: ProfileDraft = { ...draft, nickname: draft.nickname.trim(), phone: draft.phone.trim(), email: draft.email.trim(), signature: draft.signature.replace(/\r\n?/g, '\n').trim() }
  const errors: Partial<Record<ProfileField, string>> = {}
  if (value.nickname.length > 50 || /[\x00-\x1f\x7f]/.test(value.nickname)) errors.nickname = '昵称最多 50 个字符，且不能包含控制字符'
  if (value.phone) {
    const digitCount = value.phone.match(/\d/g)?.length ?? 0
    if (!/^\+?[\d()\s-]+$/.test(value.phone) || digitCount < 7 || digitCount > 20) errors.phone = '请输入 7–20 位数字组成的有效手机号'
  }
  if (value.email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email) || value.email.length > 254)) errors.email = '请输入有效的邮箱地址'
  if (value.signature.length > 200 || /[\x00-\x09\x0b-\x1f\x7f]/.test(value.signature)) errors.signature = '个性签名最多 200 个字符'
  return { value, errors }
}

function Appearance({ settings, update, onError }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<boolean>; onError: (message: string | null) => void }) {
  const [section, setSection] = useState<'theme' | 'icon' | 'display'>('theme')
  const [themeBrowser, setThemeBrowser] = useState<'color' | 'image'>(() => settings.appearance?.themeSource === 'image' ? 'image' : 'color')
  const [resourceBusy, setResourceBusy] = useState(false)
  const resourceBusyRef = useRef(false)
  const storedCustomThemeColors = settings.appearance?.customThemeColors
  const [customThemeColors, setCustomThemeColors] = useState<string[]>(() => storedCustomThemeColors ?? [])
  const appearance: AppearanceSettingsDTO = settings.appearance ?? { interfaceStyle: 'classic', themeSource: 'color', colorTheme: 'blue', accentColor: '#3974F6', customThemeColors: [], appIcon: 'default', backgroundAssetId: null, backgroundPreset: null, backgroundBrightness: 100, backgroundBlur: 0, surfaceOpacity: 100, density: 'comfortable', fontFamily: 'Segoe UI Variable, Microsoft YaHei UI, sans-serif', fontAssetId: null, fontSize: 13, showListColors: true, showSidebarCounts: true, sidebarCountMode: 'all', completedTaskStyle: 'line-through' }
  const [selectedAppIcon, setSelectedAppIcon] = useState<AppearanceAppIcon>(appearance.appIcon)
  useEffect(() => { setCustomThemeColors(storedCustomThemeColors ?? []) }, [storedCustomThemeColors])
  useEffect(() => { setSelectedAppIcon(appearance.appIcon) }, [appearance.appIcon])
  // Older renderer test harnesses and a v3 preload can briefly coexist during an
  // in-place update. Keep appearance usable until the new font namespace arrives.
  const fontApi = window.doit?.fonts
  const systemFonts = useQuery({ queryKey: ['fonts', 'system'], queryFn: async () => fontApi ? unwrap(await fontApi.system()) : [], staleTime: Infinity })
  const importedFonts = useQuery({ queryKey: ['fonts', 'imported'], queryFn: async () => fontApi ? unwrap(await fontApi.imported()) : [] })
  const updateAppearance = (patch: Partial<AppearanceSettingsDTO>) => update({ appearance: patch })
  const selectAppIcon = async (appIcon: AppearanceAppIcon) => {
    const previous = selectedAppIcon
    setSelectedAppIcon(appIcon)
    if (!await updateAppearance({ appIcon })) setSelectedAppIcon(previous)
  }
  const removeAssetQuietly = async (id: string) => { try { unwrap(await window.doit.assets.remove(id)) } catch { /* A retained orphan is safer than removing an active resource. */ } }
  const runResourceAction = async (label: string, action: () => Promise<void>) => {
    if (resourceBusyRef.current) return
    resourceBusyRef.current = true
    setResourceBusy(true)
    onError(null)
    try { await action() }
    catch (reason) { onError(`${label}失败：${reason instanceof Error ? reason.message : '请重试'}`) }
    finally { resourceBusyRef.current = false; setResourceBusy(false) }
  }
  const palette = [
    ['blue', '默认', '#3974F6'],
    ['sky', '晴蓝', '#557AF4'],
    ['mint', '松石', '#36C5AA'],
    ['teal', '秘青', '#6AAEB3'],
    ['reed', '蒹葭', '#B8D6A4'],
    ['amber', '杏黄', '#F3B35E'],
    ['rose', '桃夭', '#E88491'],
    ['purple', '暮山紫', '#B69BD8'],
    ['brown', '沉香', '#AD866F'],
    ['navy', '藏蓝', '#344A79'],
    ['gray', '灰色', '#505662'],
    ['custom', '绯红', '#E95B63'],
    ['custom', '朱砂', '#D85043'],
    ['custom', '银杏', '#E0AA39'],
    ['custom', '青柠', '#93BB38'],
    ['custom', '竹青', '#4BAF7C'],
    ['custom', '霁蓝', '#3C91D6'],
    ['custom', '靛青', '#4858A8'],
    ['custom', '梅紫', '#9268BE'],
    ['custom', '葡萄', '#70428F'],
    ['custom', '藕荷', '#C37AA7'],
    ['custom', '珊瑚', '#F07F72']
  ] as const
  const sidebarCountMode = appearance.sidebarCountMode ?? (appearance.showSidebarCounts ? 'all' : 'hidden')
  const selectSidebarCountMode = (mode: NonNullable<AppearanceSettingsDTO['sidebarCountMode']>) => {
    void updateAppearance({ sidebarCountMode: mode, showSidebarCounts: mode !== 'hidden' })
  }
  const fontOptions: SettingsSelectOption[] = [
    { value: 'system:Segoe UI Variable, Microsoft YaHei UI, sans-serif', label: 'Segoe UI Variable / 微软雅黑', group: '推荐' },
    ...(systemFonts.data ?? []).map((font) => ({ value: `system:${font}`, label: font, group: '系统字体' })),
    ...(importedFonts.data ?? []).map((font) => ({ value: `asset:${font.id}`, label: font.family, group: '已导入' }))
  ]
  const selectedPreset = APPEARANCE_BACKGROUND_PRESETS.find((preset) => preset.id === appearance.backgroundPreset) ?? null
  const imageThemeActive = appearance.themeSource === 'image'
  const selectColorTheme = (colorTheme: AppearanceSettingsDTO['colorTheme'], accentColor: string) => {
    setThemeBrowser('color')
    void updateAppearance({ themeSource: 'color', colorTheme, accentColor })
  }
  const customThemeActive = !imageThemeActive && appearance.colorTheme === 'custom' && appearance.accentColor !== '#25304C' && !palette.some(([, , color]) => color === appearance.accentColor)
  const addCustomThemeColor = (value: string) => {
    const normalized = value.toUpperCase()
    const previous = customThemeColors
    const next = [normalized, ...customThemeColors.filter((color) => color.toUpperCase() !== normalized)].slice(0, 8)
    setCustomThemeColors(next)
    void updateAppearance({ themeSource: 'color', colorTheme: 'custom', accentColor: normalized, customThemeColors: next }).then((saved) => { if (!saved) setCustomThemeColors(previous) })
  }
  const removeCustomThemeColor = (value: string) => {
    const previous = customThemeColors
    const next = customThemeColors.filter((color) => color.toUpperCase() !== value.toUpperCase())
    setCustomThemeColors(next)
    void updateAppearance({ customThemeColors: next }).then((saved) => { if (!saved) setCustomThemeColors(previous) })
  }
  const selectBackgroundPreset = (id: NonNullable<AppearanceSettingsDTO['backgroundPreset']>) => void runResourceAction('应用图片主题', async () => {
    const previous = appearance.backgroundAssetId
    if (await updateAppearance({ themeSource: 'image', backgroundPreset: id, backgroundAssetId: null }) && previous) await removeAssetQuietly(previous)
  })

  return <div className="settings-page appearance-settings-page">
    <div className="appearance-tabs" role="tablist" aria-label="外观设置">
      <button type="button" role="tab" aria-selected={section === 'theme'} className={section === 'theme' ? 'active' : ''} onClick={() => setSection('theme')}>主题</button>
      <button type="button" role="tab" aria-selected={section === 'icon'} className={section === 'icon' ? 'active' : ''} onClick={() => setSection('icon')}>应用图标</button>
      <button type="button" role="tab" aria-selected={section === 'display'} className={section === 'display' ? 'active' : ''} onClick={() => setSection('display')}>显示</button>
    </div>

    {section === 'theme' ? <div className="appearance-pane" role="tabpanel" aria-label="主题">
      <div className="appearance-summary" aria-label="主题快速设置">
        <button type="button" onClick={() => updateAppearance({ interfaceStyle: appearance.interfaceStyle === 'classic' ? 'card' : 'classic' })}><span>界面样式</span><span>{appearance.interfaceStyle === 'classic' ? '扁平' : '卡片'}<ChevronRight size={16} /></span></button>
        <button type="button" onClick={() => update({ theme: settings.theme === 'system' ? 'light' : 'system' })}><span>跟随系统切换暗色主题</span><span>{settings.theme === 'system' ? '开启' : '关闭'}<ChevronRight size={16} /></span></button>
      </div>

      <div className="theme-source-tabs" role="tablist" aria-label="主题来源">
        <button type="button" role="tab" aria-selected={themeBrowser === 'color'} className={themeBrowser === 'color' ? 'active' : ''} onClick={() => { setThemeBrowser('color'); void updateAppearance({ themeSource: 'color' }) }}>颜色主题</button>
        <button type="button" role="tab" aria-selected={themeBrowser === 'image'} className={themeBrowser === 'image' ? 'active' : ''} onClick={() => setThemeBrowser('image')}>图片主题</button>
      </div>
      {themeBrowser === 'color' ? <fieldset className="color-theme-palette">
        <legend>颜色主题</legend>
        {palette.map(([name, label, color]) => { const active = !imageThemeActive && (name === 'custom' ? appearance.colorTheme === 'custom' && appearance.accentColor === color : appearance.colorTheme === name); return <button type="button" key={`${name}-${color}`} aria-label={`${label}主题`} aria-pressed={active} className={active ? 'active' : ''} onClick={() => selectColorTheme(name, color)}><span style={{ background: name === 'blue' ? '#FFFFFF' : color }} /><small>{label}</small></button> })}
        <button type="button" aria-label="暗夜主题" aria-pressed={!imageThemeActive && appearance.colorTheme === 'custom' && appearance.accentColor === '#25304C'} className={!imageThemeActive && appearance.colorTheme === 'custom' && appearance.accentColor === '#25304C' ? 'active' : ''} onClick={() => selectColorTheme('custom', '#25304C')}><span className="dark-night-preview" /><small>暗夜</small></button>
        <ColorPalettePicker color={appearance.accentColor} onChange={(color) => selectColorTheme('custom', color)} customColors={customThemeColors} onAddCustomColor={addCustomThemeColor} onRemoveCustomColor={removeCustomThemeColor} ariaLabel="自定义主题" active={customThemeActive} className="custom-theme-color theme-color-picker-trigger" menuClassName="theme-color-picker-menu" triggerContent={<><span style={{ background: 'conic-gradient(#ff5d72, #ffd24d, #50c878, #4d9bff, #9966ff, #ff5d72)' }} /><small>自定义</small></>} />
      </fieldset> : <><section className="background-theme-browser" aria-label="图像主题">{(['春节系列', '城市系列', '摄影系列'] as const).map((series) => <div key={series}><h4>{series}</h4><div className="image-theme-grid">{APPEARANCE_BACKGROUND_PRESETS.filter((preset) => preset.series === series).map((preset) => { const imageTheme = resolveAppearanceImageTheme(preset.id); const active = imageThemeActive && appearance.backgroundPreset === preset.id; return <button type="button" key={preset.id} aria-label={`${preset.label}${series === '城市系列' ? '城市' : ''}主题`} aria-pressed={active} className={active ? 'active' : ''} onClick={() => selectBackgroundPreset(preset.id)}><span style={{ backgroundImage: `url("${imageTheme?.imageUrl}")`, backgroundPosition: preset.backgroundPosition ?? 'center' }} /><small>{preset.label}</small></button> })}</div></div>)}</section>
      <section className="background-theme-browser custom-background-theme" aria-label="自定义主题"><h4>自定义主题</h4><button type="button" className="custom-background-card" aria-label="选择图片" disabled={resourceBusy} onClick={() => void runResourceAction('导入背景图片', async () => { const asset = unwrap(await window.doit.assets.importBackground()); if (!asset) return; const previous = appearance.backgroundAssetId; const applied = await updateAppearance({ themeSource: 'image', backgroundAssetId: asset.id, backgroundPreset: null }); if (applied && previous && previous !== asset.id) await removeAssetQuietly(previous); if (!applied) await removeAssetQuietly(asset.id) })}><span>+</span><small>选择图片</small></button></section>
      {imageThemeActive && <><SettingRow icon={<Image size={18} />} title="背景图片" description={selectedPreset ? `已选择${selectedPreset.label}主题` : appearance.backgroundAssetId ? '已使用本地背景' : '未设置背景'}><div className="settings-inline-actions">{(appearance.backgroundAssetId || appearance.backgroundPreset) && <button type="button" disabled={resourceBusy} onClick={() => void runResourceAction('清除背景图片', async () => { const id = appearance.backgroundAssetId; if (await updateAppearance({ themeSource: 'color', backgroundAssetId: null, backgroundPreset: null }) && id) await removeAssetQuietly(id) })}>清除</button>}</div></SettingRow>{(appearance.backgroundAssetId || appearance.backgroundPreset) && <><SettingRow icon={<Sun size={18} />} title="背景亮度" description={`${appearance.backgroundBrightness}%`}><input aria-label="背景亮度" type="range" min="0" max="100" value={appearance.backgroundBrightness} onChange={(event) => updateAppearance({ backgroundBrightness: Number(event.target.value) })} /></SettingRow><SettingRow icon={<Image size={18} />} title="背景模糊" description={`${appearance.backgroundBlur}px`}><input aria-label="背景模糊" type="range" min="0" max="40" value={appearance.backgroundBlur} onChange={(event) => updateAppearance({ backgroundBlur: Number(event.target.value) })} /></SettingRow></>}</>}</>}
      <SettingRow icon={<Palette size={18} />} title="界面透明度" description={`${appearance.surfaceOpacity}%`}><input aria-label="界面透明度" type="range" min="20" max="100" value={appearance.surfaceOpacity} onChange={(event) => updateAppearance({ surfaceOpacity: Number(event.target.value) })} /></SettingRow>
      <SettingRow icon={<Palette size={18} />} title="界面密度" description="调整列表和导航间距"><SettingsSelect ariaLabel="界面密度" value={appearance.density} options={[{ value: 'compact', label: '紧凑' }, { value: 'comfortable', label: '舒适' }, { value: 'spacious', label: '宽松' }]} onChange={(value) => void updateAppearance({ density: value as typeof appearance.density })} /></SettingRow>
    </div> : section === 'icon' ? <div className="appearance-pane" role="tabpanel" aria-label="应用图标">
      <fieldset className="app-icon-grid"><legend>应用图标</legend>{APPEARANCE_APP_ICON_OPTIONS.map(([name, label]) => <button type="button" key={name} aria-label={`${label}应用图标`} aria-pressed={selectedAppIcon === name} className={selectedAppIcon === name ? 'active' : ''} onClick={() => void selectAppIcon(name)}><span className="app-icon-preview"><img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(appearanceAppIconSvg(name))}`} alt="" draggable={false} /></span><small>{label}</small></button>)}</fieldset>
    </div> : <div className="appearance-pane" role="tabpanel" aria-label="显示">
      <SettingRow icon={<Type size={18} />} title="字体" description="系统字体或仅在 Doit 中使用的导入字体"><SettingsSelect ariaLabel="字体" value={appearance.fontAssetId ? `asset:${appearance.fontAssetId}` : `system:${appearance.fontFamily}`} options={fontOptions} onChange={(nextValue) => { const separator = nextValue.indexOf(':'); const kind = nextValue.slice(0, separator); const value = nextValue.slice(separator + 1); const font = importedFonts.data?.find((item) => item.id === value); void updateAppearance(kind === 'asset' && font ? { fontFamily: font.family, fontAssetId: font.id } : { fontFamily: value, fontAssetId: null }) }} /></SettingRow>
      <div className="settings-inline-actions font-resource-actions"><button type="button" className="secondary-button" disabled={!fontApi || resourceBusy} onClick={() => void runResourceAction('导入字体', async () => { if (!fontApi) return; const font = unwrap(await fontApi.import()); if (!font) return; const applied = await updateAppearance({ fontFamily: font.family, fontAssetId: font.id }); if (!applied) await removeAssetQuietly(font.id); await importedFonts.refetch() })}><Upload size={15} />导入 TTF/OTF</button>{appearance.fontAssetId && <button type="button" className="secondary-button danger" disabled={!fontApi || resourceBusy} onClick={() => void runResourceAction('删除字体', async () => { if (!fontApi) return; const id = appearance.fontAssetId!; if (await updateAppearance({ fontFamily: 'Segoe UI Variable, Microsoft YaHei UI, sans-serif', fontAssetId: null })) { await removeAssetQuietly(id); await importedFonts.refetch() } })}>删除当前字体</button>}</div>

      <fieldset className="appearance-choice-group display-option-grid font-size-options">
        <legend>字体大小</legend>
        {([['正常', 13], ['大', 15], ['超大', 17]] as const).map(([label, size]) => <button type="button" key={label} aria-label={`字号${label}`} aria-pressed={appearance.fontSize === size} className={appearance.fontSize === size ? 'active' : ''} onClick={() => updateAppearance({ fontSize: size })}><span className="font-size-preview" style={{ fontSize: size }}>Aa</span><strong>{label}</strong></button>)}
      </fieldset>

      <SettingRow icon={<Palette size={18} />} title="清单颜色" description="在侧边栏显示各清单的颜色"><Switch checked={appearance.showListColors} onChange={(checked) => updateAppearance({ showListColors: checked })} label="显示清单颜色" /></SettingRow>

      <fieldset className="appearance-choice-group display-option-grid sidebar-count-options">
        <legend>侧边栏数量</legend>
        {([['all', '显示（所有）', '12'], ['tasks', '显示（隐藏笔记）', '8'], ['hidden', '隐藏（所有）', '—']] as const).map(([mode, label, sample]) => <button type="button" key={mode} aria-label={`侧边栏数量${label}`} aria-pressed={sidebarCountMode === mode} className={sidebarCountMode === mode ? 'active' : ''} onClick={() => selectSidebarCountMode(mode)}><span className="sidebar-count-preview"><i /><em>{sample}</em></span><strong>{label}</strong></button>)}
      </fieldset>

      <SettingRow icon={<Palette size={18} />} title="完成样式" description="控制已完成任务的表现"><SettingsSelect ariaLabel="完成样式" value={appearance.completedTaskStyle} options={[{ value: 'line-through', label: '删除线' }, { value: 'fade', label: '淡化' }, { value: 'plain', label: '保持原样' }]} onChange={(value) => void updateAppearance({ completedTaskStyle: value as typeof appearance.completedTaskStyle })} /></SettingRow>
              </div>}
  </div>
}

function CalendarConnections() {
  const groups = [
    { title: '推荐', items: [
      { title: '微信', icon: <MessageCircle size={21} />, tone: 'wechat' },
      { title: 'Google 日历', icon: <CalendarDays size={21} />, tone: 'google' },
      { title: 'Notion', icon: <span className="calendar-connection-letter">N</span>, tone: 'notion' }
    ] },
    { title: '日历', items: [
      { title: 'Google 日历', icon: <CalendarDays size={21} />, tone: 'google' },
      { title: 'Outlook 日历', icon: <Mail size={21} />, tone: 'outlook' },
      { title: 'Exchange 日历', icon: <Mail size={21} />, tone: 'exchange' },
      { title: 'iCloud 日历', icon: <Cloud size={21} />, tone: 'icloud' },
      { title: '企业微信日历', icon: <MessageCircle size={21} />, tone: 'wechat' },
      { title: '钉钉日历', icon: <MessageCircle size={21} />, tone: 'dingtalk' },
      { title: '飞书日历', icon: <MessageCircle size={21} />, tone: 'lark' },
      { title: 'CalDAV', icon: <Server size={21} />, tone: 'caldav' },
      { title: '节假日', icon: <CalendarDays size={21} />, tone: 'holiday' },
      { title: 'URL', icon: <Link2 size={21} />, tone: 'url', description: '支持添加 iCal (.ics) 格式的 URL 订阅日历' }
    ] },
    { title: '关联', items: [
      { title: 'Google 日历', icon: <CalendarDays size={21} />, tone: 'google' },
      { title: 'Notion', icon: <span className="calendar-connection-letter">N</span>, tone: 'notion' }
    ] },
    { title: '其他', items: [
      { title: '订阅 Doit', icon: <Link2 size={21} />, tone: 'url', description: '将 Doit 订阅到 Google、Outlook 等应用显示' },
      { title: '邮件创建任务', icon: <Mail size={21} />, tone: 'outlook', description: '发送邮件即可在 Doit 中创建任务' }
    ] }
  ] as const
  return <section className="calendar-connections" aria-labelledby="calendar-connections-title">
    <div className="calendar-connections-heading"><h4 id="calendar-connections-title">关联服务</h4><p>服务目录与滴答一致；连接授权和同步服务尚未在当前本地版本中启用。</p></div>
    {groups.map((group) => <section className="calendar-connection-group" key={group.title} aria-labelledby={`calendar-connection-group-${group.title}`}>
      <h5 id={`calendar-connection-group-${group.title}`}>{group.title}</h5>
      <div className="calendar-connection-grid">
        {group.items.map((integration) => <div className="calendar-connection-card" key={integration.title} aria-label={`${group.title}：${integration.title}连接暂不可用`} aria-disabled="true">
          <span className={`calendar-connection-icon ${integration.tone}`} aria-hidden="true">{integration.icon}</span><span><strong>{integration.title}</strong>{'description' in integration && integration.description && <small>{integration.description}</small>}</span>
        </div>)}
      </div>
    </section>)}
  </section>
}

function TaskDefaults({ settings, update }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<unknown> }) {
  const listApi = window.doit?.lists
  const tagApi = window.doit?.tags
  const lists = useQuery({ queryKey: ['settings', 'task-default-lists'], queryFn: async () => listApi ? unwrap(await listApi.all()) : { folders: [], lists: [], smartCounts: { inbox: 0, today: 0, tomorrow: 0, next7: 0, all: 0, completed: 0, abandoned: 0, trash: 0 } } })
  const tags = useQuery({ queryKey: ['settings', 'task-default-tags'], queryFn: async () => tagApi ? unwrap(await tagApi.all()) : [] })
  const timedReminder = settings.defaultTimedReminderMinutes ?? settings.defaultReminderMinutes
  const allDayReminder = settings.defaultAllDayReminderMinutes ?? settings.defaultReminderMinutes
  const listOptions: SettingsSelectOption[] = [{ value: 'inbox', label: '收集箱' }, ...(lists.data?.lists.filter((list) => list.id !== 'inbox' && list.contentType !== 'note').map((list) => ({ value: list.id, label: list.name })) ?? [])]
  const tagOptions: SettingsSelectOption[] = (tags.data ?? []).map((tag) => ({ value: tag.id, label: tag.name }))
  return <div className="settings-section"><h4>任务默认值</h4>
    <SettingRow icon={<FolderOpen size={18} />} title="默认清单" description="从非清单页面添加任务时使用"><SettingsSelect ariaLabel="默认清单" value={settings.defaultListId || 'inbox'} options={listOptions} onChange={(value) => void update({ defaultListId: value })} /></SettingRow>
    <SettingRow icon={<CalendarDays size={18} />} title="默认日期" description="新任务未指定日期时使用"><SettingsSelect ariaLabel="默认日期" value={settings.defaultDate ?? 'none'} options={[{ value: 'none', label: '无日期' }, { value: 'today', label: '今天' }, { value: 'tomorrow', label: '明天' }]} onChange={(value) => void update({ defaultDate: value as NonNullable<SettingsDTO['defaultDate']> })} /></SettingRow>
    <SettingRow icon={<CalendarDays size={18} />} title="默认持续时间" description="只有开始时间、没有结束时间时使用"><input aria-label="默认持续时间" type="number" min="1" max="10080" value={settings.defaultDurationMinutes ?? ''} placeholder="分钟" onChange={(event) => update({ defaultDurationMinutes: event.target.value ? Number(event.target.value) : null })} /></SettingRow>
    <SettingRow icon={<Palette size={18} />} title="默认优先级" description="新任务的初始优先级"><SettingsSelect ariaLabel="默认优先级" value={settings.defaultPriority ?? 'none'} options={[{ value: 'none', label: '无' }, { value: 'low', label: '低' }, { value: 'medium', label: '中' }, { value: 'high', label: '高' }]} onChange={(value) => void update({ defaultPriority: value as NonNullable<SettingsDTO['defaultPriority']> })} /></SettingRow>
    <SettingRow icon={<Bell size={18} />} title="定时任务默认提醒" description="相对结束时间，留空表示无提醒"><input aria-label="定时任务默认提醒" type="number" value={timedReminder ?? ''} placeholder="分钟" onChange={(event) => update({ defaultTimedReminderMinutes: event.target.value ? Number(event.target.value) : null, defaultReminderMinutes: null })} /></SettingRow>
    <SettingRow icon={<Bell size={18} />} title="全天任务默认提醒" description="相对全天任务结束时间，留空表示无提醒"><input aria-label="全天任务默认提醒" type="number" value={allDayReminder ?? ''} placeholder="分钟" onChange={(event) => update({ defaultAllDayReminderMinutes: event.target.value ? Number(event.target.value) : null, defaultReminderMinutes: null })} /></SettingRow>
    <SettingRow icon={<FolderOpen size={18} />} title="默认标签" description="从下拉菜单勾选多个标签"><SettingsMultiSelect ariaLabel="默认标签" values={settings.defaultTagIds ?? []} options={tagOptions} onChange={(values) => void update({ defaultTagIds: values })} /></SettingRow>
    <SettingRow icon={<FolderOpen size={18} />} title="新任务位置" description="控制任务在手动排序中的初始位置"><SettingsSelect ariaLabel="新任务位置" value={settings.defaultTaskPosition ?? 'bottom'} options={[{ value: 'top', label: '列表顶部' }, { value: 'bottom', label: '列表底部' }]} onChange={(value) => void update({ defaultTaskPosition: value as NonNullable<SettingsDTO['defaultTaskPosition']> })} /></SettingRow>
  </div>
}

function AboutSettings() {
  const version = useQuery({ queryKey: ['app-version'], queryFn: async () => unwrap(await window.doit.app.version()), staleTime: Infinity })
  return <div className="settings-page about-settings-page">
    <header><h3>关于</h3><p>Doit 是一个以本地数据为先的任务与专注应用。</p></header>
    <section className="about-app-summary" aria-label="应用版本">
      <span className="about-app-icon"><Info size={22} /></span>
      <div><strong>Doit</strong><small>{version.isLoading ? '正在读取版本' : version.data ? `版本 ${version.data}` : '版本信息暂不可用'}</small></div>
    </section>
    <section className="about-data-note"><FolderOpen size={18} /><div><strong>本地数据</strong><p>任务、清单、专注记录和备份默认保存在这台设备上。</p></div></section>
  </div>
}

function TaskTitleRecognition({ settings, update }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<unknown> }) {
  return <section className="settings-section task-title-recognition" aria-label="智能识别">
    <h4>智能识别</h4>
    <div className="task-title-recognition-card">
      <RecognitionSetting title="日期识别" description="添加任务时，识别日期和时间信息并自动设置提醒。" checked={settings.smartDateParsing ?? true} onChange={(checked) => update({ smartDateParsing: checked })} label="日期识别"><RecognitionCheckbox checked={settings.smartDateRemoveText ?? true} onChange={(checked) => update({ smartDateRemoveText: checked })} label="移除文本中的日期" /></RecognitionSetting>
      <RecognitionSetting title="标签识别" description="添加任务时，你可以选择在任务标题中保留或移除标签文本。"><RecognitionCheckbox checked={settings.smartTagRemoveText ?? true} onChange={(checked) => update({ smartTagRemoveText: checked })} label="移除任务标题中的标签" /></RecognitionSetting>
      <RecognitionSetting title="网址解析" description="当任务标题为网址时，将识别为网页标题以便查看。" checked={settings.smartUrlParsing ?? true} onChange={(checked) => update({ smartUrlParsing: checked })} label="网址解析" />
    </div>
  </section>
}

function RecognitionSetting({ title, description, checked, onChange, label, children }: { title: string; description: string; checked?: boolean; onChange?: (checked: boolean) => Promise<unknown>; label?: string; children?: React.ReactNode }) {
  return <div className="recognition-setting"><div><strong>{title}</strong><p>{description}</p>{children}</div>{onChange && <Switch checked={checked ?? true} onChange={onChange} label={label ?? title} />}</div>
}

function RecognitionCheckbox({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => Promise<unknown>; label: string }) {
  return <button type="button" className={`recognition-checkbox${checked ? ' checked' : ''}`} role="checkbox" aria-checked={checked} aria-label={label} onClick={() => void onChange(!checked)}><span>{checked ? '✓' : ''}</span>{label}</button>
}

function FeatureSettings({ settings, update }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<unknown> }) {
  const features = settings.features ?? { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: [...DEFAULT_ACTIVITY_RAIL_ORDER] }
  const order = normalizeActivityRailOrder(features.order)
  const defaultOrder = order.every((item, index) => item === DEFAULT_ACTIVITY_RAIL_ORDER[index])
  return <div className="settings-section feature-settings-list"><section className="feature-order-reset"><div><strong>主导航排序</strong><p>在左侧功能栏直接拖动图标调整顺序。</p></div><button type="button" className="secondary-button" disabled={defaultOrder} onClick={() => void update({ features: { order: [...DEFAULT_ACTIVITY_RAIL_ORDER] } })}><RotateCcw size={15} />恢复默认排序</button></section>{([['calendar', '日历'], ['quadrant', '四象限'], ['focus', '专注'], ['habits', '习惯'], ['search', '搜索']] as const).map(([key, label]) => <SettingRow key={key} icon={<SlidersHorizontal size={18} />} title={label} description="在主导航中显示"><Switch checked={features[key]} onChange={(checked) => update({ features: { [key]: checked } })} label={label} /></SettingRow>)}</div>
}

function SmartListSettings({ settings, update }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<unknown> }) {
  const smartLists = settings.smartLists ?? { inbox: 'show', today: 'show', tomorrow: 'hide', next7: 'show', all: 'hide', completed: 'show', abandoned: 'nonempty', trash: 'show' }
  const sidebarSections = settings.sidebarSections ?? { tags: true, filters: true }
  const visibilityOptions: SettingsSelectOption[] = [{ value: 'show', label: '显示' }, { value: 'hide', label: '隐藏' }, { value: 'nonempty', label: '有内容时显示' }]
  const sectionOptions: SettingsSelectOption[] = [{ value: 'show', label: '显示' }, { value: 'hide', label: '隐藏' }]
  return <div className="settings-section smart-list-settings-list"><div className="smart-list-grid">{(Object.entries({ inbox: '收集箱', today: '今天', tomorrow: '明天', next7: '最近7天', all: '全部', completed: '已完成', abandoned: '不会做', trash: '回收站' }) as Array<[keyof typeof smartLists, string]>).map(([key, label]) => { const value = smartLists[key]; const mode = value === true ? 'show' : value === false ? 'hide' : value; return <label key={key}><span>{label}</span><SettingsSelect ariaLabel={`${label}显示方式`} value={mode} options={visibilityOptions} onChange={(next) => void update({ smartLists: { [key]: next as 'show' | 'hide' | 'nonempty' } })} /></label> })}<label><span>标签</span><SettingsSelect ariaLabel="标签区域显示方式" value={sidebarSections.tags ? 'show' : 'hide'} options={sectionOptions} onChange={(value) => void update({ sidebarSections: { tags: value === 'show' } })} /></label><label><span>过滤器</span><SettingsSelect ariaLabel="过滤器区域显示方式" value={sidebarSections.filters ? 'show' : 'hide'} options={sectionOptions} onChange={(value) => void update({ sidebarSections: { filters: value === 'show' } })} /></label></div></div>
}

function FocusSettings({ settings, update }: { settings: SettingsDTO; update: (patch: SettingsPatchDTO) => Promise<unknown> }) {
  const focus: FocusSettingsDTO = settings.focus ?? { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakEvery: 4, autoStartBreak: false, autoStartFocus: false, notificationSound: true, whiteNoise: 'none', whiteNoiseVolume: 35, commonFocusPresets: [] }
  const change = (patch: Partial<FocusSettingsDTO>) => update({ focus: patch })
  const whiteNoiseOptions: SettingsSelectOption[] = [{ value: 'none', label: '关闭' }, { value: 'white', label: '白噪声' }, { value: 'pink', label: '粉红噪声' }, { value: 'brown', label: '棕色噪声' }, { value: 'rain', label: '雨声' }, { value: 'cafe', label: '咖啡馆' }, { value: 'water', label: '流水' }]
  return <div className="settings-page"><header><h3>专注</h3><p>设置番茄轮次、休息和白噪声。</p></header>{([['focusMinutes', '专注时长', 1, 180], ['shortBreakMinutes', '短休息', 1, 60], ['longBreakMinutes', '长休息', 1, 120], ['longBreakEvery', '长休息轮次', 1, 12]] as const).map(([key, label, min, max]) => <SettingRow key={key} icon={<Focus size={18} />} title={label} description={key === 'longBreakEvery' ? `每 ${focus[key]} 轮` : `${focus[key]} 分钟`}><input type="number" min={min} max={max} value={focus[key]} onChange={(event) => change({ [key]: Number(event.target.value) })} /></SettingRow>)}<SettingRow icon={<Focus size={18} />} title="自动开始休息" description="专注轮结束后直接进入休息"><Switch checked={focus.autoStartBreak} onChange={(checked) => change({ autoStartBreak: checked })} label="自动开始休息" /></SettingRow><SettingRow icon={<Focus size={18} />} title="自动开始下一轮" description="休息结束后直接开始专注"><Switch checked={focus.autoStartFocus} onChange={(checked) => change({ autoStartFocus: checked })} label="自动开始下一轮" /></SettingRow><SettingRow icon={<Bell size={18} />} title="专注声音" description="本轮结束时提示"><Switch checked={focus.notificationSound} onChange={(checked) => change({ notificationSound: checked })} label="专注声音" /></SettingRow><SettingRow icon={<Focus size={18} />} title="白噪声" description="专注运行时在本地生成"><SettingsSelect ariaLabel="白噪声" value={focus.whiteNoise} options={whiteNoiseOptions} onChange={(value) => void change({ whiteNoise: value as typeof focus.whiteNoise })} /></SettingRow><SettingRow icon={<Focus size={18} />} title="白噪声音量" description={`${focus.whiteNoiseVolume}%`}><input type="range" min="0" max="100" value={focus.whiteNoiseVolume} onChange={(event) => change({ whiteNoiseVolume: Number(event.target.value) })} /></SettingRow></div>
}

function SettingRow({ icon, title, description, children }: { icon: React.ReactNode; title: string; description: string; children: React.ReactNode }) {
  return <div className="settings-card"><div className="setting-copy"><span className="setting-icon">{icon}</span><div><strong>{title}</strong><p>{description}</p></div></div>{children}</div>
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return <button className={`switch${checked ? ' checked' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}><span /></button>
}
