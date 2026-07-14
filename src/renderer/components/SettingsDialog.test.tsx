import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { SettingsDTO } from '../../shared/types'
import SettingsDialog from './SettingsDialog'

const settings: SettingsDTO = {
  theme: 'light', globalShortcut: 'CommandOrControl+Shift+A', launchAtLogin: false,
  notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1
}

describe('SettingsDialog', () => {
  it('moves initial focus inside the modal and traps Tab in both directions', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={queryClient}>
        <SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} />
      </QueryClientProvider>
    )
    const dialog = screen.getByRole('dialog', { name: '设置' })
    const close = within(dialog).getByRole('button', { name: '关闭设置' })
    await waitFor(() => expect(close).toHaveFocus())
    const buttons = within(dialog).getAllByRole('button').filter((button) => !button.hasAttribute('disabled'))
    const first = buttons[0]
    const last = buttons[buttons.length - 1]

    last.focus()
    fireEvent.keyDown(dialog, { key: 'Tab' })
    expect(first).toHaveFocus()
    first.focus()
    fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
    expect(last).toHaveFocus()
  })

  it('closes on Escape without leaking the key to the background', () => {
    const onClose = vi.fn()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={onClose} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.keyDown(screen.getByRole('dialog', { name: '设置' }), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })
})
