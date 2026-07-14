import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useAppStore } from '../store'

export default function Toast() {
  const toast = useAppStore((state) => state.toast)
  const showToast = useAppStore((state) => state.showToast)
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => showToast(null), 4500)
    return () => clearTimeout(timer)
  }, [toast])
  if (!toast) return null
  return (
    <div className="toast" role="status" aria-live="polite">
      <span>{toast.message}</span>
      {toast.action && <button onClick={() => { toast.action?.(); showToast(null) }}>{toast.actionLabel ?? '撤销'}</button>}
      <button className="toast-close" onClick={() => showToast(null)} aria-label="关闭提示"><X size={15} /></button>
    </div>
  )
}

