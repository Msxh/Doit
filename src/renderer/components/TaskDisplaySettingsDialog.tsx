import { useEffect, useRef } from 'react'
import { Check, X } from 'lucide-react'
import type { DateDisplayMode, TaskDetailStyle } from '../../shared/types'
import { trapModalKeyDown } from '../dialogFocus'
import SettingsSelect from './SettingsSelect'

interface Props {
  open: boolean
  dateDisplayMode: DateDisplayMode
  taskDetailStyle: TaskDetailStyle
  onDateDisplayModeChange: (value: DateDisplayMode) => void
  onTaskDetailStyleChange: (value: TaskDetailStyle) => void
  onClose: () => void
}

export default function TaskDisplaySettingsDialog({ open, dateDisplayMode, taskDetailStyle, onDateDisplayModeChange, onTaskDetailStyleChange, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const returnFocusRef = useRef<HTMLElement | null>(null)
  useEffect(() => {
    if (!open) return
    returnFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const timer = requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>('button, [role="combobox"]')?.focus())
    return () => {
      cancelAnimationFrame(timer)
      const source = returnFocusRef.current
      requestAnimationFrame(() => source?.isConnected && source.focus())
    }
  }, [open])
  if (!open) return null

  return <div className="task-display-settings-layer">
    <button type="button" className="modal-scrim" tabIndex={-1} aria-label="关闭显示设置" onClick={onClose} />
    <div ref={dialogRef} className="task-display-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="task-display-settings-title" onKeyDown={(event) => trapModalKeyDown(event, onClose)}>
      <header><h2 id="task-display-settings-title">显示设置</h2><button type="button" aria-label="关闭" onClick={onClose}><X size={18} /></button></header>
      <div className="task-display-date-row"><span>日期显示为</span><SettingsSelect ariaLabel="日期显示为" value={dateDisplayMode} options={[{ value: 'task-time', label: '任务时间' }, { value: 'countdown', label: '倒数日' }]} onChange={(value) => onDateDisplayModeChange(value as DateDisplayMode)} /></div>
      <section className="task-detail-style-settings" aria-labelledby="task-detail-style-title">
        <div><h3 id="task-detail-style-title">任务详情样式</h3><p>选择任务时，任务详情将根据你的选择显示。</p></div>
        <div className="task-detail-style-options">
          <button type="button" className={taskDetailStyle === 'sidebar' ? 'active' : ''} aria-pressed={taskDetailStyle === 'sidebar'} onClick={() => onTaskDetailStyleChange('sidebar')}>
            <span className="detail-style-preview sidebar-preview"><i /><i /><i /></span><span>侧边栏</span>{taskDetailStyle === 'sidebar' && <Check size={14} />}
          </button>
          <button type="button" className={taskDetailStyle === 'modal' ? 'active' : ''} aria-pressed={taskDetailStyle === 'modal'} onClick={() => onTaskDetailStyleChange('modal')}>
            <span className="detail-style-preview modal-preview"><i /><i /><i /></span><span>弹窗</span>{taskDetailStyle === 'modal' && <Check size={14} />}
          </button>
        </div>
      </section>
    </div>
  </div>
}
