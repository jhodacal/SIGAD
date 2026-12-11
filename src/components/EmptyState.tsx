import { Loader2, LucideIcon, SearchX } from 'lucide-react'

export function EmptyState({
  icon: Icon = SearchX,
  title,
  description,
  action,
}: {
  icon?: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-4">
      <div className="h-12 w-12 rounded-2xl bg-unaj-50 text-unaj-600 flex items-center justify-center mb-3">
        <Icon size={22} />
      </div>
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function LoadingState({ label = 'Cargando información académica...' }: { label?: string }) {
  return (
    <div className="min-h-[260px] flex flex-col items-center justify-center gap-3 text-slate-600">
      <Loader2 size={28} className="animate-spin text-unaj-700" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  )
}
