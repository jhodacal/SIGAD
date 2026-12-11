import React, { useState } from 'react'
import {
  AlertTriangle,
  BookMarked,
  Check,
  Clock3,
  FileCheck2,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { DirectorNavPage } from '../../types/academic'
import { calculateSyllabusProgress, calculateTeacherWeeklyHours } from '../../utils/calculations'
import { ReportsPage } from '../docente/ReportsPage'

export function DirectorPage({ activePage }: { activePage: DirectorNavPage }) {
  const { db, assignTeacher, reviewSyllabus, reviewActByDirector } = useAcademic()
  const [observeModal, setObserveModal] = useState<{ id: string; name: string } | null>(null)
  const [obsText, setObsText] = useState('')
  const [workloadError, setWorkloadError] = useState<string | null>(null)

  const activeSections = db.sections.filter((s) => s.periodCode === db.activePeriodCode)

  if (activePage === 'Rendimiento y reportes') {
    return <ReportsPage />
  }

  if (activePage === 'Panel directivo') {
    const approvedSyl = db.syllabi.filter((s) => s.status === 'Aprobado').length
    const closedActs = db.acts.filter((a) => a.status === 'Cerrada').length
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="DIRECCIÓN / JEFATURA DE DEPARTAMENTO"
          title="Panel directivo académico"
          subtitle="Supervisa la carga horaria docente, aprueba sílabos, revisa actas y monitorea el rendimiento por asignatura."
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Docentes activos" value={db.teachers.length} note={`Periodo ${db.activePeriodCode}`} icon={Scale} color="blue" />
          <StatCard label="Secciones programadas" value={activeSections.length} note="Con asignación docente" icon={Clock3} color="indigo" />
          <StatCard label="Sílabos aprobados" value={`${approvedSyl}/${db.syllabi.length}`} note="Control curricular" icon={BookMarked} color="sky" />
          <StatCard label="Actas cerradas" value={`${closedActs}/${db.acts.length}`} note="Cierre del periodo" icon={FileCheck2} color="emerald" />
        </div>

        {/* Teacher Max Hours Control Card */}
        <section className="institutional-card p-5 space-y-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              CONTROL DE HORAS MÁXIMAS
            </div>
            <h2 className="text-lg font-bold text-slate-900">Ocupación de carga lectiva docente</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {db.teachers.map((t) => {
              const hrs = calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)
              const pct = Math.round((hrs / t.maxWeeklyHours) * 100)
              return (
                <div key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{t.fullName}</div>
                      <div className="text-xs text-slate-500">{t.category} · {t.school}</div>
                    </div>
                    <StatusBadge status={pct >= 90 ? 'Al límite' : 'Conforme'} />
                  </div>
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-600">Horas asignadas</span>
                    <span className="text-unaj-900">{hrs} / {t.maxWeeklyHours} h máx.</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${pct >= 95 ? 'bg-amber-500' : 'bg-unaj-700'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </div>
    )
  }

  if (activePage === 'Carga académica') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="JEFATURA DE DEPARTAMENTO"
          title="Asignación de carga académica"
          subtitle="Asigna o reasigna secciones a docentes aplicando validación automática del límite máximo de horas semanales."
        />

        {workloadError && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between gap-3 text-sm text-rose-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle size={18} className="text-rose-600 shrink-0" />
              <span className="font-semibold">{workloadError}</span>
            </div>
            <button type="button" onClick={() => setWorkloadError(null)} className="text-rose-700">
              <X size={16} />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {db.teachers.map((t) => {
            const hrs = calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)
            const pct = Math.round((hrs / t.maxWeeklyHours) * 100)
            return (
              <div key={t.id} className="institutional-card p-4 space-y-2">
                <div className="font-bold text-sm text-slate-900">{t.shortName}</div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">Carga lectiva</span>
                  <strong className="text-unaj-900">{hrs} / {t.maxWeeklyHours} h ({pct}%)</strong>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-unaj-700 rounded-full" style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
              </div>
            )
          })}
        </div>

        <div className="institutional-card p-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-3">Asignatura</th>
                <th className="py-3 px-3">Sección</th>
                <th className="py-3 px-3">Horas/sem</th>
                <th className="py-3 px-3">Aula</th>
                <th className="py-3 px-3">Docente asignado (Control de tope máximo)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {activeSections.map((sec) => {
                const sub = db.subjects.find((s) => s.id === sec.subjectId)
                return (
                  <tr key={sec.id}>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{sub?.name}</div>
                      <div className="text-xs text-slate-500">{sub?.code} · {sub?.school}</div>
                    </td>
                    <td className="py-3 px-3 font-semibold">{sec.section}</td>
                    <td className="py-3 px-3 font-bold text-unaj-800">{sub?.weeklyHours} h</td>
                    <td className="py-3 px-3 text-xs">{sec.room}</td>
                    <td className="py-3 px-3">
                      <select
                        value={sec.teacherId}
                        aria-label={`Asignar docente a ${sub?.name}`}
                        onChange={async (e) => {
                          setWorkloadError(null)
                          const res = await assignTeacher(sec.id, e.target.value)
                          if (!res.ok && res.error) {
                            setWorkloadError(res.error)
                          }
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
                      >
                        {db.teachers.map((t) => {
                          const hrs = calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)
                          return (
                            <option key={t.id} value={t.id}>
                              {t.fullName} ({hrs}/{t.maxWeeklyHours}h)
                            </option>
                          )
                        })}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  if (activePage === 'Revisión de sílabos') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="DIRECCIÓN DE ESCUELA"
          title="Revisión y aprobación de sílabos"
          subtitle="Evalúa la completitud de los sílabos enviados por los docentes para aprobarlos u observarlos."
        />

        <div className="institutional-card p-5 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-3">Curso</th>
                <th className="py-3 px-3">Docente</th>
                <th className="py-3 px-3">Completitud</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-3 text-right">Dictamen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {db.syllabi.map((syl) => {
                const sec = db.sections.find((s) => s.id === syl.sectionId)
                const sub = db.subjects.find((s) => s.id === sec?.subjectId)
                const teacher = db.teachers.find((t) => t.id === sec?.teacherId)
                const pct = calculateSyllabusProgress(syl)
                return (
                  <tr key={syl.id}>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{sub?.name}</div>
                      <div className="text-xs text-slate-500">{sub?.code} · Sec. {sec?.section}</div>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium">{teacher?.shortName}</td>
                    <td className="py-3 px-3 font-bold text-unaj-800">{pct}%</td>
                    <td className="py-3 px-3"><StatusBadge status={syl.status} /></td>
                    <td className="py-3 px-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => reviewSyllabus(syl.id, 'Aprobado')}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Check size={13} /> Aprobar
                      </button>
                      <button
                        type="button"
                        onClick={() => setObserveModal({ id: syl.id, name: sub?.name || '' })}
                        className="rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-bold"
                      >
                        Observar
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <Modal open={Boolean(observeModal)} onClose={() => setObserveModal(null)} title={`Observar sílabo · ${observeModal?.name || ''}`}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!observeModal) return
              const ok = await reviewSyllabus(observeModal.id, 'Observado', obsText)
              if (ok) {
                setObserveModal(null)
                setObsText('')
              }
            }}
            className="space-y-3"
          >
            <label className="block text-xs font-bold text-slate-700">
              Observaciones para el docente
              <textarea required rows={3} value={obsText} onChange={(e) => setObsText(e.target.value)} placeholder="Detalla los ajustes requeridos..." className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setObserveModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-bold">Enviar observación</button>
            </div>
          </form>
        </Modal>
      </div>
    )
  }

  // Control de actas
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="CONTROL ACADÉMICO"
        title="Control de actas de calificaciones"
        subtitle="Supervisa el estado de cierre y validación de actas de todas las secciones."
      />
      <div className="institutional-card p-5 overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
              <th className="py-3 px-3">Curso / Sección</th>
              <th className="py-3 px-3">Docente</th>
              <th className="py-3 px-3">Estado</th>
              <th className="py-3 px-3">Verificación</th>
              <th className="py-3 px-3 text-right">Revisión</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {db.acts.map((act) => {
              const sec = db.sections.find((s) => s.id === act.sectionId)
              const sub = db.subjects.find((s) => s.id === sec?.subjectId)
              const teacher = db.teachers.find((t) => t.id === sec?.teacherId)
              return (
                <tr key={act.id}>
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900">{sub?.name}</div>
                    <div className="text-xs text-slate-500">Sec. {sec?.section} · {act.periodCode}</div>
                  </td>
                  <td className="py-3 px-3 text-xs">{teacher?.shortName}</td>
                  <td className="py-3 px-3"><StatusBadge status={act.status} /></td>
                  <td className="py-3 px-3 text-xs font-mono text-emerald-700">
                    {act.verificationCode ? (
                      <span className="inline-flex items-center gap-1 font-bold">
                        <ShieldCheck size={13} /> {act.verificationCode}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="py-3 px-3 text-right space-x-2">
                    {act.status !== 'Cerrada' && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewActByDirector(act.id, 'Lista para cierre')}
                          className="rounded-lg bg-unaj-800 text-white px-2.5 py-1 text-xs font-bold"
                        >
                          Habilitar cierre
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewActByDirector(act.id, 'Observada', 'Verificación solicitada por Dirección de Escuela.')}
                          className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-2.5 py-1 text-xs font-bold"
                        >
                          Observar
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
