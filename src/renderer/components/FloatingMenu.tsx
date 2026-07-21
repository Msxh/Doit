import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type FloatingMenuCloseReason = 'escape' | 'action' | 'outside' | 'tab' | 'anchor'

interface Props {
  anchor: HTMLElement | null
  anchorPoint?: { x: number; y: number } | null
  anchorPointPlacement?: 'at-point' | 'below-point'
  treeId: string
  id?: string
  placement?: 'bottom-end' | 'bottom-start' | 'right-start'
  sideOffset?: number
  alignOffset?: number
  parentTreeId?: string
  matchAnchorWidth?: boolean
  className?: string
  label: string
  role?: 'menu' | 'dialog' | 'listbox'
  ariaMultiselectable?: boolean
  autoFocus?: boolean
  restoreFocus?: boolean
  onClose: (reason: FloatingMenuCloseReason) => void
  children: React.ReactNode
}

const SAFE_AREA = 8

export default function FloatingMenu({ anchor, anchorPoint = null, anchorPointPlacement = 'at-point', treeId, id, placement = 'bottom-end', sideOffset = 5, alignOffset = 0, parentTreeId, matchAnchorWidth = false, className = '', label, role = 'menu', ariaMultiselectable, autoFocus = true, restoreFocus = true, onClose, children }: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [position, setPosition] = useState({ top: SAFE_AREA, left: SAFE_AREA, maxHeight: 320, minWidth: 0, ready: false })

  useLayoutEffect(() => {
    if (!anchor?.isConnected) { onCloseRef.current('anchor'); return }
    const update = () => {
      const menu = menuRef.current
      if (!menu || !anchor.isConnected) { if (!anchor.isConnected) onCloseRef.current('anchor'); return }
      const trigger = anchorPoint
        ? { top: anchorPoint.y, right: anchorPoint.x, bottom: anchorPoint.y, left: anchorPoint.x }
        : anchor.getBoundingClientRect()
      const bounds = menu.getBoundingClientRect()
      const availableHeight = window.innerHeight - SAFE_AREA * 2
      const maxHeight = Math.max(120, availableHeight)
      let top = anchorPoint
        ? trigger.top + (anchorPointPlacement === 'below-point' ? sideOffset : 0)
        : placement === 'right-start' ? trigger.top + alignOffset : trigger.bottom + sideOffset
      let left = anchorPoint
        ? trigger.left + alignOffset
        : placement === 'right-start' ? trigger.right + sideOffset : placement === 'bottom-start' ? trigger.left + alignOffset : trigger.right - bounds.width + alignOffset
      const shouldFlipAbove = (anchorPoint ? anchorPointPlacement === 'below-point' : placement !== 'right-start') && top + Math.min(bounds.height, maxHeight) > window.innerHeight - SAFE_AREA
      if (shouldFlipAbove) top = Math.max(SAFE_AREA, trigger.top - Math.min(bounds.height, maxHeight) - sideOffset)
      if (placement === 'right-start' && left + bounds.width > window.innerWidth - SAFE_AREA) left = trigger.left - bounds.width - sideOffset
      top = Math.min(Math.max(SAFE_AREA, top), Math.max(SAFE_AREA, window.innerHeight - Math.min(bounds.height, maxHeight) - SAFE_AREA))
      left = Math.min(Math.max(SAFE_AREA, left), Math.max(SAFE_AREA, window.innerWidth - bounds.width - SAFE_AREA))
      setPosition({ top, left, maxHeight, minWidth: matchAnchorWidth && !anchorPoint ? trigger.right - trigger.left : 0, ready: true })
    }
    update()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(anchor)
    if (menuRef.current) observer?.observe(menuRef.current)
    const anchorObserver = new MutationObserver(update)
    anchorObserver.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => { observer?.disconnect(); anchorObserver.disconnect(); window.removeEventListener('resize', update); window.removeEventListener('scroll', update, true) }
  }, [alignOffset, anchor, anchorPoint, anchorPointPlacement, matchAnchorWidth, placement, sideOffset])

  useLayoutEffect(() => {
    if (!autoFocus) return
    const frame = requestAnimationFrame(() => menuItems(menuRef.current)[0]?.focus())
    return () => cancelAnimationFrame(frame)
  }, [autoFocus])

  useLayoutEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as HTMLElement
      if (target.closest(`[data-floating-tree="${treeId}"], [data-floating-parent-tree="${treeId}"]`) || anchor?.contains(target)) return
      onCloseRef.current('outside')
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [anchor, treeId])

  useLayoutEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !menuRef.current) return
      const visibleMenus = [...document.querySelectorAll<HTMLElement>('[data-floating-tree]')]
        .filter((menu) => getComputedStyle(menu).visibility !== 'hidden')
      if (visibleMenus.at(-1) !== menuRef.current) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      onCloseRef.current('escape')
      if (restoreFocus) requestAnimationFrame(() => anchor?.isConnected && anchor.focus())
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  }, [anchor, restoreFocus])

  useLayoutEffect(() => {
    if (placement !== 'right-start') return
    const returnToParent = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' || !menuRef.current || isTextEditingTarget(event.target)) return
      if (!(event.target instanceof Node) || !menuRef.current.contains(event.target)) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation()
      onCloseRef.current('escape')
      if (restoreFocus) requestAnimationFrame(() => anchor?.isConnected && anchor.focus())
    }
    window.addEventListener('keydown', returnToParent, true)
    return () => window.removeEventListener('keydown', returnToParent, true)
  }, [anchor, placement, restoreFocus])

  const close = (reason: FloatingMenuCloseReason) => {
    onCloseRef.current(reason)
    if (restoreFocus && (reason === 'escape' || reason === 'action')) requestAnimationFrame(() => anchor?.isConnected && anchor.focus())
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = menuItems(event.currentTarget)
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close('escape')
    } else if (role === 'dialog' && event.key === 'Tab' && items.length) {
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    } else if ((role === 'menu' || role === 'listbox') && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      const delta = event.key === 'ArrowDown' ? 1 : -1
      items[(index + delta + items.length) % items.length]?.focus()
    } else if ((role === 'menu' || role === 'listbox') && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault(); items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if ((role === 'menu' || role === 'listbox') && event.key === 'Tab') {
      onCloseRef.current('tab')
    } else if (role === 'listbox' && (event.key === 'Enter' || event.key === ' ')) {
      const current = document.activeElement as HTMLElement | null
      if (current?.getAttribute('role') === 'option') { event.preventDefault(); current.click() }
    } else if (role === 'menu' && event.key === 'ArrowRight') {
      const current = document.activeElement as HTMLElement | null
      if (current?.dataset.submenuTrigger === 'true') { event.preventDefault(); current.click() }
    } else if (event.key === 'ArrowLeft' && placement === 'right-start' && !isTextEditingTarget(event.target)) {
      event.preventDefault(); event.stopPropagation(); close('escape')
    }
  }

  return createPortal(
    <div
      ref={menuRef}
      id={id}
      role={role}
      aria-label={label}
      aria-multiselectable={ariaMultiselectable || undefined}
      data-floating-tree={treeId}
      data-floating-parent-tree={parentTreeId || undefined}
      className={`floating-menu ${className}`}
      style={{ position: 'fixed', top: position.top, left: position.left, minWidth: position.minWidth || undefined, maxHeight: position.maxHeight, visibility: position.ready ? 'visible' : 'hidden' }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body
  )
}

function menuItems(root: ParentNode | null): HTMLElement[] {
  if (!root) return []
  return [...root.querySelectorAll<HTMLElement>('button:not([disabled]), [role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled]), [role="menuitemcheckbox"]:not([disabled]), [role="option"]:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
}

function isTextEditingTarget(target: EventTarget | null): boolean {
  const element = target instanceof HTMLElement ? target : null
  return Boolean(element?.closest('input:not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]'))
}
