import type { AppErrorCode } from '../src/shared/types'

export class AppException extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = 'AppException'
  }
}

