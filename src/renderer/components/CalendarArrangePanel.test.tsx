import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CalendarArrangePanel from './CalendarArrangePanel'

describe('CalendarArrangePanel', () => {
  it('resizes its right-side task arrangement pane from the divider', () => {
    window.localStorage.removeItem('doit.calendar-arrange-pane-width')
    const { container } = render(<CalendarArrangePanel tasks={[]} lists={[]} loading={false} error={false} panelRef={{ current: null }} onClose={() => undefined} onRetry={() => undefined} onSelectTask={() => undefined} />)
    const divider = screen.getByRole('separator', { name: '调整待安排任务面板宽度' })
    const capturePointer = vi.fn()
    Object.defineProperty(divider, 'setPointerCapture', { configurable: true, value: capturePointer })

    fireEvent.pointerDown(divider, { button: 0, clientX: 960 })
    fireEvent.pointerMove(document, { clientX: 860 })
    fireEvent.pointerUp(document)

    expect(container.querySelector('.calendar-arrange-panel')).toHaveStyle({ '--calendar-arrange-width': '386px' })
    expect(window.localStorage.getItem('doit.calendar-arrange-pane-width')).toBe('386')
    expect(capturePointer).toHaveBeenCalled()
    window.localStorage.removeItem('doit.calendar-arrange-pane-width')
  })
})
