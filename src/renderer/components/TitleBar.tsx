import { Maximize2, Menu, Minus, Search, X } from 'lucide-react'

interface Props {
  title: string
  onSearch: () => void
  showNavigationToggle?: boolean
  navigationOpen?: boolean
  onToggleNavigation?: () => void
  navigationButtonRef?: React.Ref<HTMLButtonElement>
  variant?: 'default' | 'immersive'
}

export default function TitleBar({ onSearch, showNavigationToggle = false, navigationOpen = false, onToggleNavigation, navigationButtonRef, variant = 'default' }: Props) {
  return (
    <>
      <header className={`titlebar${variant === 'immersive' ? ' titlebar-immersive' : ''}`}>
        <div className="titlebar-brand" aria-label="Doit">
          <span className="brand-mark" aria-hidden="true"><span /></span>
          <span className="brand-name">Doit</span>
        </div>
        <div className="titlebar-drag-space">
          {showNavigationToggle && <button ref={navigationButtonRef} className="titlebar-nav-toggle" onClick={onToggleNavigation} aria-label={navigationOpen ? '关闭任务导航' : '打开任务导航'} aria-expanded={navigationOpen}><Menu size={17} /></button>}
        </div>
        <button className="titlebar-search" onClick={onSearch} aria-label="搜索任务和清单，快捷键 Ctrl+K">
          <Search size={16} strokeWidth={1.8} />
          <span>搜索任务和清单</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="window-controls">
          <button onClick={window.doit.window.minimize} aria-label="最小化"><Minus size={16} /></button>
          <button onClick={window.doit.window.maximize} aria-label="最大化或还原"><Maximize2 size={14} /></button>
          <button className="window-close" onClick={window.doit.window.close} aria-label="关闭到系统托盘"><X size={17} /></button>
        </div>
      </header>
      {variant === 'default' && <>
        <div className="window-drag-edge window-drag-edge-left" aria-hidden="true" />
        <div className="window-drag-edge window-drag-edge-right" aria-hidden="true" />
      </>}
    </>
  )
}
