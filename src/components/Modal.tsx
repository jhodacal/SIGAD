import React, { useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'

export function Modal({
  open,
  onClose,
  title,
  kicker = 'SIGAD UNAJ',
  wide = false,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  kicker?: string
  wide?: boolean
  children: React.ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-3 sm:p-5 overflow-hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${
          wide ? 'max-w-3xl' : 'max-w-xl'
        } rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden my-auto`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 bg-slate-50/70">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-unaj-600">{kicker}</div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition"
          >
            <X size={19} />
          </button>
        </div>
        <div className="p-5 max-h-[82vh] overflow-y-auto">{children}</div>
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = false,
  onClose,
  onConfirm,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} kicker="CONFIRMACIÓN REQUERIDA">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <AlertTriangle size={20} className="shrink-0 text-amber-600 mt-0.5" />
        <p className="leading-relaxed">{message}</p>
      </div>
      <div className="mt-5 flex justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-sm ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-unaj-700 hover:bg-unaj-800'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
