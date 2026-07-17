import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { SettingsDTO } from '../../shared/types'
import SettingsDialog from './SettingsDialog'
import { createDefaultQuadrantRules } from '../../shared/quadrant'

const settings: SettingsDTO = {
  theme: 'light', globalShortcut: 'CommandOrControl+Shift+A', launchAtLogin: false,
  notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, quadrantRules: createDefaultQuadrantRules()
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
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])')]
    const first = focusable[0]
    const last = focusable[focusable.length - 1]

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

  it('keeps the close button outside the scrolling settings content', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    const dialog = screen.getByRole('dialog', { name: '设置' })
    const close = within(dialog).getByRole('button', { name: '关闭设置' })
    const scroll = dialog.querySelector('.settings-scroll')

    expect(scroll).not.toBeNull()
    expect(scroll).not.toContainElement(close)
    expect(close.parentElement).toHaveClass('settings-content')
  })

  it('documents the supported in-app shortcuts in the general page', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '通用' }))
    const shortcuts = screen.getByLabelText('应用内快捷键')
    expect(shortcuts).toHaveTextContent('CtrlK搜索与命令')
    expect(shortcuts).toHaveTextContent('ShiftF10任务右键菜单')
    expect(shortcuts).toHaveTextContent('Ctrl,打开设置')
  })

  it('saves clock, lunar, and week-number display preferences', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '通用' }))
    fireEvent.change(screen.getByRole('combobox', { name: '时间格式' }), { target: { value: '12h' } })
    fireEvent.click(screen.getByRole('switch', { name: '显示农历' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示周数' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示任务时区' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ timeFormat: '12h' }))
    expect(update).toHaveBeenCalledWith({ showLunar: false })
    expect(update).toHaveBeenCalledWith({ showWeekNumbers: true })
    expect(update).toHaveBeenCalledWith({ showTimeZone: true })
  })

  it('saves notification privacy, persistence, completion sound, and volume', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '通用' }))
    fireEvent.change(screen.getByRole('combobox', { name: '通知内容' }), { target: { value: 'private' } })
    fireEvent.click(screen.getByRole('switch', { name: '持续提醒' }))
    fireEvent.click(screen.getByRole('switch', { name: '完成提示音' }))
    fireEvent.change(screen.getByRole('slider', { name: '提示音量' }), { target: { value: '80' } })

    await waitFor(() => expect(update).toHaveBeenCalledWith({ notificationDetails: 'private' }))
    expect(update).toHaveBeenCalledWith({ persistentReminders: true })
    expect(update).toHaveBeenCalledWith({ completionSoundEnabled: false })
    expect(update).toHaveBeenCalledWith({ notificationVolume: 80 })
  })

  it('saves duration, split reminders, and initial task position defaults', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '通用' }))
    fireEvent.change(screen.getByRole('spinbutton', { name: '默认持续时间' }), { target: { value: '45' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: '定时任务默认提醒' }), { target: { value: '-10' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: '全天任务默认提醒' }), { target: { value: '-540' } })
    fireEvent.change(screen.getByRole('combobox', { name: '新任务位置' }), { target: { value: 'top' } })

    await waitFor(() => expect(update).toHaveBeenCalledWith({ defaultDurationMinutes: 45 }))
    expect(update).toHaveBeenCalledWith({ defaultTimedReminderMinutes: -10, defaultReminderMinutes: null })
    expect(update).toHaveBeenCalledWith({ defaultAllDayReminderMinutes: -540, defaultReminderMinutes: null })
    expect(update).toHaveBeenCalledWith({ defaultTaskPosition: 'top' })
  })

  it('saves independent sidebar visibility for tags and filters', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '通用' }))
    fireEvent.change(screen.getByRole('combobox', { name: '标签区域显示方式' }), { target: { value: 'hide' } })
    fireEvent.change(screen.getByRole('combobox', { name: '过滤器区域显示方式' }), { target: { value: 'hide' } })

    await waitFor(() => expect(update).toHaveBeenCalledWith({ sidebarSections: { tags: false } }))
    expect(update).toHaveBeenCalledWith({ sidebarSections: { filters: false } })
  })

  it('reports backup action failures without leaving controls disabled', async () => {
    const exportBackup = vi.fn(async () => ({ ok: false as const, error: { code: 'EXPORT_FAILED', message: '磁盘空间不足' } }))
    Object.defineProperty(window, 'doit', { configurable: true, value: {
      backup: { list: vi.fn(async () => ({ ok: true, data: [] })), export: exportBackup },
      exports: { ticktickCompat: vi.fn() }
    } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '备份与恢复' }))
    const exportButton = await screen.findByRole('button', { name: '导出完整备份' })
    fireEvent.click(exportButton)

    expect(await screen.findByRole('alert')).toHaveTextContent('导出完整备份失败：磁盘空间不足')
    expect(exportButton).toBeEnabled()
  })

  it('reports font and background import failures inside the settings dialog', async () => {
    const importFont = vi.fn(async () => ({ ok: false as const, error: { code: 'INVALID_FONT', message: '字体文件损坏' } }))
    const importBackground = vi.fn(async () => ({ ok: false as const, error: { code: 'FILE_TOO_LARGE', message: '图片超过 50 MB' } }))
    Object.defineProperty(window, 'doit', { configurable: true, value: {
      fonts: {
        system: vi.fn(async () => ({ ok: true as const, data: [] })),
        imported: vi.fn(async () => ({ ok: true as const, data: [] })),
        import: importFont
      },
      assets: { importBackground, remove: vi.fn() },
      settings: { update: vi.fn(async () => ({ ok: true as const, data: settings })) }
    } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '导入 TTF/OTF' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('导入字体失败：字体文件损坏')
    expect(screen.getByRole('button', { name: '导入 TTF/OTF' })).toBeEnabled()
    const backgroundButton = screen.getByRole('button', { name: '选择图片' })
    fireEvent.click(backgroundButton)
    expect(await screen.findByRole('alert')).toHaveTextContent('导入背景图片失败：图片超过 50 MB')
    expect(backgroundButton).toBeEnabled()
    expect(importFont).toHaveBeenCalledOnce()
    expect(importBackground).toHaveBeenCalledOnce()
  })
})
