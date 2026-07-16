import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { trapModalKeyDown } from './dialogFocus'

describe('modal keyboard focus', () => {
  it('wraps Tab in both directions and handles Escape', () => {
    const close = vi.fn()
    render(<div role="dialog" aria-label="测试弹窗" onKeyDown={(event) => trapModalKeyDown(event, close)}><button>第一项</button><button>末项</button></div>)
    const dialog = screen.getByRole('dialog', { name: '测试弹窗' })
    const first = screen.getByRole('button', { name: '第一项' })
    const last = screen.getByRole('button', { name: '末项' })
    last.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(first).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(close).toHaveBeenCalledOnce()
  })
})
