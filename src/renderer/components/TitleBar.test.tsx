import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TitleBar from './TitleBar'

describe('TitleBar', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'doit', { configurable: true, value: { window: { minimize: vi.fn(), maximize: vi.fn(), close: vi.fn() } } })
  })

  it('keeps interactive controls outside the drag surface', () => {
    const onSearch = vi.fn()
    const onToggleNavigation = vi.fn()
    const { rerender } = render(<TitleBar title="任务" onSearch={onSearch} showNavigationToggle navigationOpen={false} onToggleNavigation={onToggleNavigation} />)
    fireEvent.click(screen.getByRole('button', { name: /搜索任务/ }))
    fireEvent.click(screen.getByRole('button', { name: '打开任务导航' }))
    fireEvent.click(screen.getByRole('button', { name: '最小化' }))
    fireEvent.click(screen.getByRole('button', { name: '最大化或还原' }))
    fireEvent.click(screen.getByRole('button', { name: '关闭到系统托盘' }))
    expect(onSearch).toHaveBeenCalledOnce()
    expect(onToggleNavigation).toHaveBeenCalledOnce()
    expect(window.doit.window.minimize).toHaveBeenCalledOnce()
    expect(window.doit.window.maximize).toHaveBeenCalledOnce()
    expect(window.doit.window.close).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: /搜索任务/ })).toHaveClass('titlebar-search')
    rerender(<TitleBar title="任务" onSearch={onSearch} showNavigationToggle navigationOpen onToggleNavigation={onToggleNavigation} />)
    expect(screen.getByRole('button', { name: '关闭任务导航' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('marks the immersive variant for the quadrant workspace', () => {
    const { container } = render(<TitleBar title="四象限" variant="immersive" onSearch={vi.fn()} />)
    expect(container.querySelector('.titlebar')).toHaveClass('titlebar-immersive')
  })

  it('uses the TickTick identity in the frameless shell', () => {
    const { container } = render(<TitleBar title="任务" onSearch={vi.fn()} />)
    expect(screen.getByLabelText('Doit')).toBeInTheDocument()
    expect(container.querySelectorAll('.window-drag-edge')).toHaveLength(2)
  })
})
