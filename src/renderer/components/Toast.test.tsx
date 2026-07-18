import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import Toast from './Toast'
import { useAppStore } from '../store'

describe('Toast', () => {
  beforeEach(() => useAppStore.setState({ toast: null }))
  afterEach(() => useAppStore.setState({ toast: null }))

  it('dismisses the shortcut warning immediately from its visible close control', () => {
    act(() => useAppStore.getState().showToast({ message: '全局快捷键无效或被其他应用占用，请在设置中更换。' }))
    render(<Toast />)

    fireEvent.mouseDown(screen.getByRole('button', { name: '关闭提示' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(useAppStore.getState().toast).toBeNull()
  })
})
