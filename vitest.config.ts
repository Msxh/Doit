import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(root, 'src/shared'),
      '@renderer': resolve(root, 'src/renderer')
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    maxWorkers: 4,
    testTimeout: 10_000,
    setupFiles: ['./src/test/setup.ts']
  }
})
