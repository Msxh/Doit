import type { DoitAPI } from '../shared/types'

declare global {
  interface Window {
    doit: DoitAPI
  }
}

export {}

