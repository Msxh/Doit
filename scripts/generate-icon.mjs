import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const resources = join(projectRoot, 'resources')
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
  const applicationIcoBuffer = await createIcoBuffer(
    join(resources, 'icon.svg'),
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
