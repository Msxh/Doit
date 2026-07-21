import { execFile as execFileCallback } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, resolve, sep } from 'node:path'
import { promisify } from 'node:util'

const FLUENT_COMMIT = '62ecdc0d7ca5c6df32148c169556bc8d3782fca4'
const NOTO_COMMIT = '8998f5dd683424a73e2314a8c1f1e359c19e8742'
const CLDR_COMMIT = 'a79b499916d486dca4b0f74fe423ea457705fdd9'
const UNICODE_EMOJI_VERSION = 'latest'
const CURATED_CATEGORY_LIMITS = { common: 140, study: 160, work: 160 }
const CONCURRENCY = 12
const CATALOG_ONLY = process.argv.includes('--catalog-only')
const REPAIR_FLAGS_ONLY = process.argv.includes('--repair-flags-only')

const workspaceRoot = resolve(import.meta.dirname, '..')
const legacySourcePath = resolve(workspaceRoot, 'src/shared/listIcons.ts')
const catalogOutputPath = resolve(workspaceRoot, 'src/shared/listEmojiCatalog.generated.json')
const emojiAssetRoot = resolve(workspaceRoot, 'src/renderer/assets/fluent-emoji-flat')
const rendererAssetRoot = resolve(workspaceRoot, 'src/renderer/assets')
const licenseOutputPath = resolve(workspaceRoot, 'resources/licenses/fluent-emoji-MIT.txt')
const notoFlagsLicenseOutputPath = resolve(workspaceRoot, 'resources/licenses/noto-region-flags-PUBLIC-DOMAIN.txt')
const metadataCachePath = resolve(workspaceRoot, 'output/fluent-emoji-metadata-cache-v2.json')
const treeCachePath = resolve(workspaceRoot, 'output/fluent-emoji-tree.json')
const fluentSourceRepo = resolve(workspaceRoot, 'output/fluentui-emoji-source')
const execFile = promisify(execFileCallback)

const STANDARD_CATEGORIES = [
  ['emoji', 'Smileys & Emotion'],
  ['people', 'People & Body'],
  ['nature', 'Animals & Nature'],
  ['food', 'Food & Drink'],
  ['travel', 'Travel & Places'],
  ['activity', 'Activities'],
  ['objects', 'Objects'],
  ['symbols', 'Symbols'],
  ['flags', 'Flags']
]

const CATEGORY_BY_GROUP = new Map(STANDARD_CATEGORIES.map(([id, group]) => [group, id]))
const CATEGORY_IDS = ['common', 'study', 'work', ...STANDARD_CATEGORIES.map(([id]) => id)]

const STUDY_PATTERNS = [
  /\b(book|school|student|teacher|education|learn|study|notebook|pencil|pen|writing|memo|paper|page|bookmark|library|graduation)\b/,
  /\b(science|scientist|microscope|telescope|test tube|petri|dna|atom|abacus|calculator|chart|ruler|triangle|brain|light bulb)\b/,
  /\b(computer|laptop|keyboard|desktop|floppy|file|folder|calendar|clock|alarm|magnifying|target|check mark|musical|artist palette)\b/
]

const WORK_PATTERNS = [
  /\b(office|briefcase|business|worker|profession|manager|factory|construction|building|bank|money|receipt|invoice|chart|calendar)\b/,
  /\b(computer|laptop|keyboard|desktop|printer|telephone|mobile phone|email|envelope|memo|clipboard|file|folder|card index|paperclip)\b/,
  /\b(tool|hammer|wrench|gear|nut and bolt|screwdriver|ladder|magnet|microscope|telescope|satellite|robot|light bulb|target|check mark)\b/
]

const STUDY_PREFERRED_KEYS = [
  'study', 'reading', 'book-open', 'notebook', 'school', 'graduation-cap', 'backpack', 'journal', 'pen', 'bookmark',
  'clipboard', 'paperclip', 'idea', 'microscope', 'telescope', 'calculator', 'computer', 'laptop', 'keyboard', 'coding',
  'code-file', 'terminal', 'database', 'ai', 'robot', 'art', 'palette', 'art-palette', 'guitar', 'piano', 'violin',
  'music-note', 'calendar', 'timer', 'hourglass', 'target', 'checkmark'
]

const WORK_PREFERRED_KEYS = [
  'work', 'office', 'meeting', 'presentation', 'briefcase', 'contract', 'invoice', 'analytics', 'chart', 'calendar-check',
  'calendar', 'project', 'database', 'terminal', 'coding', 'computer', 'laptop', 'phone', 'mobile', 'printer', 'keyboard',
  'folder', 'clipboard', 'paperclip', 'mail', 'building', 'factory', 'construction', 'safety-helmet', 'toolbox', 'hammer',
  'wrench', 'gear', 'cloud-work', 'calculator', 'finance', 'target', 'checkmark'
]

function normalizeUnicode(value) {
  const codePoints = typeof value === 'string' && /^[0-9a-f ]+$/i.test(value.trim())
    ? value.trim().toLowerCase().split(/\s+/).map((item) => Number.parseInt(item, 16))
    : [...String(value)].map((character) => character.codePointAt(0))
  return codePoints
    .filter((codePoint) => codePoint !== 0xfe0f && codePoint !== 0xfe0e)
    .map((codePoint) => codePoint.toString(16))
    .join('-')
}

function hasSkinTone(value) {
  return value.split('-').some((codePoint) => {
    const parsed = Number.parseInt(codePoint, 16)
    return parsed >= 0x1f3fb && parsed <= 0x1f3ff
  })
}

function parseQuotedList(value = '') {
  return [...value.matchAll(/'([^']+)'/g)].map((match) => match[1])
}

function parseLegacyCatalog(source) {
  const keysMatch = source.match(/(?:export\s+)?const (?:LEGACY_CUSTOM_LIST_ICON_KEYS|CUSTOM_LIST_ICON_KEYS) = \[([\s\S]*?)\] as const/)
  if (!keysMatch) throw new Error('Unable to find the legacy custom list icon keys')
  const keys = parseQuotedList(keysMatch[1])
  const definitions = new Map()

  const tuplePattern = /\['([^']+)', '([^']+)', '([^']+)', '[^']+', \[([^\]]*)\]\]/g
  for (const match of source.matchAll(tuplePattern)) {
    definitions.set(match[1], { key: match[1], label: match[2], emoji: match[3], keywords: parseQuotedList(match[4]) })
  }

  const helperPattern = /^\s*(?:'([^']+)'|([A-Za-z][\w-]*)):\s*emoji\('([^']+)', '([^']+)', '[^']+'(?:, \[([^\]]*)\])?\),?$/gm
  for (const match of source.matchAll(helperPattern)) {
    const key = match[1] ?? match[2]
    definitions.set(key, { key, label: match[3], emoji: match[4], keywords: parseQuotedList(match[5]) })
  }

  const missing = keys.filter((key) => key !== 'list' && !definitions.has(key))
  if (missing.length) throw new Error(`Legacy emoji definitions are missing: ${missing.join(', ')}`)
  return { keys, definitions }
}

async function fetchText(url) {
  let lastError
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'Doit-Fluent-Emoji-Sync' } })
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`)
      return await response.text()
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolveRetry) => setTimeout(resolveRetry, 300 * (attempt + 1)))
    }
  }
  throw lastError
}

async function fetchBuffer(url) {
  let lastError
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': 'Doit-Fluent-Emoji-Sync' } })
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      lastError = error
      if (attempt < 3) await new Promise((resolveRetry) => setTimeout(resolveRetry, 300 * (attempt + 1)))
    }
  }
  throw lastError
}

async function fetchJson(url) {
  return JSON.parse(await fetchText(url))
}

async function mapLimit(values, limit, mapper) {
  const result = new Array(values.length)
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (cursor < values.length) {
      const index = cursor++
      result[index] = await mapper(values[index], index)
    }
  })
  await Promise.all(workers)
  return result
}

function rawFluentUrl(path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  return `https://raw.githubusercontent.com/microsoft/fluentui-emoji/${FLUENT_COMMIT}/${encodedPath}`
}

function rawNotoUrl(path) {
  const encodedPath = path.split('/').map(encodeURIComponent).join('/')
  return `https://raw.githubusercontent.com/googlefonts/noto-emoji/${NOTO_COMMIT}/${encodedPath}`
}

function isPng(buffer) {
  return buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
}

async function fetchNotoFlag(path) {
  let png = await fetchBuffer(rawNotoUrl(path))
  if (isPng(png)) return png

  const alias = png.toString('utf8').trim()
  if (!/^[A-Z]{2}\.png$/.test(alias)) throw new Error(`Invalid Noto flag image: ${path}`)
  png = await fetchBuffer(rawNotoUrl(`${path.slice(0, path.lastIndexOf('/') + 1)}${alias}`))
  if (!isPng(png)) throw new Error(`Invalid aliased Noto flag image: ${path} -> ${alias}`)
  return png
}

function wrapFlagPng(png) {
  return `<svg width="32" height="32" viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg"><image width="32" height="32" href="data:image/png;base64,${png.toString('base64')}"/></svg>`
}

async function repairInvalidFlagAssets() {
  const catalog = JSON.parse(await readFile(catalogOutputPath, 'utf8'))
  const flagKeys = new Set(catalog.categoryKeys.flags)
  const invalidEntries = []
  for (const entry of catalog.entries) {
    if (!flagKeys.has(entry.key)) continue
    const assetPath = resolve(emojiAssetRoot, `${entry.assetId}.svg`)
    const svg = await readFile(assetPath, 'utf8')
    const base64 = svg.match(/base64,([^"']+)/)?.[1]
    if (!base64 || isPng(Buffer.from(base64, 'base64'))) continue
    invalidEntries.push({ entry, assetPath })
  }

  await mapLimit(invalidEntries, CONCURRENCY, async ({ entry, assetPath }) => {
    const region = entry.assetId.split('-').map((item) => String.fromCharCode(65 + Number.parseInt(item, 16) - 0x1f1e6)).join('')
    const png = await fetchNotoFlag(`third_party/region-flags/png/${region}.png`)
    await writeFile(assetPath, wrapFlagPng(png), 'utf8')
  })
  process.stdout.write(JSON.stringify({ repairedFlags: invalidEntries.length }, null, 2))
}

async function loadFluentTreePaths() {
  try {
    return JSON.parse(await readFile(treeCachePath, 'utf8'))
  } catch {
    let paths
    try {
      const tree = await fetchJson(`https://api.github.com/repos/microsoft/fluentui-emoji/git/trees/${FLUENT_COMMIT}?recursive=1`)
      if (tree.truncated) throw new Error('GitHub tree response was truncated')
      paths = tree.tree.filter((item) => item.type === 'blob').map((item) => item.path)
    } catch {
      const { stdout } = await execFile('git', ['-C', fluentSourceRepo, 'ls-tree', '-r', '--name-only', 'HEAD'], { maxBuffer: 20 * 1024 * 1024 })
      paths = stdout.split(/\r?\n/).filter(Boolean)
    }
    await mkdir(dirname(treeCachePath), { recursive: true })
    await writeFile(treeCachePath, JSON.stringify(paths), 'utf8')
    return paths
  }
}

function cldrAnnotations(json) {
  const annotations = json.annotations?.annotations ?? json.annotationsDerived?.annotations ?? {}
  const result = new Map()
  for (const [emoji, value] of Object.entries(annotations)) {
    const id = normalizeUnicode(emoji)
    if (!id || result.has(id)) continue
    const label = Array.isArray(value.tts) ? value.tts[0] : value.tts
    const defaultKeywords = Array.isArray(value.default) ? value.default : typeof value.default === 'string' ? value.default.split(/\s+/) : []
    result.set(id, {
      label: typeof label === 'string' ? label : '',
      keywords: defaultKeywords.filter(Boolean)
    })
  }
  return result
}

function mergeAnnotationMaps(...maps) {
  const result = new Map()
  for (const map of maps) for (const [key, value] of map) result.set(key, value)
  return result
}

function parseEmojiTest(source) {
  const order = new Map()
  const entries = []
  let index = 0
  let group = ''
  for (const line of source.split(/\r?\n/)) {
    const groupMatch = line.match(/^# group: (.+)$/)
    if (groupMatch) { group = groupMatch[1]; continue }
    const match = line.match(/^([0-9A-F ]+)\s*;\s*fully-qualified\s*#/)
    if (!match) continue
    const id = normalizeUnicode(match[1])
    if (!order.has(id)) order.set(id, index++)
    entries.push({
      id,
      glyph: String.fromCodePoint(...match[1].trim().split(/\s+/).map((item) => Number.parseInt(item, 16))),
      codePoints: match[1].trim().toLowerCase().split(/\s+/),
      group,
      order: order.get(id)
    })
  }
  return { order, entries }
}

function searchText(candidate, annotation) {
  return [candidate.cldr, candidate.tts, ...(candidate.keywords ?? []), annotation?.label ?? '', ...(annotation?.keywords ?? [])]
    .join(' ')
    .toLocaleLowerCase('en')
}

function selectScored(entries, patterns, count) {
  const scored = entries.map((entry) => {
    const text = entry.searchText
    let score = 0
    patterns.forEach((pattern, index) => { if (pattern.test(text)) score += patterns.length - index })
    return { entry, score }
  })
  scored.sort((left, right) => right.score - left.score || left.entry.order - right.entry.order)
  const matched = scored.filter((item) => item.score > 0).map((item) => item.entry)
  const fallback = scored.filter((item) => item.score === 0).map((item) => item.entry)
  return [...matched, ...fallback].slice(0, count)
}

function appendUnique(target, values, limit, blocked = new Set()) {
  const seen = new Set(target.map((item) => item.id))
  for (const value of values) {
    if (target.length >= limit) break
    if (seen.has(value.id) || blocked.has(value.id)) continue
    target.push(value)
    seen.add(value.id)
  }
}

async function main() {
  const legacy = parseLegacyCatalog(await readFile(legacySourcePath, 'utf8'))
  const [treePaths, emojiOrderSource, baseAnnotationsJson, derivedAnnotationsJson] = await Promise.all([
    loadFluentTreePaths(),
    fetchText(`https://www.unicode.org/Public/emoji/${UNICODE_EMOJI_VERSION}/emoji-test.txt`),
    fetchJson(`https://raw.githubusercontent.com/unicode-org/cldr-json/${CLDR_COMMIT}/cldr-json/cldr-annotations-full/annotations/zh/annotations.json`),
    fetchJson(`https://raw.githubusercontent.com/unicode-org/cldr-json/${CLDR_COMMIT}/cldr-json/cldr-annotations-derived-full/annotationsDerived/zh/annotations.json`)
  ])

  const flatPathByFolder = new Map()
  const metadataPaths = []
  for (const path of treePaths) {
    const metadataMatch = path.match(/^assets\/([^/]+)\/metadata\.json$/)
    if (metadataMatch) metadataPaths.push({ folder: metadataMatch[1], path })
    const flatMatch = path.match(/^assets\/([^/]+)\/(?:Default\/)?Flat\/([^/]+\.svg)$/)
    if (flatMatch && (!flatPathByFolder.has(flatMatch[1]) || path.includes('/Default/Flat/'))) flatPathByFolder.set(flatMatch[1], path)
  }

  let metadataItems
  try {
    metadataItems = JSON.parse(await readFile(metadataCachePath, 'utf8'))
  } catch {
    metadataItems = await mapLimit(metadataPaths, CONCURRENCY, async ({ folder, path }) => {
      const metadata = await fetchJson(rawFluentUrl(path))
      const flatPath = flatPathByFolder.get(folder)
      if (!flatPath || !metadata.unicode || !CATEGORY_BY_GROUP.has(metadata.group)) return null
      const id = normalizeUnicode(metadata.unicode)
      if (!id || hasSkinTone(id)) return null
      return { ...metadata, id, folder, flatPath }
    })
    await mkdir(dirname(metadataCachePath), { recursive: true })
    await writeFile(metadataCachePath, JSON.stringify(metadataItems), 'utf8')
  }

  const emojiTest = parseEmojiTest(emojiOrderSource)
  const order = emojiTest.order
  const annotations = mergeAnnotationMaps(cldrAnnotations(baseAnnotationsJson), cldrAnnotations(derivedAnnotationsJson))
  const candidateById = new Map()
  for (const candidate of metadataItems.filter(Boolean)) {
    if (!candidateById.has(candidate.id)) candidateById.set(candidate.id, candidate)
  }
  const flagFallbacks = emojiTest.entries
    .filter((entry) => entry.group === 'Flags' && !candidateById.has(entry.id) && entry.codePoints.length === 2 && entry.codePoints.every((item) => {
      const codePoint = Number.parseInt(item, 16)
      return codePoint >= 0x1f1e6 && codePoint <= 0x1f1ff
    }))
    .map((entry) => {
      const region = entry.codePoints.map((item) => String.fromCharCode(65 + Number.parseInt(item, 16) - 0x1f1e6)).join('')
      const annotation = annotations.get(entry.id)
      return {
        id: entry.id,
        glyph: entry.glyph,
        group: 'Flags',
        cldr: annotation?.label ?? `flag ${region}`,
        tts: annotation?.label ?? `flag ${region}`,
        keywords: annotation?.keywords ?? [],
        flagPngPath: `third_party/region-flags/png/${region}.png`
      }
    })
  for (const candidate of flagFallbacks) candidateById.set(candidate.id, candidate)

  const candidates = [...candidateById.values()].map((candidate) => ({
    ...candidate,
    order: order.get(candidate.id) ?? Number.MAX_SAFE_INTEGER,
    primaryCategory: CATEGORY_BY_GROUP.get(candidate.group),
    searchText: searchText(candidate, annotations.get(candidate.id))
  })).sort((left, right) => left.order - right.order || left.cldr.localeCompare(right.cldr))

  const legacyByUnicode = new Map()
  for (const key of legacy.keys) {
    const definition = legacy.definitions.get(key)
    if (!definition) continue
    const id = normalizeUnicode(definition.emoji)
    const keys = legacyByUnicode.get(id) ?? []
    keys.push(key)
    legacyByUnicode.set(id, keys)
  }

  const categorySelections = new Map()
  for (const [categoryId] of STANDARD_CATEGORIES) {
    categorySelections.set(categoryId, candidates.filter((item) => item.primaryCategory === categoryId))
  }

  const selectedEntries = STANDARD_CATEGORIES.flatMap(([categoryId]) => categorySelections.get(categoryId))
  if (new Set(selectedEntries.map((item) => item.id)).size !== selectedEntries.length) throw new Error('Standard category selections are not unique')

  const canonicalKeyById = new Map(selectedEntries.map((entry) => [entry.id, legacyByUnicode.get(entry.id)?.[0] ?? `emoji-u${entry.id}`]))
  const commonEntries = []
  const commonSeed = legacy.keys
    .map((key) => legacy.definitions.get(key))
    .filter(Boolean)
    .map((definition) => selectedEntries.find((entry) => entry.id === normalizeUnicode(definition.emoji)))
    .filter(Boolean)
  appendUnique(commonEntries, commonSeed, CURATED_CATEGORY_LIMITS.common)
  appendUnique(commonEntries, selectedEntries, CURATED_CATEGORY_LIMITS.common)
  const studyPool = selectedEntries.filter((entry) => ['objects', 'people', 'symbols', 'activity'].includes(entry.primaryCategory))
  const workPool = selectedEntries.filter((entry) => ['objects', 'people', 'symbols', 'travel', 'activity'].includes(entry.primaryCategory))
  const preferredEntries = (keys) => keys
    .map((key) => legacy.definitions.get(key))
    .filter(Boolean)
    .map((definition) => selectedEntries.find((entry) => entry.id === normalizeUnicode(definition.emoji)))
    .filter(Boolean)
  const studyEntries = []
  appendUnique(studyEntries, preferredEntries(STUDY_PREFERRED_KEYS), CURATED_CATEGORY_LIMITS.study)
  appendUnique(studyEntries, selectScored(studyPool, STUDY_PATTERNS, studyPool.length), CURATED_CATEGORY_LIMITS.study)
  const workEntries = []
  appendUnique(workEntries, preferredEntries(WORK_PREFERRED_KEYS), CURATED_CATEGORY_LIMITS.work)
  appendUnique(workEntries, selectScored(workPool, WORK_PATTERNS, workPool.length), CURATED_CATEGORY_LIMITS.work)

  categorySelections.set('common', commonEntries)
  categorySelections.set('study', studyEntries)
  categorySelections.set('work', workEntries)
  const categoryMembership = new Map(selectedEntries.map((entry) => [entry.id, new Set([entry.primaryCategory])]))
  for (const categoryId of ['common', 'study', 'work']) {
    for (const entry of categorySelections.get(categoryId)) categoryMembership.get(entry.id).add(categoryId)
  }

  const catalogEntries = selectedEntries.map((entry) => {
    const legacyKey = legacyByUnicode.get(entry.id)?.[0]
    const legacyDefinition = legacyKey ? legacy.definitions.get(legacyKey) : null
    const annotation = annotations.get(entry.id)
    const label = legacyDefinition?.label ?? annotation?.label ?? entry.tts ?? entry.cldr
    const keywords = [...new Set([
      ...(legacyDefinition?.keywords ?? []),
      ...(annotation?.keywords ?? []),
      ...(entry.keywords ?? []),
      entry.cldr,
      entry.tts
    ].filter(Boolean))]
    return {
      key: canonicalKeyById.get(entry.id),
      emoji: entry.glyph,
      assetId: entry.id,
      label,
      categories: CATEGORY_IDS.filter((categoryId) => categoryMembership.get(entry.id).has(categoryId)),
      keywords
    }
  })

  const categoryKeys = Object.fromEntries(CATEGORY_IDS.map((categoryId) => [
    categoryId,
    categorySelections.get(categoryId).map((entry) => canonicalKeyById.get(entry.id))
  ]))
  const legacyAssetIds = {}
  const legacyAssets = []
  for (const definition of legacy.definitions.values()) {
    const id = normalizeUnicode(definition.emoji)
    const candidate = candidateById.get(id)
    if (!candidate) continue
    legacyAssetIds[definition.key] = id
    legacyAssets.push(candidate)
  }

  const generated = {
    sources: [
      {
        name: 'Microsoft Fluent Emoji Flat',
        repository: 'https://github.com/microsoft/fluentui-emoji',
        commit: FLUENT_COMMIT,
        license: 'MIT'
      },
      {
        name: 'Noto region flags',
        repository: 'https://github.com/googlefonts/noto-emoji',
        commit: NOTO_COMMIT,
        license: 'Public Domain'
      }
    ],
    entries: catalogEntries,
    categoryKeys,
    legacyAssetIds
  }

  await mkdir(dirname(catalogOutputPath), { recursive: true })
  await writeFile(catalogOutputPath, `${JSON.stringify(generated, null, 2)}\n`, 'utf8')

  const assetsToDownload = [...new Map([...selectedEntries, ...legacyAssets].map((entry) => [entry.id, entry])).values()]
  if (!CATALOG_ONLY) {
    if (!emojiAssetRoot.startsWith(`${rendererAssetRoot}${sep}`)) throw new Error('Refusing to replace an asset directory outside src/renderer/assets')
    await rm(emojiAssetRoot, { recursive: true, force: true })
    await mkdir(emojiAssetRoot, { recursive: true })
    await mapLimit(assetsToDownload, CONCURRENCY, async (entry) => {
      let svg
      if (entry.flagPngPath) {
        const png = await fetchNotoFlag(entry.flagPngPath)
        svg = wrapFlagPng(png)
      } else {
        svg = await fetchText(rawFluentUrl(entry.flatPath))
        if (!svg.startsWith('<svg') || /<script|javascript:|<image\b/i.test(svg)) throw new Error(`Unsafe or invalid SVG for ${entry.id}`)
      }
      await writeFile(resolve(emojiAssetRoot, `${entry.id}.svg`), svg, 'utf8')
    })

    await mkdir(dirname(licenseOutputPath), { recursive: true })
    await writeFile(licenseOutputPath, await fetchText(rawFluentUrl('LICENSE')), 'utf8')
    await writeFile(notoFlagsLicenseOutputPath, await fetchText(rawNotoUrl('third_party/region-flags/LICENSE')), 'utf8')
  }
  process.stdout.write(JSON.stringify({ entries: catalogEntries.length, assets: assetsToDownload.length, categories: Object.fromEntries(Object.entries(categoryKeys).map(([key, value]) => [key, value.length])) }, null, 2))
}

if (REPAIR_FLAGS_ONLY) await repairInvalidFlagAssets()
else await main()
