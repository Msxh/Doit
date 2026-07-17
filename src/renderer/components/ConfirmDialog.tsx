import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle } from 'lucide-react'

export interface ConfirmDialogOptions {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  tone?: 'primary' | 'danger'
}

interface PendingConfirmation extends ConfirmDialogOptions {
  resolve: (confirmed: boolean) => void
}

export function useConfirmDialog() {
  const [pending, setPending] = useState<PendingConfirmation | null>(null)
  const pendingRef = useRef<PendingConfirmation | null>(null)

  const settle = useCallback((confirmed: boolean) => {
    const current = pendingRef.current
    if (!current) return
    pendingRef.current = null
    setPending(null)
    current.resolve(confirmed)
  }, [])

  const confirm = useCallback((options: ConfirmDialogOptions) => new Promise<boolean>((resolve) => {
    pendingRef.current?.resolve(false)
    const next = { ...options, resolve }
    pendingRef.current = next
    setPending(next)
  }), [])

  useEffect(() => () => {
    pendingRef.current?.resolve(false)
    pendingRef.current = null
  }, [])

  return {
    confirm,
    dialog: pending ? <ConfirmDialog options={pending} onConfirm={() => settle(true)} onCancel={() => settle(false)} /> : null
  }
}

function ConfirmDialog({ options, onConfirm, onCancel }: { options: ConfirmDialogOptions; onConfirm: () => void; onCancel: () => void }) {
  const titleId = useId()
  const messageId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const frame = requestAnimationFrame(() => cancelRef.current?.focus())
    return () => {
      cancelAnimationFrame(frame)
      requestAnimationFrame(() => previous?.isConnected && previous.focus())
    }
  }, [])

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onCancel(); return }
    if (event.key !== 'Tab') return
    const buttons = [...(dialogRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
    if (!buttons.length) return
    const first = buttons[0]
    const last = buttons.at(-1)!
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  const danger = options.tone === 'danger'
  return createPortal(<div className="modal-layer confirm-dialog-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
    <div ref={dialogRef} className={`confirm-dialog${danger ? ' danger' : ''}`} role={danger ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby={titleId} aria-describedby={messageId} onKeyDown={onKeyDown}>
      <div className="confirm-dialog-copy">
        {danger && <span className="confirm-dialog-icon" aria-hidden="true"><AlertTriangle size={19} /></span>}
        <div><h2 id={titleId}>{options.title}</h2><p id={messageId}>{options.message}</p></div>
      </div>
      <div className="confirm-dialog-actions">
        <button type="button" className={danger ? 'danger-button' : 'primary-button'} onClick={onConfirm}>{options.confirmLabel ?? '确定'}</button>
        <button ref={cancelRef} type="button" className="secondary-button" onClick={onCancel}>{options.cancelLabel ?? '取消'}</button>
      </div>
    </div>
  </div>, document.body)
}
