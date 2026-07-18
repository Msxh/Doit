import { afterEach, describe, expect, it, vi } from 'vitest'
import { extractWebPageTitle, resolveWebPageTitle } from './webPageTitle'

describe('web page title resolution', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('extracts a normalized title without retaining HTML markup', () => {
    expect(extractWebPageTitle('<html><head><title>  研发 &amp; <b>发布</b>  </title></head></html>')).toBe('研发 & 发布')
    expect(extractWebPageTitle('<html><head></head></html>')).toBeNull()
  })

  it('only resolves HTTP(S) URLs and ignores failed or non-HTML responses', async () => {
    const fetcher = vi.fn(async () => new Response('<title>示例页面</title>', { headers: { 'content-type': 'text/html' } })) as unknown as typeof fetch
    expect(await resolveWebPageTitle('https://example.com/read', fetcher)).toBe('示例页面')
    expect(await resolveWebPageTitle('file:///C:/private.txt', fetcher)).toBeNull()
    expect(await resolveWebPageTitle('not a url', fetcher)).toBeNull()
    expect(fetcher).toHaveBeenCalledTimes(1)

    const image = vi.fn(async () => new Response('binary', { headers: { 'content-type': 'image/png' } })) as unknown as typeof fetch
    expect(await resolveWebPageTitle('https://example.com/image', image)).toBeNull()
  })
})
