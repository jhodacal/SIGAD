import React from 'react'
import { useAcademic } from '../context/AcademicContext'

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  action?: React.ReactNode
}) {
  const { db } = useAcademic()
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-unaj-600 mb-1">{eyebrow || `SIGAD UNAJ · PERIODO ${db.activePeriodCode}`}</div>
        <h1 className="text-2xl sm:text-[26px] font-bold text-slate-900 tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-slate-600 mt-1 max-w-2xl">{subtitle}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </div>
  )
}
