type Variant = 'success' | 'warning' | 'error' | 'info' | 'neutral'

const STATUS_VARIANT: Record<string, Variant> = {
  Aprobado: 'success',
  Publicado: 'success',
  'En curso': 'success',
  Activa: 'success',
  Activo: 'success',
  Cerrada: 'success',
  Completada: 'success',
  Presente: 'success',
  Calificada: 'success',
  Conforme: 'success',
  Regular: 'success',
  'Pendiente de revisión': 'warning',
  'En evaluación': 'warning',
  Tardanza: 'warning',
  'Al límite': 'warning',
  Observado: 'error',
  Observada: 'error',
  Falta: 'error',
  Desaprobado: 'error',
  Excedido: 'error',
  'En riesgo': 'error',
  Suspendida: 'error',
  Retirado: 'error',
  'Lista para cierre': 'info',
  Justificado: 'info',
  Programada: 'info',
  Planificado: 'info',
  Borrador: 'neutral',
  Finalizado: 'neutral',
  Cerrado: 'neutral',
  Pendiente: 'neutral',
}

const STYLES: Record<Variant, string> = {
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  error: 'bg-rose-50 text-rose-700 border-rose-200',
  info: 'bg-sky-50 text-sky-700 border-sky-200',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200',
}

const DOTS: Record<Variant, string> = {
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-rose-500',
  info: 'bg-sky-500',
  neutral: 'bg-slate-400',
}

export function StatusBadge({ status, className = '' }: { status: string; className?: string }) {
  const variant = STATUS_VARIANT[status] || 'neutral'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STYLES[variant]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${DOTS[variant]}`} aria-hidden="true" />
      {status}
    </span>
  )
}
