import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import QuadrantRulesDialog from './QuadrantRulesDialog'

describe('QuadrantRulesDialog', () => {
  it('describes all quadrants, focuses close and handles Escape', async () => {
    const onClose = vi.fn()
    render(<QuadrantRulesDialog open onClose={onClose} />)
    expect(screen.getByRole('dialog', { name: '四象限规则' })).toBeInTheDocument()
    expect(screen.getByText('重要且紧急')).toBeInTheDocument()
    expect(screen.getByText('重要不紧急')).toBeInTheDocument()
    expect(screen.getByText('不重要但紧急')).toBeInTheDocument()
    expect(screen.getByText('不重要不紧急')).toBeInTheDocument()
    const close = screen.getByRole('button', { name: '关闭四象限规则说明' })
    await waitFor(() => expect(close).toHaveFocus())
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays unmounted while closed', () => {
    render(<QuadrantRulesDialog open={false} onClose={vi.fn()} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
