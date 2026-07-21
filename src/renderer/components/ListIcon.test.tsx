import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ListIcon from './ListIcon'

describe('ListIcon', () => {
  it('renders the semantic label and tone from shared metadata', () => {
    render(<ListIcon icon="work" />)
    expect(screen.getByRole('img', { name: '工作' })).toHaveClass('tone-neutral')
  })

  it('uses the same local Fluent Flat asset in shared list-icon surfaces', () => {
    render(<ListIcon icon="work" />)
    const icon = screen.getByRole('img', { name: '工作' })
    expect(icon).toHaveClass('list-semantic-fluent')
    expect(icon.querySelector('img')).toHaveAttribute('data-list-icon-asset')
    expect(icon.querySelector('img')?.getAttribute('src')).not.toMatch(/^https?:/)
  })

  it('falls back to Unicode when a local SVG cannot be loaded', () => {
    render(<ListIcon icon="work" />)
    const icon = screen.getByRole('img', { name: '工作' })
    fireEvent.error(icon.querySelector('img') as HTMLImageElement)
    expect(icon.querySelector('[data-list-icon-fallback="unicode"]')).toHaveTextContent('💼')
  })

  it('keeps a Unicode fallback for a historical key without a Fluent asset', () => {
    render(<ListIcon icon="family" />)
    expect(screen.getByRole('img', { name: '家庭' })).toHaveTextContent('👨‍👩‍👧‍👦')
  })

  it('falls back unknown custom values to the regular list icon', () => {
    render(<ListIcon icon="legacy" />)
    expect(screen.getByRole('img', { name: '普通清单' })).toHaveClass('tone-neutral')
  })
})
