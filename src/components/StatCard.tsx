import { LucideIcon } from 'lucide-react'

const COLOR_MAP: Record<string, { bg: string; text: string; bar: string }> = {
  blue: { bg: 'bg-unaj-100', text: 'text-unaj-700', bar: 'bg-unaj-600' },
  sky: { bg: 'bg-sky-100', text: 'text-sky-700', bar: 'bg-sky-500' },
  amber: { bg: 'bg-amber-100', text: 'text-amber-700', bar: 'bg-amber-500' },
  emerald: { bg: 'bg-emerald-100', text: 'text-emerald-700', bar: 'bg-emerald-500' },
  indigo: { bg: 'bg-indigo-100', text: 'text-indigo-700', bar: 'bg-indigo-600' },
  rose: { bg: 'bg-rose-100', text: 'text-rose-700', bar: 'bg-rose-500' },
}

export function StatCard({
  label,
  value,
  suffix,
  note,
  icon: Icon,
  color = 'blue',
  badge,
  progress,
  onClick,
}: {
  label: string
  value: string | number
  suffix?: string
  note: string
  icon: LucideIcon
  color?: string
  badge?: string
  progress?: number
  onClick?: () => void
}) {
  const tone = COLOR_MAP[color] || COLOR_MAP.blue
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`institutional-card p-4 sm:p-5 text-left w-full ${
        onClick ? 'institutional-card-hover focus:outline-none focus:ring-2 focus:ring-unaj-500' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center ${tone.bg} ${tone.text}`}>
          <Icon size={19} />
        </div>
        {badge && (
          <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
            {badge}
          </span>
        )}
      </div>
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 flex items-baseline gap-1.5">
        <span className="text-2xl font-extrabold text-slate-900 tracking-tight">{value}</span>
        {suffix && <span className="text-xs font-semibold text-slate-500">{suffix}</span>}
      </div>
      {progress !== undefined && (
        <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div className={`h-full rounded-full transition-all ${tone.bar}`} style={{ width: `${Math.min(100, progress)}%` }} />
        </div>
      )}
      <div className="mt-2 text-xs text-slate-500">{note}</div>
    </Wrapper>
  )
}
