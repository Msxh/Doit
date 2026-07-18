import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useAppStore } from '../store'

export default function Toast() {
  const toast = useAppStore((state) => state.toast)
  const showToast = useAppStore((state) => state.showToast)
  const dismiss = () => showToast(null)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => showToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  if (!toast) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{toast.message}</span>
      {toast.action && <button type="button" onClick={() => { toast.action?.(); dismiss() }}>{toast.actionLabel ?? '撤销'}</button>}
      <button type="button" className="toast-close" onMouseDown={dismiss} onClick={dismiss} aria-label="关闭提示"><X size={15} /></button>
    </div>
  )
}

