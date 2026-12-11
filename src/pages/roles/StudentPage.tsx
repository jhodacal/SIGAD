import { useMemo } from 'react'
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Users,
} from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { StudentNavPage } from '../../types/academic'
import {
  calculateSectionSessionProgress,
  calculateStudentAttendanceSummary,
  calculateStudentAverage,
  formatShortDate,
} from '../../utils/calculations'

export function StudentPage({
  activePage,
  onNavigate,
}: {
  activePage: StudentNavPage
  onNavigate: (page: StudentNavPage) => void
}) {
  const { db, currentStudent } = useAcademic()

  const enrolledSections = useMemo(
    () =>
      db.sections.filter(
        (sec) =>
          sec.periodCode === db.activePeriodCode &&
          sec.enrolledStudentIds.includes(currentStudent.id)
      ),
    [db.sections, db.activePeriodCode, currentStudent.id]
  )

  const courseSummaries = useMemo(() => {
    return enrolledSections.map((sec) => {
      const sub = db.subjects.find((s) => s.id === sec.subjectId)!
      const teacher = db.teachers.find((t) => t.id === sec.teacherId)
      const evals = db.evaluations.filter((e) => e.sectionId === sec.id)
      const gradeState = db.gradeStates[sec.id]
      const gradeCalc = calculateStudentAverage(currentStudent.id, evals, gradeState)
      const sesProgress = calculateSectionSessionProgress(sec, db.sessions)
      const attSummary = calculateStudentAttendanceSummary(currentStudent.id, sec.id, db.attendanceRecords)
      const recentSessions = db.sessions.filter((s) => s.sectionId === sec.id).slice(0, 3)

      return {
        sec,
        sub,
        teacher,
        evals,
        gradeState,
        gradeCalc,
        sesProgress,
        attSummary,
        recentSessions,
      }
    })
  }, [enrolledSections, db, currentStudent.id])

  const overallAvg = useMemo(() => {
    const valid = courseSummaries.map((c) => c.gradeCalc.average).filter((v): v is number => v !== null)
    if (!valid.length) return 0
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1))
  }, [courseSummaries])

  const overallAtt = useMemo(() => {
    if (!courseSummaries.length) return 100
    return Math.round(courseSummaries.reduce((sum, c) => sum + c.attSummary.rate, 0) / courseSummaries.length)
  }, [courseSummaries])

  const upcomingActivities = useMemo(() => {
    const enrolledIds = new Set(enrolledSections.map((s) => s.id))
    return db.evaluations
      .filter((e) => enrolledIds.has(e.sectionId))
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
  }, [db.evaluations, enrolledSections])

  if (activePage === 'Mi resumen') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl bg-gradient-to-r from-unaj-950 via-unaj-900 to-unaj-700 text-white p-6 shadow-lg">
          <div className="text-xs font-bold uppercase tracking-wider text-sky-200 mb-1">
            PORTAL DE CONSULTA ESTUDIANTIL · {db.activePeriodCode}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold">Bienvenido(a), {currentStudent.fullName}</h1>
          <p className="text-sm text-sky-100/85 mt-1">
            Código: {currentStudent.code} · {currentStudent.school} · Semestre {currentStudent.semester}
          </p>
        </section>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Cursos matriculados" value={courseSummaries.length} note={`Periodo ${db.activePeriodCode}`} icon={BookOpen} color="blue" onClick={() => onNavigate('Mis cursos')} />
          <StatCard label="Promedio ponderado" value={overallAvg.toFixed(1)} note="Escala vigesimal (0–20)" icon={Award} color="indigo" onClick={() => onNavigate('Mis calificaciones')} />
          <StatCard label="Asistencia promedio" value={`${overallAtt}%`} note="Consolidado de sesiones" icon={Users} color="emerald" progress={overallAtt} onClick={() => onNavigate('Mi asistencia')} />
          <StatCard label="Actividades registradas" value={upcomingActivities.length} note="Prácticas, trabajos y exámenes" icon={ClipboardCheck} color="sky" onClick={() => onNavigate('Actividades académicas')} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="institutional-card p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Avance silábico y notas por curso</h2>
            <div className="space-y-3">
              {courseSummaries.map((c) => (
                <div key={c.sec.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{c.sub.name}</div>
                      <div className="text-xs text-slate-500">{c.teacher?.shortName} · Sec. {c.sec.section}</div>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-extrabold text-unaj-900">
                        {c.gradeCalc.average !== null ? c.gradeCalc.average.toFixed(1) : '—'}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        {c.gradeState?.published ? 'Publicado' : 'Parcial'}
                      </div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-slate-500 mb-1">
                      <span>Avance silábico</span>
                      <strong>{c.sesProgress.percent}% ({c.sesProgress.recorded}/{c.sesProgress.planned} ses.)</strong>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-unaj-700" style={{ width: `${c.sesProgress.percent}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="institutional-card p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Cronograma de actividades académicas</h2>
            <div className="space-y-2.5 max-h-[360px] overflow-y-auto">
              {upcomingActivities.slice(0, 6).map((ev) => {
                const sec = db.sections.find((s) => s.id === ev.sectionId)
                const sub = db.subjects.find((s) => s.id === sec?.subjectId)
                return (
                  <div key={ev.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-bold text-unaj-700">{sub?.name} · {ev.type} ({ev.weight}%)</div>
                      <div className="text-sm font-bold text-slate-900">{ev.name}</div>
                      <div className="text-xs text-slate-500">{formatShortDate(ev.scheduledDate)}</div>
                    </div>
                    <StatusBadge status={ev.status} />
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>
    )
  }

  if (activePage === 'Mis cursos') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="PORTAL ESTUDIANTIL"
          title="Mis cursos y avance académico"
          subtitle="Consulta el avance silábico y las últimas sesiones dictadas en tus asignaturas matriculadas."
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {courseSummaries.map((c) => (
            <article key={c.sec.id} className="institutional-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="rounded-lg bg-unaj-100 text-unaj-800 px-2 py-0.5 text-xs font-bold">
                    {c.sub.code} · Sec. {c.sec.section}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900 mt-1.5">{c.sub.name}</h3>
                  <p className="text-xs text-slate-500">
                    Docente: {c.teacher?.fullName} · {c.sec.room}
                  </p>
                </div>
                <StatusBadge status={c.sec.status} />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500 font-medium">Avance silábico ({c.sesProgress.recorded}/{c.sesProgress.planned} sesiones)</span>
                  <strong className="text-unaj-900">{c.sesProgress.percent}%</strong>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-unaj-700" style={{ width: `${c.sesProgress.percent}%` }} />
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">Últimas sesiones desarrolladas</div>
                {c.recentSessions.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin sesiones registradas aún.</p>
                ) : (
                  c.recentSessions.map((ses) => (
                    <div key={ses.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                      <div className="font-bold text-slate-800">Sesión {ses.sessionNumber}: {ses.topic}</div>
                      <div className="text-slate-500 mt-0.5">{formatShortDate(ses.date)} · {ses.unit}</div>
                    </div>
                  ))
                )}
              </div>
            </article>
          ))}
        </div>
      </div>
    )
  }

  if (activePage === 'Mis calificaciones') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="BOLETA DE NOTAS EN VIVO"
          title="Consulta de calificaciones"
          subtitle="Visualiza tus notas por práctica, trabajo y examen junto al promedio ponderado automático."
        />

        <div className="space-y-5">
          {courseSummaries.map((c) => (
            <section key={c.sec.id} className="institutional-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {c.sub.name} <span className="text-xs font-semibold text-slate-500">({c.sub.code} · Sec. {c.sec.section})</span>
                  </h2>
                  <p className="text-xs text-slate-500">Docente: {c.teacher?.fullName}</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500 uppercase font-bold">Promedio ponderado</div>
                    <div className={`text-2xl font-extrabold ${c.gradeCalc.average !== null && c.gradeCalc.average < 11 ? 'text-rose-600' : 'text-unaj-900'}`}>
                      {c.gradeCalc.average !== null ? c.gradeCalc.average.toFixed(1) : '—'}
                    </div>
                  </div>
                  <StatusBadge status={c.gradeCalc.status} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {c.evals.map((ev) => {
                  const score = c.gradeState?.scores[currentStudent.id]?.[ev.id]
                  return (
                    <div key={ev.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-unaj-700">{ev.type}</span>
                        <span className="rounded bg-unaj-100 text-unaj-900 px-1.5 py-0.5 font-extrabold">{ev.weight}%</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 mt-1">{ev.name}</div>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="text-xs text-slate-500">{formatShortDate(ev.scheduledDate)}</span>
                        <strong className="text-lg font-extrabold text-slate-900">
                          {score !== undefined && score !== '' ? score : '—'}
                        </strong>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    )
  }

  if (activePage === 'Mi asistencia') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="RÉCORD DE ASISTENCIA"
          title="Consulta de asistencia por asignatura"
          subtitle="Revisa tus asistencias, tardanzas, faltas y porcentaje acumulado en cada curso."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courseSummaries.map((c) => (
            <div key={c.sec.id} className="institutional-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-900">{c.sub.name}</h3>
                  <p className="text-xs text-slate-500">{c.sub.code} · {c.attSummary.totalSessions} sesiones registradas</p>
                </div>
                <StatusBadge status={c.attSummary.atRisk ? 'En riesgo' : 'Regular'} />
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg bg-emerald-50 p-2">
                  <span className="text-emerald-700 block">Presente</span>
                  <strong className="text-base text-emerald-900">{c.attSummary.present}</strong>
                </div>
                <div className="rounded-lg bg-amber-50 p-2">
                  <span className="text-amber-700 block">Tardanza</span>
                  <strong className="text-base text-amber-900">{c.attSummary.tardy}</strong>
                </div>
                <div className="rounded-lg bg-rose-50 p-2">
                  <span className="text-rose-700 block">Faltas</span>
                  <strong className="text-base text-rose-900">{c.attSummary.absent}</strong>
                </div>
                <div className="rounded-lg bg-sky-50 p-2">
                  <span className="text-sky-700 block">Justif.</span>
                  <strong className="text-base text-sky-900">{c.attSummary.justified}</strong>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-500">Porcentaje de asistencia</span>
                  <strong>{c.attSummary.rate}%</strong>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full rounded-full ${c.attSummary.atRisk ? 'bg-rose-500' : 'bg-emerald-600'}`} style={{ width: `${c.attSummary.rate}%` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  // Actividades académicas
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="AGENDA DE EVALUACIONES"
        title="Actividades académicas programadas"
        subtitle="Prácticas, trabajos y exámenes programados por tus docentes en el periodo."
      />
      <div className="institutional-card p-5 space-y-3">
        {upcomingActivities.map((ev) => {
          const sec = db.sections.find((s) => s.id === ev.sectionId)
          const sub = db.subjects.find((s) => s.id === sec?.subjectId)
          return (
            <div key={ev.id} className="rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-unaj-100 text-unaj-800 flex items-center justify-center shrink-0">
                  <CalendarDays size={18} />
                </div>
                <div>
                  <div className="text-xs font-bold text-unaj-700">
                    {sub?.name} ({sub?.code}) · {ev.unit}
                  </div>
                  <div className="font-bold text-slate-900">{ev.name}</div>
                  <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                    <span className="inline-flex items-center gap-1"><Clock3 size={12} /> {formatShortDate(ev.scheduledDate)}</span>
                    <span>· Peso: {ev.weight}%</span>
                    <span>· Tipo: {ev.type}</span>
                  </div>
                </div>
              </div>
              <StatusBadge status={ev.status} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
