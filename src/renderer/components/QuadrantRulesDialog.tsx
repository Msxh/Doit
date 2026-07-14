import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { X } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
}

export default function QuadrantRulesDialog({ open, onClose }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) requestAnimationFrame(() => closeRef.current?.focus())
  }, [open])

  if (!open) return null

  const onLayerClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) onClose()
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const focusable = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])]
    if (focusable.length === 0) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  return (
    <div className="quadrant-rules-layer" onMouseDown={onLayerClick}>
      <div ref={dialogRef} className="quadrant-rules-dialog" role="dialog" aria-modal="true" aria-labelledby="quadrant-rules-title" onKeyDown={onKeyDown}>
        <button ref={closeRef} className="quadrant-rules-close" onClick={onClose} aria-label="关闭四象限规则说明"><X size={17} /></button>
        <span className="quadrant-rules-kicker">Eisenhower Matrix</span>
        <h2 id="quadrant-rules-title">四象限规则</h2>
        <p>高优先级代表重要，今天或逾期代表紧急。</p>
        <div className="quadrant-rules-grid" aria-label="四象限含义">
          <span className="urgent-important"><i>I</i>重要且紧急</span>
          <span className="important"><i>II</i>重要不紧急</span>
          <span className="urgent"><i>III</i>不重要但紧急</span>
          <span className="later"><i>IV</i>不重要不紧急</span>
        </div>
      </div>
    </div>
  )
}
