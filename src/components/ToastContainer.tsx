import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useAcademic } from '../context/AcademicContext'

export function ToastContainer() {
  const { toasts, dismissToast } = useAcademic()
  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]" role="status" aria-live="polite">
      {toasts.map((t) => {
        const style =
          t.type === 'error'
            ? 'bg-rose-950 text-white border-rose-800'
            : t.type === 'warning'
              ? 'bg-amber-950 text-white border-amber-800'
              : t.type === 'info'
                ? 'bg-unaj-900 text-white border-unaj-700'
                : 'bg-emerald-950 text-white border-emerald-800'
        const Icon =
          t.type === 'error'
            ? XCircle
            : t.type === 'warning'
              ? AlertTriangle
              : t.type === 'info'
                ? Info
                : CheckCircle2

        return (
          <div
            key={t.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-xl ${style}`}
          >
            <Icon size={18} className="shrink-0" />
            <span className="flex-1 leading-snug">{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Cerrar notificación"
              className="opacity-70 hover:opacity-100"
            >
              <X size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
