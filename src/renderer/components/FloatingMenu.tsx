import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type FloatingMenuCloseReason = 'escape' | 'action' | 'outside' | 'tab' | 'anchor'

interface Props {
  anchor: HTMLElement | null
  treeId: string
  placement?: 'bottom-end' | 'right-start'
  className?: string
  label: string
  autoFocus?: boolean
  restoreFocus?: boolean
  onClose: (reason: FloatingMenuCloseReason) => void
  children: React.ReactNode
}

const SAFE_AREA = 8

export default function FloatingMenu({ anchor, treeId, placement = 'bottom-end', className = '', label, autoFocus = true, restoreFocus = true, onClose, children }: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [position, setPosition] = useState({ top: SAFE_AREA, left: SAFE_AREA, maxHeight: 320, ready: false })

  useLayoutEffect(() => {
    if (!anchor?.isConnected) { onCloseRef.current('anchor'); return }
    const update = () => {
      const menu = menuRef.current
      if (!menu || !anchor.isConnected) { if (!anchor.isConnected) onCloseRef.current('anchor'); return }
      const trigger = anchor.getBoundingClientRect()
      const bounds = menu.getBoundingClientRect()
      const availableHeight = window.innerHeight - SAFE_AREA * 2
      const maxHeight = Math.max(120, availableHeight)
      let top = placement === 'right-start' ? trigger.top : trigger.bottom + 5
      let left = placement === 'right-start' ? trigger.right + 5 : trigger.right - bounds.width
      if (placement === 'bottom-end' && top + Math.min(bounds.height, maxHeight) > window.innerHeight - SAFE_AREA) top = Math.max(SAFE_AREA, trigger.top - Math.min(bounds.height, maxHeight) - 5)
      if (placement === 'right-start' && left + bounds.width > window.innerWidth - SAFE_AREA) left = trigger.left - bounds.width - 5
      top = Math.min(Math.max(SAFE_AREA, top), Math.max(SAFE_AREA, window.innerHeight - Math.min(bounds.height, maxHeight) - SAFE_AREA))
      left = Math.min(Math.max(SAFE_AREA, left), Math.max(SAFE_AREA, window.innerWidth - bounds.width - SAFE_AREA))
      setPosition({ top, left, maxHeight, ready: true })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(anchor)
    if (menuRef.current) observer.observe(menuRef.current)
    const anchorObserver = new MutationObserver(update)
    anchorObserver.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { observer.disconnect(); anchorObserver.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [anchor, placement])

  useLayoutEffect(() => {
    if (!autoFocus) return
    requestAnimationFrame(() => menuItems(menuRef.current)[0]?.focus())
  }, [autoFocus])

  useLayoutEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (target.closest(`[data-floating-tree="${treeId}"]`) || anchor?.contains(target)) return
      onCloseRef.current('outside')
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [anchor, treeId])

  const close = (reason: FloatingMenuCloseReason) => {
    onCloseRef.current(reason)
    if (restoreFocus && (reason === 'escape' || reason === 'action')) requestAnimationFrame(() => anchor?.isConnected && anchor.focus())
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = menuItems(event.currentTarget)
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      items[(index + delta + items.length) % items.length]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault(); items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close('escape')
    } else if (event.key === 'Tab') {
      onCloseRef.current('tab')
    } else if (event.key === 'ArrowRight') {
      const current = document.activeElement as HTMLElement | null
      if (current?.dataset.submenuTrigger === 'true') { event.preventDefault(); current.click() }
    } else if (event.key === 'ArrowLeft' && placement === 'right-start') {
      event.preventDefault(); event.stopPropagation(); close('escape')
    }
  }

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      data-floating-tree={treeId}
      className={`floating-menu ${className}`}
      style={{ position: 'fixed', top: position.top, left: position.left, maxHeight: position.maxHeight, visibility: position.ready ? 'visible' : 'hidden' }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body
  )
}

function menuItems(root: ParentNode | null): HTMLElement[] {
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled]), input[type="date"]:not([disabled])')]
}
