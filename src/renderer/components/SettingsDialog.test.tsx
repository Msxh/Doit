import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type { SettingsDTO } from '../../shared/types'
import SettingsDialog from './SettingsDialog'
import { createDefaultQuadrantRules } from '../../shared/quadrant'

function chooseSetting(label: string, option: string) {
  fireEvent.click(screen.getByRole('combobox', { name: label }))
  fireEvent.click(within(screen.getByRole('listbox', { name: `${label}选项` })).getByRole('option', { name: option }))
}

const settings: SettingsDTO = {
  theme: 'light', globalShortcut: 'CommandOrControl+Shift+A', launchAtLogin: false,
  notificationsEnabled: true, defaultListId: 'inbox', weekStartsOn: 1, taskDetailStyle: 'sidebar', quadrantRules: createDefaultQuadrantRules()
}

describe('SettingsDialog', () => {
  it('keeps personal information first and saves a validated local profile draft', async () => {
    const profileSettings: SettingsDTO = { ...settings, profile: { nickname: '', gender: 'unset', phone: '', email: '', signature: '', avatarAssetId: null } }
    const update = vi.fn(async () => ({ ok: true as const, data: profileSettings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update }, assets: { importAvatar: vi.fn(), remove: vi.fn() } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open initialTab="profile" settings={profileSettings} onClose={vi.fn()} onChanged={vi.fn(async () => undefined)} /></QueryClientProvider>)

    const navigation = screen.getByRole('dialog', { name: '设置' }).querySelector<HTMLElement>('.settings-nav')!
    expect(within(navigation).getAllByRole('button')[0]).toHaveTextContent('个人信息')
    expect(screen.getByRole('region', { name: '个人信息概览' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '修改个人信息' }))
    fireEvent.change(screen.getByRole('textbox', { name: '昵称' }), { target: { value: '  小明  ' } })
    fireEvent.change(screen.getByRole('textbox', { name: '手机号' }), { target: { value: '123' } })
    fireEvent.blur(screen.getByRole('textbox', { name: '手机号' }))
    expect(screen.getByText('请输入 7–20 位数字组成的有效手机号')).toBeVisible()
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled()

    fireEvent.change(screen.getByRole('textbox', { name: '手机号' }), { target: { value: '+86 138-0013-8000' } })
    fireEvent.change(screen.getByRole('textbox', { name: '邮箱' }), { target: { value: 'name@example.com' } })
    fireEvent.change(screen.getByRole('textbox', { name: '个性签名' }), { target: { value: '  保持专注\n持续前进  ' } })
    chooseSetting('性别', '不愿透露')
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ profile: { nickname: '小明', gender: 'prefer-not-to-say', phone: '+86 138-0013-8000', email: 'name@example.com', signature: '保持专注\n持续前进' } }))
  })

  it('applies and restores a local avatar without mixing it into application icons', async () => {
    const profileSettings: SettingsDTO = { ...settings, profile: { nickname: '小明', gender: 'prefer-not-to-say', phone: '', email: '', signature: '保持专注，持续前进', avatarAssetId: 'old-avatar' } }
    const update = vi.fn(async () => ({ ok: true as const, data: profileSettings }))
    const importAvatar = vi.fn(async () => ({ ok: true as const, data: { id: 'new-avatar', kind: 'avatar' as const, relativePath: 'avatar/new.png', originalName: 'new.png', mimeType: 'image/png', size: 100, sha256: 'a'.repeat(64), createdAt: new Date().toISOString() } }))
    const remove = vi.fn(async () => ({ ok: true as const, data: undefined }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update }, assets: { importAvatar, remove } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open initialTab="profile" settings={profileSettings} onClose={vi.fn()} onChanged={vi.fn(async () => undefined)} /></QueryClientProvider>)

    expect(screen.getByText('保持专注，持续前进')).toBeVisible()
    expect(screen.queryByText('不愿透露')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '修改个人信息' }))
    fireEvent.click(screen.getByRole('button', { name: '选择图片' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ profile: { avatarAssetId: 'new-avatar' } }))
    await waitFor(() => expect(remove).toHaveBeenCalledWith('old-avatar'))

    fireEvent.click(screen.getByRole('button', { name: '恢复默认' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ profile: { avatarAssetId: null } }))
  })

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

  it('closes from the visible close control', () => {
    const onClose = vi.fn()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={onClose} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '关闭设置' }))

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('lets the settings dialog be dragged from its non-interactive surface', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    const dialog = screen.getByRole('dialog', { name: '设置' })
    const layer = dialog.parentElement
    expect(layer).toHaveClass('settings-layer')
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 80, 780, 680))
    vi.spyOn(layer!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 900))

    fireEvent.pointerDown(screen.getByRole('heading', { name: '设置' }), { button: 0, isPrimary: true, pointerId: 1, clientX: 160, clientY: 120 })
    fireEvent.pointerMove(dialog, { isPrimary: true, pointerId: 1, clientX: 280, clientY: 200 })
    fireEvent.pointerUp(dialog, { isPrimary: true, pointerId: 1 })

    expect(dialog).toHaveStyle({ transform: 'translate3d(120px, 80px, 0)' })
  })

  it('does not drag the settings dialog when profile content is clicked', () => {
    const profileSettings: SettingsDTO = { ...settings, profile: { nickname: '小明', gender: 'unset', phone: '', email: '', signature: '保持专注', avatarAssetId: null } }
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open initialTab="profile" settings={profileSettings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    const dialog = screen.getByRole('dialog', { name: '设置' })
    const layer = dialog.parentElement!
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 80, 780, 680))
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 900))
    fireEvent.pointerDown(screen.getByRole('heading', { name: '小明' }), { button: 0, isPrimary: true, pointerId: 1, clientX: 550, clientY: 220 })
    fireEvent.pointerMove(dialog, { isPrimary: true, pointerId: 1, clientX: 650, clientY: 300 })
    fireEvent.pointerUp(dialog, { pointerId: 1 })

    expect(dialog).not.toHaveClass('is-positioned')
    expect(dialog.style.transform).toBe('')
  })

  it('keeps the close button outside the scrolling settings content', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    const dialog = screen.getByRole('dialog', { name: '设置' })
    const close = within(dialog).getByRole('button', { name: '关闭设置' })
    const scroll = dialog.querySelector('.settings-scroll')

    expect(scroll).not.toBeNull()
    expect(scroll).not.toContainElement(close)
    expect(close.parentElement).toHaveClass('settings-content-header')
    expect(close.parentElement?.parentElement).toHaveClass('settings-content')
    expect(dialog.parentElement).toHaveClass('settings-layer')
  })

  it('reserves a dedicated header row for the close control above the settings scrollport', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    const dialog = screen.getByRole('dialog', { name: '设置' })
    const header = dialog.querySelector('.settings-content-header')
    const close = within(dialog).getByRole('button', { name: '关闭设置' })
    const scroll = dialog.querySelector('.settings-scroll')

    expect(header).toContainElement(close)
    expect(header?.nextElementSibling).toBe(scroll)
    expect(scroll?.previousElementSibling).toBe(header)
  })

  it('uses a dedicated scrollport below the fixed appearance section menu', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    const dialog = screen.getByRole('dialog', { name: '设置' })
    const scroll = dialog.querySelector('.settings-scroll')

    expect(scroll).toHaveClass('settings-scroll-appearance')
    expect(scroll?.querySelector('.appearance-tabs')?.nextElementSibling).toHaveClass('appearance-pane')
  })

  it('opens the requested settings section directly for cross-module entries', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} initialTab="focus" onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByRole('heading', { name: '专注' })).toBeInTheDocument()
    expect(screen.getByText('设置番茄轮次、休息和白噪声。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '专注' })).toHaveClass('active')
  })

  it('shows the calendar connection catalog in the association and import page', () => {
    Object.defineProperty(window, 'doit', { configurable: true, value: { backup: { list: vi.fn(async () => ({ ok: true as const, data: [] })) } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} initialTab="backup" onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByRole('heading', { name: '关联与导入' })).toBeInTheDocument()
    for (const label of ['推荐：微信连接暂不可用', '日历：Outlook 日历连接暂不可用', '日历：iCloud 日历连接暂不可用', '日历：CalDAV连接暂不可用', '日历：URL连接暂不可用', '其他：订阅 Doit连接暂不可用']) expect(screen.getByLabelText(label)).toBeVisible()
  })

  it('keeps tag and filter management out of the more-settings page', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '更多设置' }))

    expect(screen.getByRole('dialog', { name: '设置' }).querySelector('.organization-settings')).toBeNull()
  })

  it('documents the supported in-app shortcuts in the shortcuts page', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '快捷键' }))
    const shortcuts = screen.getByLabelText('应用内快捷键')
    expect(shortcuts).toHaveTextContent('CtrlK搜索与命令')
    expect(shortcuts).toHaveTextContent('ShiftF10任务右键菜单')
    expect(shortcuts).toHaveTextContent('Ctrl,打开设置')
  })

  it('exposes TickTick-style setting categories and saves feature visibility', async () => {
    const featureSettings: SettingsDTO = { ...settings, features: { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: ['habits', 'tasks', 'quadrant', 'focus', 'calendar', 'search'] } }
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={featureSettings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    const dialog = screen.getByRole('dialog', { name: '设置' })
    for (const label of ['功能模块', '智能清单', '提醒与通知', '日期与时间', '外观', '更多设置', '专注', '关联与导入', '快捷键', '关于']) {
      expect(within(dialog).getByRole('button', { name: label })).toBeVisible()
    }
    fireEvent.click(within(dialog).getByRole('button', { name: '功能模块' }))
    expect(screen.queryByRole('tab', { name: '主题' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '功能模块' })).toBeVisible()
    expect(screen.getByRole('button', { name: '恢复默认排序' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: '恢复默认排序' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ features: { order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] } }))
    fireEvent.click(screen.getByRole('switch', { name: '日历' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ features: { calendar: false } }))
  })

  it('disables restoring activity order when the default order is already active', () => {
    const defaultFeatureSettings: SettingsDTO = { ...settings, features: { quadrant: true, calendar: true, focus: true, habits: true, search: true, order: ['tasks', 'quadrant', 'focus', 'habits', 'calendar', 'search'] } }
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open initialTab="features" settings={defaultFeatureSettings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByRole('button', { name: '恢复默认排序' })).toBeDisabled()
  })

  it('shows the application version in the about settings page', async () => {
    const version = vi.fn(async () => ({ ok: true as const, data: '0.0.1' }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { app: { version } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '关于' }))
    expect(screen.getByRole('heading', { name: '关于' })).toBeVisible()
    expect(await screen.findByText('版本 0.0.1')).toBeVisible()
    expect(version).toHaveBeenCalledOnce()
  })

  it('saves clock, lunar, and week-number display preferences', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '日期与时间' }))
    chooseSetting('时间格式', '12 小时制')
    fireEvent.click(screen.getByRole('switch', { name: '显示农历' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示周数' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示节假日调休' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示任务时区' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ timeFormat: '12h' }))
    expect(update).toHaveBeenCalledWith({ showLunar: false })
    expect(update).toHaveBeenCalledWith({ showWeekNumbers: true })
    expect(update).toHaveBeenCalledWith({ showHolidays: false })
    expect(update).toHaveBeenCalledWith({ showTimeZone: true })
  })

  it('matches TickTick display settings by toggling list colors', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('tab', { name: '显示' }))
    fireEvent.click(screen.getByRole('switch', { name: '显示清单颜色' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { showListColors: false } }))
  })

  it('matches TickTick display cards for font size and sidebar counts', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('tab', { name: '显示' }))
    fireEvent.click(screen.getByRole('button', { name: '字号大' }))
    fireEvent.click(screen.getByRole('button', { name: '侧边栏数量显示（隐藏笔记）' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { fontSize: 15 } }))
    expect(update).toHaveBeenCalledWith({ appearance: { sidebarCountMode: 'tasks', showSidebarCounts: true } })
  })

  it('uses TickTick-style visual choices for flat and card interfaces', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '界面样式扁平' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { interfaceStyle: 'card' } }))
  })

  it('activates a colour theme without retaining an image theme', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    for (const label of ['默认', '晴蓝', '松石', '秘青', '蒹葭', '杏黄', '桃夭', '暮山紫', '沉香', '藏蓝', '灰色', '绯红', '朱砂', '银杏', '青柠', '竹青', '霁蓝', '靛青', '梅紫', '葡萄', '藕荷', '珊瑚']) {
      expect(screen.getByRole('button', { name: `${label}主题` })).toBeVisible()
    }
    fireEvent.click(screen.getByRole('button', { name: '秘青主题' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { themeSource: 'color', colorTheme: 'teal', accentColor: '#6AAEB3' } }))
  })

  it('shows the default colour theme with a white preview like TickTick', () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByRole('button', { name: '默认主题' }).querySelector('span')).toHaveStyle({ background: '#FFFFFF' })
  })

  it('uses compact TickTick theme rows and a fixed dark-night palette option', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByText('跟随系统切换暗色主题')).toBeVisible()
    expect(screen.getByRole('button', { name: '暗夜主题' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '暗夜主题' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { themeSource: 'color', colorTheme: 'custom', accentColor: '#25304C' } }))
  })

  it('opens the theme palette, applies its colours, and saves custom colours', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '自定义主题' }))
    const paletteDialog = screen.getByRole('dialog', { name: '自定义主题色系' })
    expect(within(paletteDialog).getByRole('heading', { name: '马卡龙色系' })).toBeVisible()
    expect(within(paletteDialog).getByRole('heading', { name: '孟菲斯色系' })).toBeVisible()
    fireEvent.click(within(paletteDialog).getByRole('button', { name: '选择颜色 #F58B8A' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { themeSource: 'color', colorTheme: 'custom', accentColor: '#F58B8A' } }))

    fireEvent.click(screen.getByRole('button', { name: '自定义主题' }))
    const callsBeforeConfirmation = update.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: '添加自定义主题颜色' }))
    let colorEditor = screen.getByRole('dialog', { name: '自定义颜色选择器' })
    fireEvent.change(within(colorEditor).getByRole('textbox', { name: '自定义颜色 HEX' }), { target: { value: '#304A45' } })
    expect(update).toHaveBeenCalledTimes(callsBeforeConfirmation)
    fireEvent.click(within(colorEditor).getByRole('button', { name: '取消' }))
    expect(screen.queryByRole('dialog', { name: '自定义颜色选择器' })).not.toBeInTheDocument()
    expect(update).toHaveBeenCalledTimes(callsBeforeConfirmation)

    fireEvent.click(screen.getByRole('button', { name: '添加自定义主题颜色' }))
    colorEditor = screen.getByRole('dialog', { name: '自定义颜色选择器' })
    fireEvent.change(within(colorEditor).getByRole('textbox', { name: '自定义颜色 HEX' }), { target: { value: '#123456' } })
    expect(update).toHaveBeenCalledTimes(callsBeforeConfirmation)
    fireEvent.click(within(colorEditor).getByRole('button', { name: '确定' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { themeSource: 'color', colorTheme: 'custom', accentColor: '#123456', customThemeColors: ['#123456'] } }))

    fireEvent.click(screen.getByRole('button', { name: '选择颜色 #123456' }))
    await waitFor(() => expect(update).toHaveBeenLastCalledWith({ appearance: { themeSource: 'color', colorTheme: 'custom', accentColor: '#123456' } }))

    fireEvent.click(screen.getByRole('button', { name: '自定义主题' }))
    fireEvent.click(screen.getByRole('button', { name: '删除自定义颜色 #123456' }))
    await waitFor(() => expect(update).toHaveBeenLastCalledWith({ appearance: { customThemeColors: [] } }))
  })

  it('keeps image themes in a separate source browser and activates only the selected picture', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(screen.getByRole('tab', { name: '颜色主题' })).toBeVisible()
    fireEvent.click(screen.getByRole('tab', { name: '图片主题' }))
    expect(screen.getByRole('heading', { name: '春节系列' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '城市系列' })).toBeVisible()
    expect(screen.getByRole('heading', { name: '摄影系列' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: '东京城市主题' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { themeSource: 'image', backgroundPreset: 'city-tokyo', backgroundAssetId: null } }))
  })

  it('persists a selected TickTick application icon from its dedicated appearance tab', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    expect(within(screen.getByRole('tablist', { name: '外观设置' })).getAllByRole('tab')).toHaveLength(3)
    fireEvent.click(within(screen.getByRole('tablist', { name: '外观设置' })).getByRole('tab', { name: '应用图标' }))
    const defaultIcon = screen.getByRole('button', { name: '默认应用图标' }).querySelector('img')
    expect(defaultIcon).not.toBeNull()
    expect(decodeURIComponent(defaultIcon?.getAttribute('src') ?? '')).toContain('fill="#36C5AA"')
    expect(screen.getByRole('button', { name: '竹青应用图标' })).toBeVisible()
    const roseIconButton = screen.getByRole('button', { name: '玫瑰应用图标' })
    fireEvent.click(roseIconButton)
    expect(roseIconButton).toHaveAttribute('aria-pressed', 'true')

    await waitFor(() => expect(update).toHaveBeenCalledWith({ appearance: { appIcon: 'rose' } }))
  })

  it('saves notification privacy, persistence, completion sound, and volume', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '提醒与通知' }))
    chooseSetting('通知内容', '隐藏任务内容')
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
    fireEvent.click(screen.getByRole('button', { name: '更多设置' }))
    fireEvent.change(screen.getByRole('spinbutton', { name: '默认持续时间' }), { target: { value: '45' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: '定时任务默认提醒' }), { target: { value: '-10' } })
    fireEvent.change(screen.getByRole('spinbutton', { name: '全天任务默认提醒' }), { target: { value: '-540' } })
    chooseSetting('新任务位置', '列表顶部')

    await waitFor(() => expect(update).toHaveBeenCalledWith({ defaultDurationMinutes: 45 }))
    expect(update).toHaveBeenCalledWith({ defaultTimedReminderMinutes: -10, defaultReminderMinutes: null })
    expect(update).toHaveBeenCalledWith({ defaultAllDayReminderMinutes: -540, defaultReminderMinutes: null })
    expect(update).toHaveBeenCalledWith({ defaultTaskPosition: 'top' })
  })

  it('keeps task-title recognition controls independently persisted', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '更多设置' }))
    fireEvent.click(screen.getByRole('switch', { name: '日期识别' }))
    fireEvent.click(screen.getByRole('checkbox', { name: '移除任务标题中的标签' }))
    fireEvent.click(screen.getByRole('switch', { name: '网址解析' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ smartDateParsing: false }))
    expect(update).toHaveBeenCalledWith({ smartTagRemoveText: false })
    expect(update).toHaveBeenCalledWith({ smartUrlParsing: false })
  })

  it('uses TickTick’s language and recognition hierarchy in more settings', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)

    fireEvent.click(screen.getByRole('button', { name: '更多设置' }))
    expect(screen.getByText('语言')).toBeVisible()
    expect(screen.getByText('简体中文')).toBeVisible()
    expect(screen.getByRole('heading', { name: '智能识别' })).toBeVisible()
    expect(screen.getByText('日期识别')).toBeVisible()
    expect(screen.getByText('标签识别')).toBeVisible()
    fireEvent.click(screen.getByRole('checkbox', { name: '移除文本中的日期' }))

    await waitFor(() => expect(update).toHaveBeenCalledWith({ smartDateRemoveText: false }))
  })

  it('saves independent sidebar visibility for tags and filters', async () => {
    const update = vi.fn(async () => ({ ok: true as const, data: settings }))
    Object.defineProperty(window, 'doit', { configurable: true, value: { settings: { update } } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '智能清单' }))
    chooseSetting('标签区域显示方式', '隐藏')
    chooseSetting('过滤器区域显示方式', '隐藏')

    await waitFor(() => expect(update).toHaveBeenCalledWith({ sidebarSections: { tags: false } }))
    expect(update).toHaveBeenCalledWith({ sidebarSections: { filters: false } })
  })

  it('reports backup action failures without leaving controls disabled', async () => {
    const exportBackup = vi.fn(async () => ({ ok: false as const, error: { code: 'EXPORT_FAILED', message: '磁盘空间不足' } }))
    Object.defineProperty(window, 'doit', { configurable: true, value: {
      backup: { list: vi.fn(async () => ({ ok: true, data: [] })), export: exportBackup }
    } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '关联与导入' }))
    const exportButton = await screen.findByRole('button', { name: '导出完整备份' })
    fireEvent.click(exportButton)

    expect(await screen.findByRole('alert')).toHaveTextContent('导出完整备份失败：磁盘空间不足')
    expect(exportButton).toBeEnabled()
  })

  it('requires app confirmation before importing a backup', async () => {
    const importBackup = vi.fn(async () => ({ ok: true as const, data: undefined }))
    Object.defineProperty(window, 'doit', { configurable: true, value: {
      backup: {
        list: vi.fn(async () => ({ ok: true as const, data: [] })),
        export: vi.fn(),
        import: importBackup
      }
    } })
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={queryClient}><SettingsDialog open settings={settings} onClose={vi.fn()} onChanged={vi.fn()} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: '关联与导入' }))
    fireEvent.click(await screen.findByRole('button', { name: '导入备份' }))

    expect(importBackup).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '选择并导入' }))
    await waitFor(() => expect(importBackup).toHaveBeenCalledOnce())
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

    fireEvent.click(screen.getByRole('tab', { name: '显示' }))
    fireEvent.click(screen.getByRole('button', { name: '导入 TTF/OTF' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('导入字体失败：字体文件损坏')
    expect(screen.getByRole('button', { name: '导入 TTF/OTF' })).toBeEnabled()
    fireEvent.click(screen.getByRole('tab', { name: '主题' }))
    fireEvent.click(within(screen.getByRole('tablist', { name: '主题来源' })).getByRole('tab', { name: '图片主题' }))
    const backgroundButton = screen.getByRole('button', { name: '选择图片' })
    fireEvent.click(backgroundButton)
    expect(await screen.findByRole('alert')).toHaveTextContent('导入背景图片失败：图片超过 50 MB')
    expect(backgroundButton).toBeEnabled()
    expect(importFont).toHaveBeenCalledOnce()
    expect(importBackground).toHaveBeenCalledOnce()
  })
})
