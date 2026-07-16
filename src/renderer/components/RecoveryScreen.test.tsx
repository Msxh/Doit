import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import RecoveryScreen from './RecoveryScreen'

const restore = vi.fn()
const backupData = vi.hoisted(() => ({
  value: [{ fileName: 'protection.doIt-backup', kind: 'protection', createdAt: '2026-07-16T08:00:00.000Z', size: 1024 }]
}))

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    isLoading: false,
    data: backupData.value
  })
}))

beforeEach(() => {
  restore.mockReset()
  backupData.value = [{ fileName: 'protection.doIt-backup', kind: 'protection', createdAt: '2026-07-16T08:00:00.000Z', size: 1024 }]
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  Object.defineProperty(window, 'doit', { configurable: true, value: { backup: { list: vi.fn(), restore }, window: { close: vi.fn() } } })
})

describe('RecoveryScreen', () => {
  it('shows the IPC error when restoring a backup fails', async () => {
    restore.mockResolvedValue({ ok: false, error: { code: 'BACKUP_ERROR', message: '备份校验失败' } })
    render(<RecoveryScreen />)
    fireEvent.click(screen.getByRole('button', { name: /保护备份/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('备份校验失败')
    expect(screen.getByRole('button', { name: /保护备份/ })).not.toBeDisabled()
  })

  it('locks restore choices while the application is relaunching', async () => {
    restore.mockResolvedValue({ ok: true, data: true })
    render(<RecoveryScreen />)
    const button = screen.getByRole('button', { name: /保护备份/ })
    fireEvent.click(button)
    await waitFor(() => expect(button).toBeDisabled())
    expect(screen.getByLabelText('正在恢复')).toBeInTheDocument()
  })

  it('keeps every available backup accessible', () => {
    backupData.value = Array.from({ length: 7 }, (_, index) => ({
      fileName: `protection-${index}.doIt-backup`,
      kind: 'protection',
      createdAt: `2026-07-${String(16 - index).padStart(2, '0')}T08:00:00.000Z`,
      size: 1024
    }))
    render(<RecoveryScreen />)
    expect(screen.getAllByRole('button', { name: /保护备份/ })).toHaveLength(7)
  })
})
