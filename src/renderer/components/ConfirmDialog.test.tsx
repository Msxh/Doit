import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useConfirmDialog } from './ConfirmDialog'

function Harness({ onResult = () => undefined, onParentKeyDown }: { onResult?: (value: boolean) => void; onParentKeyDown?: () => void }) {
  const confirmation = useConfirmDialog()
  const [danger, setDanger] = useState(false)
  return <div onKeyDown={onParentKeyDown}><button onClick={() => void confirmation.confirm({ title: '删除清单', message: '内容会移至回收站。', confirmLabel: '删除', tone: danger ? 'danger' : 'primary' }).then(onResult)}>打开确认</button><button onClick={() => setDanger(true)}>危险模式</button>{confirmation.dialog}</div>
}

describe('ConfirmDialog', () => {
  it('resolves true from an application-owned confirmation dialog', async () => {
    const onResult = vi.fn()
    render(<Harness onResult={onResult} />)
    fireEvent.click(screen.getByRole('button', { name: '危险模式' }))
    fireEvent.click(screen.getByRole('button', { name: '打开确认' }))
    expect(screen.getByRole('alertdialog', { name: '删除清单' })).toHaveTextContent('内容会移至回收站。')
    await waitFor(() => expect(screen.getByRole('button', { name: '取消' })).toHaveFocus())
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('resolves false on Escape and restores the trigger focus', async () => {
    const onResult = vi.fn()
    const onParentKeyDown = vi.fn()
    render(<Harness onResult={onResult} onParentKeyDown={onParentKeyDown} />)
    const trigger = screen.getByRole('button', { name: '打开确认' })
    trigger.focus()
    fireEvent.click(trigger)
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false))
    expect(onParentKeyDown).not.toHaveBeenCalled()
    await waitFor(() => expect(trigger).toHaveFocus())
  })
})
