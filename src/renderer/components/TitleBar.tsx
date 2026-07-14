import { Maximize2, Minus, Search, X } from 'lucide-react'

interface Props {
  title: string
  onSearch: () => void
}

export default function TitleBar({ title, onSearch }: Props) {
  return (
    <header className="titlebar">
      <div className="titlebar-brand" aria-label="Doit">
        <span className="brand-mark" aria-hidden="true"><span /></span>
        <span className="brand-name">Doit</span>
      </div>
      <div className="titlebar-context" aria-hidden="true">{title}</div>
      <button className="titlebar-search" onClick={onSearch} aria-label="搜索任务和笔记，快捷键 Ctrl+K">
        <Search size={16} strokeWidth={1.8} />
        <span>搜索任务和笔记</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="window-controls">
        <button onClick={window.doit.window.minimize} aria-label="最小化"><Minus size={16} /></button>
        <button onClick={window.doit.window.maximize} aria-label="最大化或还原"><Maximize2 size={14} /></button>
        <button className="window-close" onClick={window.doit.window.close} aria-label="关闭到系统托盘"><X size={17} /></button>
      </div>
    </header>
  )
}

