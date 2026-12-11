import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCheck,
  Clock3,
  Download,
  History,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { AttendanceEntry, AttendanceStatus } from '../../types/academic'
import { calculateStudentAttendanceSummary, formatShortDate } from '../../utils/calculations'
import { APP_TIME_ZONE, getLimaIsoDate } from '../../utils/dateTime'
import { downloadCsvReport } from '../../utils/exporters'

const STATUS_OPTIONS: AttendanceStatus[] = ['Presente', 'Tardanza', 'Falta', 'Justificado']

function getCurrentLimaTimeLabel(): string {
  return new Intl.DateTimeFormat('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: APP_TIME_ZONE,
  }).format(new Date())
}

export function AttendancePage({ initialSectionId }: { initialSectionId?: string }) {
  const { db, currentTeacher, saveAttendance, backendConnected, notify } = useAcademic()

  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode),
    [db.sections, currentTeacher.id, db.activePeriodCode]
  )

  const [sectionId, setSectionId] = useState(initialSectionId || teacherSections[0]?.id || '')
  const [date, setDate] = useState(() => getLimaIsoDate())
  const [draftEntries, setDraftEntries] = useState<Record<string, AttendanceEntry>>({})
  const [historyOpen, setHistoryOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (initialSectionId) setSectionId(initialSectionId)
  }, [initialSectionId])

  const activeSection = teacherSections.find((s) => s.id === sectionId) || teacherSections[0]
  const activeSubject = db.subjects.find((s) => s.id === activeSection?.subjectId)
  const enrolledStudents = useMemo(() => {
    if (!activeSection) return []
    return activeSection.enrolledStudentIds
      .map((id) => db.students.find((st) => st.id === id))
      .filter((st): st is NonNullable<typeof st> => Boolean(st))
  }, [activeSection, db.students])

  useEffect(() => {
    if (!activeSection) return
    const existing = db.attendanceRecords.find(
      (r) => r.sectionId === activeSection.id && r.date === date
    )
    const next: Record<string, AttendanceEntry> = {}
    const defaultTime = getCurrentLimaTimeLabel()
    enrolledStudents.forEach((st) => {
      next[st.id] = existing?.entries[st.id]
        ? { ...existing.entries[st.id] }
        : { status: 'Presente', entryTime: defaultTime, observation: '' }
    })
    setDraftEntries(next)
  }, [activeSection, date, db.attendanceRecords, enrolledStudents])

  const counts = useMemo(() => {
    const vals = Object.values(draftEntries)
    const present = vals.filter((v) => v.status === 'Presente').length
    const tardy = vals.filter((v) => v.status === 'Tardanza').length
    const absent = vals.filter((v) => v.status === 'Falta').length
    const justified = vals.filter((v) => v.status === 'Justificado').length
    const total = vals.length || 1
    const rate = Math.round(((present + tardy + justified) / total) * 100)
    return { present, tardy, absent, justified, rate }
  }, [draftEntries])

  const atRiskStudents = useMemo(() => {
    if (!activeSection) return []
    return enrolledStudents
      .map((st) => ({
        student: st,
        summary: calculateStudentAttendanceSummary(st.id, activeSection.id, db.attendanceRecords),
      }))
      .filter((x) => x.summary.atRisk)
  }, [activeSection, enrolledStudents, db.attendanceRecords])

  const sectionHistory = useMemo(() => {
    if (!activeSection) return []
    return db.attendanceRecords
      .filter((r) => r.sectionId === activeSection.id)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [activeSection, db.attendanceRecords])

  const updateStudentStatus = (studentId: string, status: AttendanceStatus) => {
    const nowTime = getCurrentLimaTimeLabel()
    setDraftEntries((prev) => ({
      ...prev,
      [studentId]: {
        status,
        entryTime:
          status === 'Falta' || status === 'Justificado'
            ? '—'
            : prev[studentId]?.entryTime && prev[studentId]?.entryTime !== '—'
            ? prev[studentId].entryTime
            : nowTime,
        observation: prev[studentId]?.observation || '',
      },
    }))
  }

  const updateStudentEntryTime = (studentId: string, entryTime: string) => {
    setDraftEntries((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { status: 'Presente', entryTime: getCurrentLimaTimeLabel(), observation: '' }),
        entryTime,
      },
    }))
  }

  const updateStudentObservation = (studentId: string, observation: string) => {
    setDraftEntries((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { status: 'Presente', entryTime: getCurrentLimaTimeLabel(), observation: '' }),
        observation,
      },
    }))
  }

  const markAllPresent = () => {
    const nowTime = getCurrentLimaTimeLabel()
    setDraftEntries((prev) => {
      const next: Record<string, AttendanceEntry> = {}
      enrolledStudents.forEach((st) => {
        next[st.id] = {
          status: 'Presente',
          entryTime:
            prev[st.id]?.entryTime && prev[st.id].entryTime !== '—'
              ? prev[st.id].entryTime
              : nowTime,
          observation: prev[st.id]?.observation || '',
        }
      })
      return next
    })
  }

  const handleSave = async () => {
    if (!activeSection) return
    setSaving(true)
    await saveAttendance(activeSection.id, date, draftEntries, true)
    setSaving(false)
  }

  const handleExport = () => {
    if (!activeSection) return
    if (backendConnected) {
      window.open(
        `/api/reports/export?type=asistencia&format=xlsx&period=${encodeURIComponent(db.activePeriodCode)}&sectionId=${encodeURIComponent(activeSection.id)}`,
        '_blank'
      )
      notify('Reporte de asistencia descargado en Excel (.xlsx)')
      return
    }
    downloadCsvReport(
      `Asistencia_${activeSubject?.code || 'curso'}_${date}.csv`,
      ['Código', 'Apellidos y nombres', 'Estado', 'Hora ingreso', 'Observación'],
      enrolledStudents.map((st) => {
        const e = draftEntries[st.id]
        return [st.code, st.fullName, e?.status || 'Presente', e?.entryTime || '—', e?.observation || '']
      })
    )
    notify('Reporte de asistencia descargado')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asistencia"
        subtitle="Registra y controla la asistencia por curso y fecha, identificando estudiantes en riesgo por inasistencias."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <History size={15} /> Ver historial ({sectionHistory.length})
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5"
            >
              <Download size={15} /> Exportar reporte
            </button>
          </div>
        }
      />

      {/* Selectors */}
      <div className="institutional-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
        <label className="block text-xs font-bold text-slate-700">
          Curso y sección
          <select
            value={activeSection?.id || ''}
            onChange={(e) => setSectionId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold"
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

        <label className="block text-xs font-bold text-slate-700">
          Fecha de sesión
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
        </label>

        <div className="flex items-center justify-between rounded-xl bg-unaj-50 border border-unaj-100 px-3.5 py-2.5 text-xs">
          <div>
            <div className="font-bold text-unaj-900">{activeSection?.room}</div>
            <div className="text-slate-500">{activeSection?.scheduleText}</div>
          </div>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
            <Clock3 size={14} /> Activo
          </span>
        </div>
      </div>

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Asistencia de la sesión"
          value={`${counts.rate}%`}
          note={`${activeSubject?.name || ''} · ${formatShortDate(date)}`}
          icon={Users}
          color="blue"
          progress={counts.rate}
        />
        <StatCard
          label="Presentes"
          value={counts.present}
          note={`${counts.tardy} tardanzas · ${counts.justified} justificados`}
          icon={Check}
          color="emerald"
        />
        <StatCard
          label="Faltas"
          value={counts.absent}
          note="Ausencias en la fecha"
          icon={XCircle}
          color="rose"
        />
        <StatCard
          label="En riesgo por inasistencia"
          value={atRiskStudents.length}
          note={atRiskStudents.length > 0 ? atRiskStudents.map((x) => x.student.fullName.split(',')[0]).join(', ') : 'Sin estudiantes en riesgo'}
          icon={AlertTriangle}
          color="amber"
          badge={atRiskStudents.length > 0 ? 'Alerta' : undefined}
        />
      </div>

      {/* Attendance Table */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Lista de estudiantes <span className="text-sm font-semibold text-slate-500">({enrolledStudents.length})</span>
            </h2>
            <p className="text-xs text-slate-500">
              Selecciona el estado de asistencia y agrega observaciones si corresponde.
            </p>
          </div>
          <button
            type="button"
            onClick={markAllPresent}
            className="rounded-xl border border-unaj-200 bg-unaj-50 hover:bg-unaj-100 text-unaj-900 px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <CheckCheck size={15} /> Marcar todos como presentes
          </button>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Apellidos y nombres</th>
                <th className="py-3 px-3">Estado de asistencia</th>
                <th className="py-3 px-3">Hora de ingreso</th>
                <th className="py-3 px-3">Observación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {enrolledStudents.map((st) => {
                const entry = draftEntries[st.id] || { status: 'Presente', entryTime: '07:56 a. m.', observation: '' }
                return (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono text-xs font-bold text-slate-600">{st.code}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{st.fullName}</td>
                    <td className="py-3 px-3">
                      <select
                        aria-label={`Asistencia de ${st.fullName}`}
                        value={entry.status}
                        onChange={(e) => updateStudentStatus(st.id, e.target.value as AttendanceStatus)}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-unaj-600 focus:outline-none"
                      >
                        {STATUS_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        aria-label={`Hora de ingreso de ${st.fullName}`}
                        value={entry.entryTime}
                        disabled={entry.status === 'Falta' || entry.status === 'Justificado'}
                        onChange={(e) => updateStudentEntryTime(st.id, e.target.value)}
                        placeholder="08:00 a. m."
                        className="w-28 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white disabled:opacity-50 px-2 py-1 text-xs text-slate-700 focus:border-unaj-500 focus:outline-none"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <input
                        type="text"
                        value={entry.observation}
                        onChange={(e) => updateStudentObservation(st.id, e.target.value)}
                        placeholder="Agregar observación..."
                        className="w-full rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white px-2.5 py-1 text-xs focus:border-unaj-500 focus:outline-none"
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {enrolledStudents.map((st) => {
            const entry = draftEntries[st.id] || { status: 'Presente', entryTime: '07:56 a. m.', observation: '' }
            return (
              <div key={st.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{st.fullName}</div>
                    <div className="text-xs font-mono text-slate-500">
                      {st.code} · {entry.entryTime}
                    </div>
                  </div>
                  <StatusBadge status={entry.status} />
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {STATUS_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => updateStudentStatus(st.id, opt)}
                      className={`rounded-lg py-1.5 text-[11px] font-bold border ${
                        entry.status === opt
                          ? 'bg-unaj-800 text-white border-unaj-800'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={entry.observation}
                  onChange={(e) => updateStudentObservation(st.id, e.target.value)}
                  placeholder="Observación (opcional)"
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                />
              </div>
            )
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
            <span>La asistencia se sincroniza con el reporte por estudiante y el portal del estudiante.</span>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-5 py-2.5 text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <Check size={16} /> {saving ? 'Guardando...' : 'Guardar asistencia'}
          </button>
        </div>
      </div>

      {/* History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={`Historial de asistencia · ${activeSubject?.name || ''}`}
        kicker="REGISTRO HISTÓRICO"
      >
        <div className="space-y-3">
          {sectionHistory.length === 0 ? (
            <p className="text-sm text-slate-500">No existen registros previos para esta asignatura.</p>
          ) : (
            sectionHistory.map((rec) => {
              const vals = Object.values(rec.entries)
              const p = vals.filter((v) => v.status === 'Presente').length
              const f = vals.filter((v) => v.status === 'Falta').length
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    setDate(rec.date)
                    setHistoryOpen(false)
                  }}
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-unaj-300 p-3.5 flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-lg bg-unaj-50 text-unaj-700 flex items-center justify-center">
                      <CalendarDays size={16} />
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900">{formatShortDate(rec.date)}</div>
                      <div className="text-xs text-slate-500">Guardado: {rec.savedAt}</div>
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-bold text-emerald-700">{p} presentes</div>
                    <div className="text-rose-600 font-semibold">{f} faltas</div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </Modal>
    </div>
  )
}
