// @vitest-environment node
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isTrustedRendererUrl } from './trustedRenderer'

describe('trusted renderer URLs', () => {
  const renderer = join(process.cwd(), 'dist', 'renderer', 'index.html')

  it('accepts only the packaged renderer file, including its query string', () => {
    const trusted = pathToFileURL(renderer)
    trusted.searchParams.set('stickyTask', 'task-one')
    expect(isTrustedRendererUrl(trusted.toString(), renderer)).toBe(true)
    expect(isTrustedRendererUrl(pathToFileURL(join(process.cwd(), 'dist', 'renderer', 'other.html')).toString(), renderer)).toBe(false)
  })

  it('accepts only the configured loopback development origin', () => {
    expect(isTrustedRendererUrl('http://localhost:5173/calendar', renderer, 'http://localhost:5173')).toBe(true)
    expect(isTrustedRendererUrl('http://127.0.0.1:5173/', renderer, 'http://localhost:5173')).toBe(false)
    expect(isTrustedRendererUrl('https://example.com/', renderer, 'https://example.com')).toBe(false)
  })
})
