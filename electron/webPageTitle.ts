const MAX_HTML_BYTES = 1_000_000
const TITLE_TIMEOUT_MS = 4_000

export function extractWebPageTitle(html: string): string | null {
  const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/iu)
  if (!match) return null
  const title = decodeHtml(match[1].replace(/<[^>]+>/gu, ' ')).replace(/\s+/gu, ' ').trim()
  return title ? title.slice(0, 500) : null
}

export async function resolveWebPageTitle(value: string, fetcher: typeof fetch = fetch): Promise<string | null> {
  let url: URL
  try { url = new URL(value.trim()) }
  catch { return null }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null

  try {
    const response = await fetcher(url, {
      redirect: 'follow',
      signal: AbortSignal.timeout(TITLE_TIMEOUT_MS),
      headers: { Accept: 'text/html,application/xhtml+xml' }
    })
    if (!response.ok) return null
    const contentLength = Number(response.headers.get('content-length') ?? '0')
    if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) return null
    const contentType = response.headers.get('content-type') ?? ''
    if (contentType && !/\b(?:text\/html|application\/xhtml\+xml)\b/iu.test(contentType)) return null
    const html = await response.text()
    if (html.length > MAX_HTML_BYTES) return null
    return extractWebPageTitle(html)
  } catch {
    return null
  }
}

function decodeHtml(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|amp|lt|gt|quot|apos|nbsp);/giu, (entity, decimal: string | undefined, hexadecimal: string | undefined) => {
    const codePoint = decimal ? Number(decimal) : hexadecimal ? Number.parseInt(hexadecimal, 16) : null
    if (codePoint !== null) return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity
    return ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': ' ' } as Record<string, string>)[entity.toLowerCase()] ?? entity
  })
}
