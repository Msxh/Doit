import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import FilterCreateDialog from './FilterCreateDialog'

describe('FilterCreateDialog', () => {
  it('renders in a standalone modal layer and closes from its backdrop', () => {
    const onClose = vi.fn()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<QueryClientProvider client={queryClient}><FilterCreateDialog lists={[]} tags={[]} onClose={onClose} /></QueryClientProvider>)

    const dialog = screen.getByRole('dialog', { name: '添加过滤器' })
    const layer = dialog.parentElement
    expect(layer).toHaveClass('filter-create-layer')
    expect(layer?.parentElement).toBe(document.body)

    fireEvent.mouseDown(layer!)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('opens a formatted preview from the lower-left preview control', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    render(<QueryClientProvider client={queryClient}><FilterCreateDialog lists={[]} tags={[]} onClose={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))

    expect(screen.getByRole('dialog', { name: '过滤器预览' })).toHaveTextContent('请至少设置一个条件')
    fireEvent.click(screen.getByRole('button', { name: '返回编辑' }))
    expect(screen.getByRole('dialog', { name: '添加过滤器' })).toBeInTheDocument()
  })
})
