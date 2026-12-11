import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Check,
  LockKeyhole,
  Pencil,
  Plus,
  Send,
  Settings2,
  Trash2,
  X,
} from 'lucide-react'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { EvaluationItem } from '../../types/academic'
import { calculateStudentAverage, formatShortDate } from '../../utils/calculations'
import { getLimaIsoDate } from '../../utils/dateTime'

export function GradesPage({ initialSectionId }: { initialSectionId?: string }) {
  const {
    db,
    currentTeacher,
    createEvaluation,
    updateEvaluation,
    deleteEvaluation,
    updateEvaluationWeights,
    saveGrades,
    publishGrades,
    notify,
  } = useAcademic()

  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode),
    [db.sections, currentTeacher.id, db.activePeriodCode]
  )

  const [sectionId, setSectionId] = useState(initialSectionId || teacherSections[0]?.id || '')
  const [draftScores, setDraftScores] = useState<Record<string, Record<string, number | ''>>>({})
  const [evalModalOpen, setEvalModalOpen] = useState(false)
  const [editingEvalId, setEditingEvalId] = useState<string | null>(null)
  const [deleteEvalTarget, setDeleteEvalTarget] = useState<EvaluationItem | null>(null)
  const [weightsModalOpen, setWeightsModalOpen] = useState(false)
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // New / edit evaluation form state
  const [evName, setEvName] = useState('')
  const [evType, setEvType] = useState<EvaluationItem['type']>('Práctica')
  const [evUnit, setEvUnit] = useState('Unidad III')
  const [evDate, setEvDate] = useState(() => getLimaIsoDate())
  const [evWeight, setEvWeight] = useState('20')

  useEffect(() => {
    if (initialSectionId) setSectionId(initialSectionId)
  }, [initialSectionId])

  // Weights editor state
  const [draftWeights, setDraftWeights] = useState<Record<string, number>>({})

  const activeSection = teacherSections.find((s) => s.id === sectionId) || teacherSections[0]
  const activeSubject = db.subjects.find((s) => s.id === activeSection?.subjectId)
  const sectionEvals = useMemo(
    () => (activeSection ? db.evaluations.filter((e) => e.sectionId === activeSection.id) : []),
    [db.evaluations, activeSection]
  )
  const gradeState = activeSection ? db.gradeStates[activeSection.id] : undefined
  const actForSection = activeSection ? db.acts.find((a) => a.sectionId === activeSection.id) : undefined
  const isActClosed = actForSection?.status === 'Cerrada'

  const enrolledStudents = useMemo(() => {
    if (!activeSection) return []
    return activeSection.enrolledStudentIds
      .map((id) => db.students.find((st) => st.id === id))
      .filter((st): st is NonNullable<typeof st> => Boolean(st))
  }, [activeSection, db.students])

  useEffect(() => {
    if (!activeSection) return
    const next: Record<string, Record<string, number | ''>> = {}
    enrolledStudents.forEach((st) => {
      next[st.id] = { ...(gradeState?.scores[st.id] || {}) }
    })
    setDraftScores(next)
  }, [activeSection, enrolledStudents, gradeState])

  useEffect(() => {
    const w: Record<string, number> = {}
    sectionEvals.forEach((ev) => {
      w[ev.id] = ev.weight
    })
    setDraftWeights(w)
  }, [sectionEvals])

  const totalWeight = sectionEvals.reduce((sum, ev) => sum + Number(ev.weight || 0), 0)
  const draftTotalWeight = Object.values(draftWeights).reduce((sum, w) => sum + Number(w || 0), 0)

  const syntheticGradeState = activeSection
    ? { sectionId: activeSection.id, published: Boolean(gradeState?.published), scores: draftScores }
    : undefined

  const computedStudents = useMemo(() => {
    return enrolledStudents.map((st) => {
      const calc = calculateStudentAverage(st.id, sectionEvals, syntheticGradeState)
      return { student: st, ...calc }
    })
  }, [enrolledStudents, sectionEvals, syntheticGradeState])

  const missingCount = useMemo(() => {
    let missing = 0
    enrolledStudents.forEach((st) => {
      sectionEvals.forEach((ev) => {
        const val = draftScores[st.id]?.[ev.id]
        if (val === '' || val === undefined || val === null) missing++
      })
    })
    return missing
  }, [enrolledStudents, sectionEvals, draftScores])

  const failingCount = computedStudents.filter((s) => s.status === 'Desaprobado').length
  const courseAverage = (() => {
    const valid = computedStudents.filter((s) => s.average !== null).map((s) => s.average as number)
    if (!valid.length) return 0
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1))
  })()

  // Grade distribution histogram
  const distribution = useMemo(() => {
    const buckets = [
      { label: '00–05', count: 0 },
      { label: '06–10', count: 0 },
      { label: '11–14', count: 0 },
      { label: '15–17', count: 0 },
      { label: '18–20', count: 0 },
    ]
    computedStudents.forEach((s) => {
      if (s.average === null) return
      const v = s.average
      if (v <= 5) buckets[0].count++
      else if (v < 11) buckets[1].count++
      else if (v <= 14) buckets[2].count++
      else if (v <= 17) buckets[3].count++
      else buckets[4].count++
    })
    const maxCount = Math.max(...buckets.map((b) => b.count), 1)
    return buckets.map((b) => ({ ...b, pct: Math.round((b.count / maxCount) * 100) }))
  }, [computedStudents])

  const hasInvalidScore = useMemo(() => {
    for (const map of Object.values(draftScores)) {
      for (const raw of Object.values(map)) {
        if (raw !== '' && (Number(raw) < 0 || Number(raw) > 20 || Number.isNaN(Number(raw)))) {
          return true
        }
      }
    }
    return false
  }, [draftScores])

  const handleScoreChange = (studentId: string, evalId: string, raw: string) => {
    const nextVal: number | '' = raw === '' ? '' : Number(raw)
    setDraftScores((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || {}),
        [evalId]: nextVal,
      },
    }))
  }

  const handleSaveDraft = async () => {
    if (!activeSection || saving) return
    if (hasInvalidScore) {
      notify('Todas las notas deben estar entre 0 y 20.', 'error')
      return
    }
    setSaving(true)
    try {
      await saveGrades(activeSection.id, draftScores)
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    if (!activeSection || saving) return
    if (hasInvalidScore) {
      notify('Corrige las notas fuera del rango 0–20 antes de publicar.', 'error')
      setConfirmPublishOpen(false)
      return
    }
    setSaving(true)
    try {
      const saved = await saveGrades(activeSection.id, draftScores)
      if (saved) {
        await publishGrades(activeSection.id)
      }
    } finally {
      setSaving(false)
      setConfirmPublishOpen(false)
    }
  }

  const handleCreateEvaluation = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSection) return
    const ok = editingEvalId
      ? await updateEvaluation(editingEvalId, {
          name: evName,
          type: evType,
          unit: evUnit,
          scheduledDate: evDate,
          weight: Number(evWeight),
        })
      : await createEvaluation({
          sectionId: activeSection.id,
          name: evName,
          type: evType,
          unit: evUnit,
          scheduledDate: evDate,
          weight: Number(evWeight),
        })
    if (ok) {
      setEvalModalOpen(false)
      setEditingEvalId(null)
      setEvName('')
    }
  }

  const handleSaveWeights = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSection) return
    const ok = await updateEvaluationWeights(activeSection.id, draftWeights)
    if (ok) setWeightsModalOpen(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluaciones y notas"
        subtitle="Programa actividades académicas (prácticas, trabajos, exámenes), ajusta ponderaciones y registra calificaciones con cálculo automático."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isActClosed}
              onClick={() => setWeightsModalOpen(true)}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Settings2 size={15} /> Ponderaciones ({totalWeight}%)
            </button>
            <button
              type="button"
              disabled={isActClosed}
              onClick={() => {
                setEditingEvalId(null)
                setEvName('')
                setEvDate(getLimaIsoDate())
                setEvalModalOpen(true)
              }}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 disabled:opacity-50 text-white px-4 py-2 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus size={16} /> Programar evaluación
            </button>
          </div>
        }
      />

      {/* Course Selector + Scheduled Activities Pills */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <label className="block text-xs font-bold text-slate-700 lg:w-80">
            Curso seleccionado
            <select
              value={activeSection?.id || ''}
              onChange={(e) => setSectionId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
            >
              {teacherSections.map((sec) => {
                const sub = db.subjects.find((s) => s.id === sec.subjectId)
                return (
                  <option key={sec.id} value={sec.id}>
                    {sub?.name} ({sub?.code}) · Sec. {sec.section}
                  </option>
                )
              })}
            </select>
          </label>

          <div className="flex flex-wrap gap-2">
            {sectionEvals.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-unaj-800">{ev.type}</span>
                    <span className="rounded-md bg-unaj-100 text-unaj-900 px-1.5 py-0.5 font-extrabold">
                      {ev.weight}%
                    </span>
                  </div>
                  {!isActClosed && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Editar ${ev.name}`}
                        onClick={() => {
                          setEditingEvalId(ev.id)
                          setEvName(ev.name)
                          setEvType(ev.type)
                          setEvUnit(ev.unit)
                          setEvDate(ev.scheduledDate)
                          setEvWeight(String(ev.weight))
                          setEvalModalOpen(true)
                        }}
                        className="rounded p-0.5 text-slate-500 hover:bg-unaj-100 hover:text-unaj-800"
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar ${ev.name}`}
                        onClick={() => setDeleteEvalTarget(ev)}
                        className="rounded p-0.5 text-slate-500 hover:bg-rose-100 hover:text-rose-700"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  )}
                </div>
                <div className="font-semibold text-slate-800 mt-0.5">{ev.name}</div>
                <div className="text-[11px] text-slate-500">{formatShortDate(ev.scheduledDate)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Business Validation Alerts */}
      {isActClosed && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-sm text-emerald-900">
          <LockKeyhole size={18} className="shrink-0 text-emerald-700" />
          <span>
            <strong>Acta cerrada ({actForSection?.verificationCode}):</strong> Las calificaciones están bloqueadas y cualquier modificación requiere autorización institucional.
          </span>
        </div>
      )}

      {totalWeight !== 100 && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-center gap-3 text-sm text-rose-900">
          <AlertTriangle size={18} className="shrink-0 text-rose-600" />
          <span>
            La suma actual de porcentajes es <strong>{totalWeight}%</strong>. Debe ser exactamente <strong>100%</strong> para habilitar la publicación de resultados.
          </span>
        </div>
      )}

      {(missingCount > 0 || failingCount > 0 || hasInvalidScore) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {missingCount > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-amber-900">
              <AlertTriangle size={16} className="text-amber-600 shrink-0" />
              <span>
                Advertencia:{' '}
                {missingCount === 1
                  ? 'existe 1 calificación pendiente de registro.'
                  : `existen ${missingCount} calificaciones pendientes de registro.`}
              </span>
            </div>
          )}
          {failingCount > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-center gap-2.5 text-xs font-semibold text-rose-900">
              <AlertTriangle size={16} className="text-rose-600 shrink-0" />
              <span>
                Alerta académica:{' '}
                {failingCount === 1
                  ? '1 estudiante presenta promedio desaprobatorio (< 11).'
                  : `${failingCount} estudiantes presentan promedio desaprobatorio (< 11).`}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Summary & Distribution Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 institutional-card p-5 flex flex-col justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              CONSOLIDADO DEL CURSO
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">{activeSubject?.name}</h2>
            <p className="text-xs text-slate-500">
              Periodo {db.activePeriodCode} · {enrolledStudents.length} estudiantes · Escala vigesimal (0–20)
            </p>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-unaj-50 p-3">
              <div className="text-xs text-slate-500">Promedio</div>
              <div className="text-xl font-extrabold text-unaj-900">{courseAverage}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 p-3">
              <div className="text-xs text-emerald-700">Aprobados</div>
              <div className="text-xl font-extrabold text-emerald-800">
                {computedStudents.filter((s) => s.status === 'Aprobado').length}
              </div>
            </div>
            <div className="rounded-xl bg-rose-50 p-3">
              <div className="text-xs text-rose-700">Desaprob.</div>
              <div className="text-xl font-extrabold text-rose-800">{failingCount}</div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs">
            <span className="text-slate-500">Estado de publicación:</span>
            <StatusBadge status={gradeState?.published ? 'Publicado' : 'Borrador'} />
          </div>
        </div>

        {/* Simple Grade Distribution Chart */}
        <div className="lg:col-span-7 institutional-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                RENDIMIENTO POR ASIGNATURA
              </div>
              <h3 className="text-base font-bold text-slate-900">Distribución de calificaciones</h3>
            </div>
            <span className="text-xs font-semibold text-slate-500">Nota aprobatoria ≥ 11</span>
          </div>
          <div className="grid grid-cols-5 gap-3 items-end h-36 pt-4 border-b border-slate-200">
            {distribution.map((b, i) => (
              <div key={b.label} className="flex flex-col items-center justify-end h-full">
                <span className="text-xs font-bold text-slate-700 mb-1">{b.count}</span>
                <div className="w-full max-w-[44px] flex-1 flex items-end">
                  <div
                    className={`w-full rounded-t-lg transition-all ${
                      i <= 1 ? 'bg-rose-400' : i === 2 ? 'bg-sky-500' : 'bg-unaj-700'
                    }`}
                    style={{ height: `${Math.max(8, b.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-5 gap-3 text-center pt-2 text-xs font-semibold text-slate-500">
            {distribution.map((b) => (
              <span key={b.label}>{b.label}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Grades Table */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Apellidos y nombres</th>
                {sectionEvals.map((ev) => (
                  <th key={ev.id} className="py-3 px-2 text-center">
                    <div className="truncate max-w-[110px] mx-auto" title={ev.name}>
                      {ev.name.split('·')[0].trim()}
                    </div>
                    <span className="text-[10px] text-unaj-700">{ev.weight}%</span>
                  </th>
                ))}
                <th className="py-3 px-3 text-center">Promedio final</th>
                <th className="py-3 px-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {computedStudents.map(({ student, average, status }) => (
                <tr key={student.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-mono text-xs font-bold text-slate-600">{student.code}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{student.fullName}</td>
                  {sectionEvals.map((ev) => {
                    const val = draftScores[student.id]?.[ev.id] ?? ''
                    const invalid = val !== '' && (Number(val) < 0 || Number(val) > 20)
                    return (
                      <td key={ev.id} className="py-2 px-2 text-center">
                        <div className="inline-flex items-center justify-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            step="0.5"
                            disabled={isActClosed}
                            aria-label={`${student.fullName} ${ev.name}`}
                            value={val}
                            onChange={(e) => handleScoreChange(student.id, ev.id, e.target.value)}
                            className={`w-16 rounded-lg border px-2 py-1 text-center text-sm font-bold focus:outline-none ${
                              invalid
                                ? 'border-rose-500 bg-rose-50 text-rose-700'
                                : val === ''
                                  ? 'border-amber-300 bg-amber-50/50'
                                  : 'border-slate-200 bg-white focus:border-unaj-600'
                            }`}
                          />
                          {val !== '' ? (
                            <button
                              type="button"
                              disabled={isActClosed}
                              onClick={() => handleScoreChange(student.id, ev.id, '')}
                              aria-label={`Vaciar nota de ${student.fullName} en ${ev.name}`}
                              title="Vaciar nota"
                              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                            >
                              <X size={14} />
                            </button>
                          ) : (
                            <span className="inline-block h-7 w-7 shrink-0" aria-hidden="true" />
                          )}
                        </div>
                      </td>
                    )
                  })}
                  <td className="py-2.5 px-3 text-center">
                    <span
                      className={`text-base font-extrabold ${
                        average === null ? 'text-slate-400' : average < 11 ? 'text-rose-600' : 'text-unaj-900'
                      }`}
                    >
                      {average !== null ? average.toFixed(1) : '—'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <StatusBadge status={status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Grade Cards */}
        <div className="md:hidden space-y-3">
          {computedStudents.map(({ student, average, status }) => (
            <div key={student.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900">{student.fullName}</div>
                  <div className="text-xs font-mono text-slate-500">{student.code}</div>
                </div>
                <div className="text-right">
                  <div className={`text-lg font-extrabold ${average !== null && average < 11 ? 'text-rose-600' : 'text-unaj-900'}`}>
                    {average !== null ? average.toFixed(1) : '—'}
                  </div>
                  <StatusBadge status={status} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {sectionEvals.map((ev) => {
                  const val = draftScores[student.id]?.[ev.id] ?? ''
                  return (
                    <div key={ev.id} className="min-w-0 text-[11px] font-semibold text-slate-600">
                      <label htmlFor={`score-${student.id}-${ev.id}`} className="truncate block">
                        {ev.name.split('·')[0]} ({ev.weight}%)
                      </label>
                      <div className="mt-1 flex items-center gap-1">
                        <input
                          id={`score-${student.id}-${ev.id}`}
                          type="number"
                          min={0}
                          max={20}
                          step="0.5"
                          disabled={isActClosed}
                          value={val}
                          onChange={(e) => handleScoreChange(student.id, ev.id, e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold"
                        />
                        {val !== '' && (
                          <button
                            type="button"
                            disabled={isActClosed}
                            onClick={() => handleScoreChange(student.id, ev.id, '')}
                            aria-label={`Vaciar nota de ${student.fullName} en ${ev.name}`}
                            title="Vaciar nota"
                            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 px-2 text-[10px] font-bold text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          >
                            Vaciar
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <span className="text-xs text-slate-500">
            El promedio final se calcula automáticamente multiplicando cada nota por su peso porcentual.
          </span>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isActClosed || saving}
              onClick={handleSaveDraft}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 px-4 py-2 text-xs sm:text-sm font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Check size={15} /> {saving ? 'Guardando...' : 'Guardar notas'}
            </button>
            <button
              type="button"
              disabled={isActClosed || saving || totalWeight !== 100 || hasInvalidScore}
              onClick={() => setConfirmPublishOpen(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 disabled:opacity-50 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Send size={15} /> {saving ? 'Procesando...' : 'Publicar resultados'}
            </button>
          </div>
        </div>
      </div>

      {/* Create Evaluation Modal */}
      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title="Programar actividad de evaluación"
        kicker="EVALUACIONES ACADÉMICAS"
      >
        <form onSubmit={handleCreateEvaluation} className="space-y-4">
          <label className="block text-xs font-bold text-slate-700">
            Nombre de la evaluación
            <input
              type="text"
              required
              value={evName}
              onChange={(e) => setEvName(e.target.value)}
              placeholder="Ej. Práctica Calificada 3"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-bold text-slate-700">
              Tipo de actividad
              <select
                value={evType}
                onChange={(e) => setEvType(e.target.value as EvaluationItem['type'])}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="Práctica">Práctica</option>
                <option value="Trabajo">Trabajo</option>
                <option value="Examen">Examen</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Unidad
              <input
                type="text"
                value={evUnit}
                onChange={(e) => setEvUnit(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Fecha programada
              <input
                type="date"
                required
                value={evDate}
                onChange={(e) => setEvDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Porcentaje (%)
              <input
                type="number"
                min={1}
                max={100}
                required
                value={evWeight}
                onChange={(e) => setEvWeight(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            Suma actual de ponderaciones: <strong>{totalWeight}%</strong>. Recuerda ajustar las ponderaciones para que sumen 100% antes de publicar.
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEvalModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold"
            >
              Guardar evaluación
            </button>
          </div>
        </form>
      </Modal>

      {/* Weights Modal */}
      <Modal
        open={weightsModalOpen}
        onClose={() => setWeightsModalOpen(false)}
        title="Ajustar ponderaciones de evaluación"
        kicker="CONFIGURACIÓN DE PESOS"
      >
        <form onSubmit={handleSaveWeights} className="space-y-3">
          {sectionEvals.map((ev) => (
            <div key={ev.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
              <div>
                <div className="text-xs font-bold text-slate-900">{ev.name}</div>
                <div className="text-[11px] text-slate-500">{ev.type} · {ev.unit}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={draftWeights[ev.id] ?? ev.weight}
                  onChange={(e) =>
                    setDraftWeights((prev) => ({ ...prev, [ev.id]: Number(e.target.value) }))
                  }
                  className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm font-bold"
                />
                <span className="text-xs font-bold text-slate-500">%</span>
              </div>
            </div>
          ))}
          <div
            className={`rounded-xl p-3 text-xs font-bold flex items-center justify-between ${
              draftTotalWeight === 100
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            <span>Suma total de ponderaciones:</span>
            <span>{draftTotalWeight}% {draftTotalWeight === 100 ? '(Correcto)' : '(Debe sumar 100%)'}</span>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWeightsModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold"
            >
              Guardar pesos
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmPublishOpen}
        onClose={() => setConfirmPublishOpen(false)}
        onConfirm={handlePublish}
        title="Publicar calificaciones"
        message={`¿Confirmas la publicación oficial de los resultados de ${activeSubject?.name}? Los estudiantes podrán visualizar sus promedios finales inmediatamente.`}
        confirmLabel="Sí, publicar resultados"
      />

      <ConfirmDialog
        open={Boolean(deleteEvalTarget)}
        onClose={() => setDeleteEvalTarget(null)}
        onConfirm={async () => {
          if (!deleteEvalTarget) return
          const id = deleteEvalTarget.id
          setDeleteEvalTarget(null)
          await deleteEvaluation(id)
        }}
        title={`Eliminar evaluación`}
        message={`¿Deseas eliminar "${deleteEvalTarget?.name || ''}" (${deleteEvalTarget?.weight || 0}%)? Recuerda ajustar las ponderaciones restantes al 100%.`}
        confirmLabel="Sí, eliminar"
        danger
      />
    </div>
  )
}
