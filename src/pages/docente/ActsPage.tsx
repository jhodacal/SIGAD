import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  Pencil,
  ShieldCheck,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { ActRecord } from '../../types/academic'
import { calculateStudentAverage } from '../../utils/calculations'
import { downloadInstitutionalDocument } from '../../utils/exporters'

export function ActsPage({ initialSectionId }: { initialSectionId?: string }) {
  const {
    db,
    currentTeacher,
    backendConnected,
    confirmAct,
    requestActCorrection,
    closeAct,
    notify,
  } = useAcademic()

  const [reviewAct, setReviewAct] = useState<ActRecord | null>(() =>
    initialSectionId ? db.acts.find((a) => a.sectionId === initialSectionId) || null : null
  )

  useEffect(() => {
    if (initialSectionId) {
      const match = db.acts.find((a) => a.sectionId === initialSectionId)
      if (match) setReviewAct(match)
    }
  }, [initialSectionId, db.acts])
  const [closeTarget, setCloseTarget] = useState<ActRecord | null>(null)
  const [correctionTarget, setCorrectionTarget] = useState<ActRecord | null>(null)
  const [correctionNote, setCorrectionNote] = useState('')
  const [signatureConfirm, setSignatureConfirm] = useState(false)
  const [justClosedSeal, setJustClosedSeal] = useState<string | null>(null)

  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode),
    [db.sections, currentTeacher.id, db.activePeriodCode]
  )

  const teacherActs = useMemo(() => {
    const allowed = new Set(teacherSections.map((s) => s.id))
    return db.acts.filter((a) => allowed.has(a.sectionId))
  }, [db.acts, teacherSections])

  const getActContext = (act: ActRecord) => {
    const sec = db.sections.find((s) => s.id === act.sectionId)
    const sub = db.subjects.find((s) => s.id === sec?.subjectId)
    const evals = sec ? db.evaluations.filter((e) => e.sectionId === sec.id) : []
    const gradeState = sec ? db.gradeStates[sec.id] : undefined
    const totalWeight = evals.reduce((sum, ev) => sum + Number(ev.weight || 0), 0)
    const enrolled = sec
      ? sec.enrolledStudentIds
          .map((id) => db.students.find((st) => st.id === id))
          .filter((st): st is NonNullable<typeof st> => Boolean(st))
      : []
    let missingGrades = 0
    const students = enrolled.map((st) => {
      evals.forEach((ev) => {
        const raw = gradeState?.scores[st.id]?.[ev.id]
        if (raw === '' || raw === undefined || raw === null || !Number.isFinite(Number(raw))) {
          missingGrades++
        }
      })
      return {
        student: st,
        ...calculateStudentAverage(st.id, evals, gradeState),
      }
    })
    return {
      sec: sec!,
      sub: sub || { id: '', code: '—', name: 'Asignatura no disponible', school: '', faculty: '', semester: '', credits: 0, weeklyHours: 0, theoryHours: 0, practiceHours: 0, status: 'Inactivo' as const },
      evals,
      totalWeight,
      missingGrades,
      students,
    }
  }

  const handleDownloadAct = (act: ActRecord) => {
    const { sec, sub, students } = getActContext(act)
    if (backendConnected) {
      window.open(
        `/api/reports/export?type=actas_notas&format=pdf&period=${encodeURIComponent(act.periodCode)}&sectionId=${encodeURIComponent(sec.id)}`,
        '_blank'
      )
      notify(`Acta de ${sub.name} descargada en PDF`)
      return
    }
    downloadInstitutionalDocument({
      filename: `Acta_${sub.code}_Sec${sec.section}_${act.periodCode}.html`,
      title: `Acta Oficial de Calificaciones — ${sub.name}`,
      subtitle: `Sección ${sec.section} · Estado: ${act.status}`,
      period: act.periodCode,
      author: currentTeacher.fullName,
      metadata: [
        ['Código', sub.code],
        ['Asignatura', sub.name],
        ['Estudiantes', String(students.length)],
        ['Código verificación', act.verificationCode || 'Borrador'],
      ],
      headers: ['Código', 'Apellidos y nombres', 'Promedio final', 'Estado'],
      rows: students.map((row) => [
        row.student.code,
        row.student.fullName,
        row.average !== null ? row.average.toFixed(1) : '—',
        row.status,
      ]),
    })
    notify(`Acta de ${sub.name} descargada`)
  }

  const handleCloseActSubmit = async () => {
    if (!closeTarget) return
    const { sub } = getActContext(closeTarget)
    const ok = await closeAct(closeTarget.id)
    if (ok) {
      setJustClosedSeal(sub.name)
      setCloseTarget(null)
      setSignatureConfirm(false)
    }
  }

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!correctionTarget) return
    const ok = await requestActCorrection(correctionTarget.id, correctionNote)
    if (ok) {
      setCorrectionTarget(null)
      setCorrectionNote('')
    }
  }

  const pendingCount = teacherActs.filter((a) => a.status === 'Pendiente de revisión').length
  const observedCount = teacherActs.filter((a) => a.status === 'Observada').length
  const readyCount = teacherActs.filter((a) => a.status === 'Lista para cierre').length
  const closedCount = teacherActs.filter((a) => a.status === 'Cerrada').length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Actas"
        subtitle="Revisa las calificaciones finales, valida la conformidad y realiza el cierre oficial de actas del periodo."
        action={
          <button
            type="button"
            onClick={() => {
              if (backendConnected) {
                window.open(`/api/reports/export?type=actas_notas&format=pdf&period=${encodeURIComponent(db.activePeriodCode)}`, '_blank')
              }
              notify('Resumen consolidado de actas descargado')
            }}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 inline-flex items-center gap-2"
          >
            <Download size={16} /> Descargar resumen
          </button>
        }
      />

      {justClosedSeal && (
        <div className="unaj-seal rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <div className="text-base font-extrabold text-emerald-900">Acta cerrada correctamente</div>
              <div className="text-xs sm:text-sm text-emerald-800">
                El acta de <strong>{justClosedSeal}</strong> quedó firmada, sellada e inmovilizada para el periodo {db.activePeriodCode}.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setJustClosedSeal(null)}
            className="text-xs font-bold text-emerald-800 underline self-start sm:self-center"
          >
            Ocultar sello
          </button>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Pendiente de revisión" value={pendingCount} note="Requiere conformidad" icon={Clock3} color="amber" />
        <StatCard label="Observadas" value={observedCount} note="Con correcciones" icon={AlertTriangle} color="rose" />
        <StatCard label="Listas para cierre" value={readyCount} note="Aprobadas para firma" icon={CheckCheck} color="blue" />
        <StatCard label="Actas cerradas" value={closedCount} note={`De ${teacherActs.length} asignaturas`} icon={ShieldCheck} color="emerald" />
      </div>

      {/* Acts Table */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              PERIODO ACADÉMICO {db.activePeriodCode}
            </div>
            <h2 className="text-lg font-bold text-slate-900">Actas de evaluación</h2>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {closedCount}/{teacherActs.length} cerradas
          </span>
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Curso</th>
                <th className="py-3 px-3">Sección</th>
                <th className="py-3 px-3">Periodo</th>
                <th className="py-3 px-3">Estudiantes</th>
                <th className="py-3 px-3">Fecha generación</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {teacherActs.map((act) => {
                const { sec, sub } = getActContext(act)
                return (
                  <tr key={act.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{sub.name}</div>
                      <div className="text-xs text-slate-500">{sub.code}</div>
                      {act.status === 'Cerrada' && act.verificationCode && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <ShieldCheck size={11} /> Acta cerrada correctamente · {act.verificationCode}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-semibold">{sec.section}</td>
                    <td className="py-3 px-3 text-xs font-semibold">{act.periodCode}</td>
                    <td className="py-3 px-3">{sec.enrolledStudentIds.length}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{act.generatedDate}</td>
                    <td className="py-3 px-3">
                      <StatusBadge status={act.status} />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Revisar acta y calificaciones"
                          onClick={() => setReviewAct(act)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          <Eye size={14} /> Revisar
                        </button>
                        <button
                          type="button"
                          title="Descargar acta"
                          onClick={() => handleDownloadAct(act)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          <Download size={14} />
                        </button>
                        {act.status !== 'Cerrada' && (
                          <button
                            type="button"
                            disabled={act.status !== 'Lista para cierre'}
                            title={
                              act.status === 'Lista para cierre'
                                ? 'Firmar y cerrar acta'
                                : 'Primero revisa y confirma el acta para habilitar su cierre'
                            }
                            onClick={() => {
                              setSignatureConfirm(false)
                              setCloseTarget(act)
                            }}
                            className="rounded-lg bg-unaj-800 hover:bg-unaj-900 disabled:opacity-45 px-2.5 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1"
                          >
                            <ShieldCheck size={14} /> Cerrar acta
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {teacherActs.map((act) => {
            const { sec, sub } = getActContext(act)
            return (
              <div key={act.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{sub.name}</div>
                    <div className="text-xs text-slate-500">
                      {sub.code} · Sec. {sec.section} · {sec.enrolledStudentIds.length} est.
                    </div>
                  </div>
                  <StatusBadge status={act.status} />
                </div>
                {act.status === 'Cerrada' && (
                  <div className="unaj-seal rounded-lg px-2.5 py-1.5 text-xs font-bold flex items-center gap-1.5">
                    <ShieldCheck size={14} /> Acta cerrada correctamente ({act.verificationCode})
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReviewAct(act)}
                    className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-bold text-slate-700"
                  >
                    Revisar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadAct(act)}
                    className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-bold text-slate-700"
                  >
                    Descargar
                  </button>
                  {act.status !== 'Cerrada' && (
                    <button
                      type="button"
                      disabled={act.status !== 'Lista para cierre'}
                      onClick={() => {
                        setSignatureConfirm(false)
                        setCloseTarget(act)
                      }}
                      className="flex-1 rounded-lg bg-unaj-800 disabled:opacity-45 text-white py-1.5 text-xs font-bold"
                    >
                      Cerrar
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Review Act & Grades Modal */}
      <Modal
        open={Boolean(reviewAct)}
        onClose={() => setReviewAct(null)}
        title={reviewAct ? `Revisión de acta · ${getActContext(reviewAct).sub.name}` : 'Revisión de acta'}
        kicker="CALIFICACIONES DEL ACTA"
        wide
      >
        {reviewAct && (() => {
          const { sec, students } = getActContext(reviewAct)
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-unaj-50 border border-unaj-100 p-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Sección</span>
                  <strong className="text-slate-900">{sec.section}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Periodo</span>
                  <strong className="text-slate-900">{reviewAct.periodCode}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Matriculados</span>
                  <strong className="text-slate-900">{students.length}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Estado</span>
                  <StatusBadge status={reviewAct.status} />
                </div>
              </div>

              {reviewAct.observationNote && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                  <strong>Observación registrada:</strong> {reviewAct.observationNote}
                </div>
              )}

              {reviewAct.status === 'Cerrada' && (
                <div className="unaj-seal rounded-xl p-3.5 text-xs flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-bold">
                    <ShieldCheck size={18} />
                    <span>Acta cerrada correctamente</span>
                  </div>
                  <span>
                    Firmado por {reviewAct.signedBy} · {reviewAct.signedAt} · {reviewAct.verificationCode}
                  </span>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {students.map((row) => (
                  <div key={row.student.id} className="px-4 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">{row.student.fullName}</div>
                      <div className="text-[11px] font-mono text-slate-500">{row.student.code}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <strong className={row.average !== null && row.average < 11 ? 'text-rose-600' : 'text-unaj-900'}>
                        {row.average !== null ? row.average.toFixed(1) : '—'}
                      </strong>
                      <StatusBadge status={row.status} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleDownloadAct(reviewAct)}
                  className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Download size={14} /> Descargar acta
                </button>
                {reviewAct.status !== 'Cerrada' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setCorrectionTarget(reviewAct)
                        setReviewAct(null)
                      }}
                      className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 inline-flex items-center gap-1.5"
                    >
                      <Pencil size={14} /> Solicitar corrección
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await confirmAct(reviewAct.id)
                        setReviewAct(null)
                      }}
                      className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Check size={14} /> Confirmar acta
                    </button>
                  </>
                )}
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Close & Sign Act Confirmation Modal (Exact Prompt Text) */}
      <Modal
        open={Boolean(closeTarget)}
        onClose={() => setCloseTarget(null)}
        title={closeTarget ? `Cerrar acta · ${getActContext(closeTarget).sub.name}` : 'Cerrar acta'}
        kicker="FIRMA Y VALIDACIÓN DEFINITIVA"
      >
        {closeTarget && (() => {
          const ctx = getActContext(closeTarget)
          const blockers: string[] = []
          if (closeTarget.status !== 'Lista para cierre') {
            blockers.push('El acta debe estar en estado "Lista para cierre".')
          }
          if (ctx.evals.length === 0) {
            blockers.push('No existen evaluaciones registradas para esta sección.')
          } else if (ctx.totalWeight !== 100) {
            blockers.push(`La suma de ponderaciones es ${ctx.totalWeight}% (debe ser 100%).`)
          }
          if (ctx.missingGrades > 0) {
            blockers.push(`Faltan ${ctx.missingGrades} calificaciones por registrar antes del cierre oficial.`)
          }
          const canClose = blockers.length === 0

          return (
            <div className="space-y-4">
              {blockers.length > 0 ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-1.5 text-xs text-rose-900">
                  <div className="font-bold flex items-center gap-2 text-sm text-rose-800">
                    <AlertTriangle size={18} className="shrink-0 text-rose-600" />
                    Requisitos pendientes para cerrar el acta
                  </div>
                  <ul className="list-disc pl-5 space-y-1">
                    {blockers.map((msg) => (
                      <li key={msg}>{msg}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
                  <AlertTriangle size={20} className="shrink-0 text-amber-600 mt-0.5" />
                  <p className="font-medium leading-relaxed">
                    Al cerrar el acta, las calificaciones quedarán registradas y cualquier modificación posterior requerirá autorización. ¿Desea continuar?
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <div>
                  <span className="text-slate-500">Docente firmante:</span>{' '}
                  <strong className="text-slate-900">{currentTeacher.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Asignatura:</span>{' '}
                  <strong className="text-slate-900">
                    {ctx.sub.name} (Sec. {ctx.sec.section})
                  </strong>
                </div>
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canClose}
                  checked={signatureConfirm}
                  onChange={(e) => setSignatureConfirm(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-unaj-800"
                />
                <span>
                  Declaro haber verificado las calificaciones finales y autorizo la firma digital simulada y cierre oficial del acta.
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCloseTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!canClose || !signatureConfirm}
                  onClick={handleCloseActSubmit}
                  className="rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <FileCheck2 size={15} /> Firmar y cerrar acta
                </button>
              </div>
            </div>
          )
        })()}
      </Modal>

      {/* Request Correction Modal */}
      <Modal
        open={Boolean(correctionTarget)}
        onClose={() => setCorrectionTarget(null)}
        title="Solicitar corrección de acta"
        kicker="RECTIFICACIÓN ACADÉMICA"
      >
        <form onSubmit={handleCorrectionSubmit} className="space-y-4">
          <label className="block text-xs font-bold text-slate-700">
            Motivo o detalle de la corrección requerida
            <textarea
              rows={3}
              required
              value={correctionNote}
              onChange={(e) => setCorrectionNote(e.target.value)}
              placeholder="Ej. Actualización pendiente de nota de examen rezagado..."
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCorrectionTarget(null)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold">
              Enviar solicitud
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
