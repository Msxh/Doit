import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import FloatingMenu from './FloatingMenu'

beforeAll(() => {
  class Observer {
    observe() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, 'ResizeObserver', { configurable: true, value: Observer })
})

describe('FloatingMenu', () => {
  it('portals a keyboard menu and restores focus on Escape', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    anchor.focus()
    const onClose = vi.fn()
    render(<FloatingMenu anchor={anchor} treeId="test" label="操作" onClose={onClose}><button role="menuitem">第一项</button><button role="menuitem">第二项</button></FloatingMenu>)
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '第一项' })).toHaveFocus())
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' })
    expect(screen.getByRole('menuitem', { name: '第二项' })).toHaveFocus()
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledWith('escape')
    await waitFor(() => expect(anchor).toHaveFocus())
    anchor.remove()
  })

  it('closes the topmost menu on Escape even when focus has moved outside it', async () => {
    const anchor = document.createElement('button')
    const outside = document.createElement('button')
    document.body.append(anchor, outside)
    const onClose = vi.fn()
    render(<FloatingMenu anchor={anchor} treeId="global-escape" label="全局关闭" onClose={onClose}><button role="menuitem">操作</button></FloatingMenu>)
    await waitFor(() => expect(screen.getByRole('menu', { name: '全局关闭' })).toHaveStyle({ visibility: 'visible' }))
    outside.focus()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledWith('escape')
    anchor.remove(); outside.remove()
  })

  it('flips and shifts away from the viewport edges', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 990, y: 730, top: 730, right: 1020, bottom: 760, left: 990, width: 30, height: 30, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 220, bottom: 300, left: 0, width: 220, height: 300, toJSON: () => ({}) } as DOMRect
    })
    render(<FloatingMenu anchor={anchor} treeId="edge" label="边缘菜单" onClose={vi.fn()}><button role="menuitem">操作</button></FloatingMenu>)
    const menu = await screen.findByRole('menu', { name: '边缘菜单' })
    await waitFor(() => expect(Number.parseFloat(menu.style.top)).toBeLessThan(730))
    expect(Number.parseFloat(menu.style.left)).toBeLessThanOrEqual(window.innerWidth - 220 - 8)
    rect.mockRestore(); anchor.remove()
  })

  it('applies measured side and alignment offsets to anchored menus', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 200, y: 100, top: 100, right: 230, bottom: 130, left: 200, width: 30, height: 30, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 164, bottom: 190, left: 0, width: 164, height: 190, toJSON: () => ({}) } as DOMRect
    })

    render(<FloatingMenu anchor={anchor} treeId="offset" placement="bottom-end" sideOffset={3} alignOffset={40} label="偏移菜单" onClose={vi.fn()}><button role="menuitem">操作</button></FloatingMenu>)
    const menu = await screen.findByRole('menu', { name: '偏移菜单' })

    await waitFor(() => expect(menu).toHaveStyle({ top: '133px', left: '106px' }))
    rect.mockRestore(); anchor.remove()
  })

  it('aligns a right-side submenu to its trigger row with a one-pixel gap', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 450, y: 217, top: 217, right: 614, bottom: 251, left: 450, width: 164, height: 34, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 202, bottom: 306, left: 0, width: 202, height: 306, toJSON: () => ({}) } as DOMRect
    })

    render(<FloatingMenu anchor={anchor} treeId="submenu-offset" placement="right-start" sideOffset={1} label="右侧子菜单" onClose={vi.fn()}><button role="menuitem">目标</button></FloatingMenu>)
    const menu = await screen.findByRole('menu', { name: '右侧子菜单' })

    await waitFor(() => expect(menu).toHaveStyle({ top: '217px', left: '615px' }))
    rect.mockRestore(); anchor.remove()
  })

  it('opens task-style pointer menus below the click point when there is space', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 120, y: 120, top: 120, right: 160, bottom: 150, left: 120, width: 40, height: 30, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 220, bottom: 300, left: 0, width: 220, height: 300, toJSON: () => ({}) } as DOMRect
    })

    render(<FloatingMenu anchor={anchor} anchorPoint={{ x: 420, y: 180 }} anchorPointPlacement="below-point" treeId="pointer-below" label="点击菜单" onClose={vi.fn()}><button role="menuitem">操作</button></FloatingMenu>)
    const menu = await screen.findByRole('menu', { name: '点击菜单' })

    await waitFor(() => expect(Number.parseFloat(menu.style.top)).toBeGreaterThan(180))
    expect(Number.parseFloat(menu.style.left)).toBe(420)
    rect.mockRestore(); anchor.remove()
  })

  it('keeps large icon pickers aligned below the icon trigger instead of opening left of it', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 160, y: 180, top: 180, right: 196, bottom: 216, left: 160, width: 36, height: 36, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 488, bottom: 520, left: 0, width: 488, height: 520, toJSON: () => ({}) } as DOMRect
    })

    render(<FloatingMenu anchor={anchor} placement="bottom-start" treeId="icon-below" label="图标面板" role="dialog" onClose={vi.fn()}><button>图标</button></FloatingMenu>)
    const menu = await screen.findByRole('dialog', { name: '图标面板' })

    await waitFor(() => expect(Number.parseFloat(menu.style.top)).toBeGreaterThan(216))
    expect(Number.parseFloat(menu.style.left)).toBe(160)
    rect.mockRestore(); anchor.remove()
  })

  it('repositions on scroll and closes when its anchor is removed', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    let top = 100
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === anchor) return { x: 100, y: top, top, right: 140, bottom: top + 30, left: 100, width: 40, height: 30, toJSON: () => ({}) } as DOMRect
      return { x: 0, y: 0, top: 0, right: 180, bottom: 160, left: 0, width: 180, height: 160, toJSON: () => ({}) } as DOMRect
    })
    const onClose = vi.fn()
    render(<FloatingMenu anchor={anchor} treeId="moving" label="移动菜单" onClose={onClose}><button role="menuitem">操作</button></FloatingMenu>)
    const menu = await screen.findByRole('menu', { name: '移动菜单' })
    const initialTop = menu.style.top
    top = 240
    fireEvent.scroll(window)
    await waitFor(() => expect(menu.style.top).not.toBe(initialTop))
    anchor.remove()
    await waitFor(() => expect(onClose).toHaveBeenCalledWith('anchor'))
    rect.mockRestore()
  })

  it('supports submenu arrows and reports Tab dismissal', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const openSubmenu = vi.fn()
    const onClose = vi.fn()
    render(<FloatingMenu anchor={anchor} treeId="tree" label="树菜单" onClose={onClose}><button role="menuitem" data-submenu-trigger="true" onClick={openSubmenu}>移动到</button></FloatingMenu>)
    const menu = screen.getByRole('menu', { name: '树菜单' })
    await waitFor(() => expect(screen.getByRole('menuitem', { name: '移动到' })).toHaveFocus())
    fireEvent.keyDown(menu, { key: 'ArrowRight' })
    expect(openSubmenu).toHaveBeenCalledOnce()
    fireEvent.keyDown(menu, { key: 'Tab' })
    expect(onClose).toHaveBeenCalledWith('tab')
    anchor.remove()
  })

  it('returns from a right-side dialog with ArrowLeft without hijacking text inputs', async () => {
    const anchor = document.createElement('button')
    document.body.append(anchor)
    const onClose = vi.fn()
    render(<FloatingMenu anchor={anchor} placement="right-start" treeId="dialog-submenu" label="子操作" role="dialog" onClose={onClose}><input aria-label="搜索" /><button>确定</button></FloatingMenu>)

    const dialog = await screen.findByRole('dialog', { name: '子操作' })
    fireEvent.keyDown(screen.getByLabelText('搜索'), { key: 'ArrowLeft' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('button', { name: '确定' }), { key: 'ArrowLeft' })
    expect(onClose).toHaveBeenCalledWith('escape')
    await waitFor(() => expect(anchor).toHaveFocus())
    expect(dialog).toBeInTheDocument()
    anchor.remove()
  })
})
