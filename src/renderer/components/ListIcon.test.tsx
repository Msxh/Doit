import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ListIcon from './ListIcon'

describe('ListIcon', () => {
  it('renders the semantic label and tone from shared metadata', () => {
    render(<ListIcon icon="work" />)
    expect(screen.getByRole('img', { name: '工作' })).toHaveClass('tone-neutral')
  })

  it('uses the colored work glyph shown for TickTick-style list navigation', () => {
    render(<ListIcon icon="work" />)
    expect(screen.getByRole('img', { name: '工作' })).toHaveTextContent('💼')
  })

  it('falls back unknown custom values to the regular list icon', () => {
    render(<ListIcon icon="legacy" />)
    expect(screen.getByRole('img', { name: '普通清单' })).toHaveClass('tone-neutral')
  })
})
