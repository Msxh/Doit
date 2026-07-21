import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const resources = join(projectRoot, 'resources')
const applicationSvg = join(resources, 'icon.svg')
const applicationColors = join(resources, 'app-icon-colors.json')
const generated = join(resources, 'generated')
const generatedStaging = join(resources, '.generated-staging')
const applicationIco = join(resources, 'icon.ico')
const trayIco = join(resources, 'tray-icon.ico')
const applicationIcoTemp = join(resources, '.icon.ico.tmp')
const trayIcoTemp = join(resources, '.tray-icon.ico.tmp')
const applicationSizes = [16, 24, 32, 48, 64, 128, 256]
const traySizes = [16, 20, 24, 32, 40, 48]

async function createIcoBuffer(source, sizes, pngDirectory, pngPrefix) {
  await mkdir(pngDirectory, { recursive: true })
  const pngs = []
  for (const size of sizes) {
    const target = join(pngDirectory, `${pngPrefix}-${size}.png`)
    await sharp(source).resize(size, size).png().toFile(target)
    pngs.push(target)
  }
  return pngToIco(pngs)
}

async function cleanTemporaryOutputs() {
  await rm(generatedStaging, { recursive: true, force: true })
  await rm(applicationIcoTemp, { force: true })
  await rm(trayIcoTemp, { force: true })
}

await cleanTemporaryOutputs()
try {
  const applicationSvgTemplate = await readFile(applicationSvg, 'utf8')
  const appIconColors = JSON.parse(await readFile(applicationColors, 'utf8'))
  const applicationIcoBuffer = await createIcoBuffer(
    applicationSvg,
    applicationSizes,
    generatedStaging,
    'icon'
  )
  const trayIcoBuffer = await createIcoBuffer(
    join(resources, 'tray-icon.svg'),
    traySizes,
    join(generatedStaging, 'tray'),
    'tray-icon'
  )

  const appIconDirectory = join(generatedStaging, 'app-icons')
  await mkdir(appIconDirectory, { recursive: true })
  for (const [name, color] of Object.entries(appIconColors)) {
    const variantSvg = Buffer.from(applicationSvgTemplate.replaceAll(appIconColors.default, color))
    const variantIcoBuffer = await createIcoBuffer(
      variantSvg,
      applicationSizes,
      join(appIconDirectory, 'png', name),
      `app-icon-${name}`
    )
    await writeFile(join(appIconDirectory, `${name}.ico`), variantIcoBuffer)
  }

  await writeFile(applicationIcoTemp, applicationIcoBuffer)
  await writeFile(trayIcoTemp, trayIcoBuffer)

  await rm(generated, { recursive: true, force: true })
  await rename(generatedStaging, generated)
  await rm(applicationIco, { force: true })
  await rename(applicationIcoTemp, applicationIco)
  await rm(trayIco, { force: true })
  await rename(trayIcoTemp, trayIco)
} finally {
  await cleanTemporaryOutputs()
}
