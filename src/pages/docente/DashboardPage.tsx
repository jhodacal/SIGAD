import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  BookMarked,
  BookOpen,
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { StatusBadge } from '../../components/StatusBadge'
import { StatCard } from '../../components/StatCard'
import { useAcademic } from '../../context/AcademicContext'
import { DocenteNavPage } from '../../types/academic'
import {
  calculateSectionSessionProgress,
  calculateSyllabusProgress,
  calculateTeacherWeeklyHours,
} from '../../utils/calculations'
import { formatHourDecimal, formatLimaDate, getLimaDayIndex, greetingForDate } from '../../utils/dateTime'

export function DashboardPage({
  onNavigate,
  onSelectCourse,
}: {
  onNavigate: (page: DocenteNavPage) => void
  onSelectCourse: (sectionId: string, target?: DocenteNavPage) => void
}) {
  const { db, currentTeacher } = useAcademic()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const periodEnd = db.periods.find((period) => period.code === db.activePeriodCode)?.endDate
  const periodEndLabel = periodEnd
    ? new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', timeZone: 'America/Lima' }).format(new Date(`${periodEnd}T12:00:00`))
    : 'fecha por confirmar'

  const activeSections = db.sections.filter(
    (s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode
  )
  const weeklyHours = calculateTeacherWeeklyHours(
    currentTeacher.id,
    db.activePeriodCode,
    db.sections,
    db.subjects
  )
  const pendingActs = db.acts.filter(
    (a) => a.status !== 'Cerrada' && activeSections.some((s) => s.id === a.sectionId)
  ).length

  const syllabusProgressList = activeSections.map((sec) => {
    const syl = db.syllabi.find((item) => item.sectionId === sec.id)
    return calculateSyllabusProgress(syl)
  })
  const avgSyllabus = syllabusProgressList.length
    ? Math.round(syllabusProgressList.reduce((a, b) => a + b, 0) / syllabusProgressList.length)
    : 0

  const attendanceRecordsCount = db.attendanceRecords.filter((rec) =>
    activeSections.some((s) => s.id === rec.sectionId)
  ).length
  const attendanceAvg = (() => {
    const relevant = db.attendanceRecords.filter((rec) =>
      activeSections.some((s) => s.id === rec.sectionId)
    )
    if (!relevant.length) return 0
    let presentLike = 0
    let total = 0
    for (const r of relevant) {
      for (const e of Object.values(r.entries)) {
        total++
        if (e.status === 'Presente' || e.status === 'Tardanza' || e.status === 'Justificado') {
          presentLike++
        }
      }
    }
    return total ? Math.round((presentLike / total) * 100) : 0
  })()

  const weekDays = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB']
  const upcomingByDay = weekDays.map((dayLbl, dayIndex) => {
    const blocks = activeSections.flatMap((sec) => {
      const sub = db.subjects.find((item) => item.id === sec.subjectId)
      return sec.scheduleBlocks
        .filter((b) => b.dayIndex === dayIndex)
        .map((b) => ({
          sectionId: sec.id,
          courseName: sub?.name || sec.subjectId,
          section: sec.section,
          room: b.room,
          startHour: b.startHour,
          endHour: b.startHour + b.durationHours,
          color: sec.color,
        }))
    })
    blocks.sort((a, b) => a.startHour - b.startHour)
    return { dayLbl, dayIndex, blocks }
  })

  const todayLimaIndex = getLimaDayIndex(now)

  const pendingActivities = (() => {
    const items: {
      id: string
      icon: typeof BookMarked
      tone: string
      title: string
      detail: string
      due: string
      page: DocenteNavPage
      sectionId?: string
    }[] = []

    for (const sec of activeSections) {
      const sub = db.subjects.find((s) => s.id === sec.subjectId)
      const courseLabel = sub ? `${sub.name} · Sec. ${sec.section}` : sec.id
      const syl = db.syllabi.find((item) => item.sectionId === sec.id)
      const sylPct = calculateSyllabusProgress(syl)
      if (!syl || syl.status === 'Borrador' || syl.status === 'Observado') {
        items.push({
          id: `syl-${sec.id}`,
          icon: BookMarked,
          tone: syl?.status === 'Observado' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700',
          title: syl?.status === 'Observado' ? 'Sílabo observado por corregir' : 'Sílabo pendiente de enviar',
          detail: `${courseLabel} · ${syl?.status || 'Borrador'} (${sylPct}%)`,
          due: syl?.status === 'Observado' ? 'URGENTE' : 'HOY',
          page: 'Sílabos',
          sectionId: sec.id,
        })
      }

      const act = db.acts.find((a) => a.sectionId === sec.id)
      if (act && act.status !== 'Cerrada') {
        items.push({
          id: `act-${sec.id}`,
          icon: FileCheck2,
          tone: act.status === 'Observada' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700',
          title: act.status === 'Observada' ? 'Acta observada pendiente' : 'Acta pendiente de cierre',
          detail: `${courseLabel} · ${act.status}`,
          due: act.status === 'Observada' ? 'URGENTE' : 'PENDIENTE',
          page: 'Actas',
          sectionId: sec.id,
        })
      }

      const secEvals = db.evaluations.filter((e) => e.sectionId === sec.id)
      const gState = db.gradeStates[sec.id]
      let missingGrades = 0
      for (const stId of sec.enrolledStudentIds) {
        for (const ev of secEvals) {
          const val = gState?.scores[stId]?.[ev.id]
          if (val === undefined || val === '') missingGrades += 1
        }
      }
      if (secEvals.length > 0 && missingGrades > 0) {
        items.push({
          id: `grd-${sec.id}`,
          icon: ChartColumn,
          tone: 'bg-sky-100 text-sky-700',
          title: 'Notas pendientes por registrar',
          detail: `${courseLabel} · ${missingGrades} calificación(es) faltante(s)`,
          due: 'EN CURSO',
          page: 'Evaluaciones y notas',
          sectionId: sec.id,
        })
      }

      const sesProg = calculateSectionSessionProgress(sec, db.sessions)
      if (sesProg.pending > 0) {
        items.push({
          id: `ses-${sec.id}`,
          icon: ClipboardCheck,
          tone: 'bg-emerald-100 text-emerald-700',
          title: 'Sesiones pendientes de dictado',
          detail: `${courseLabel} · ${sesProg.recorded}/${sesProg.planned} dictadas (${sesProg.percent}%)`,
          due: 'PERIODO',
          page: 'Sesiones de clase',
          sectionId: sec.id,
        })
      }
    }

    items.push({
      id: `period-end-${db.activePeriodCode}`,
      icon: BellRing,
      tone: 'bg-indigo-100 text-indigo-700',
      title: 'Cierre de periodo académico',
      detail: `Cierre de actas finales del periodo ${db.activePeriodCode} · ${periodEndLabel}`,
      due: 'PRÓXIMO',
      page: 'Actas',
    })

    return items.slice(0, 6)
  })()

  return (
    <div className="space-y-6">
      {/* Welcome Institutional Hero */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-unaj-950 via-unaj-900 to-unaj-700 text-white p-6 sm:p-7 shadow-lg">
        <div
          className="absolute -right-12 -top-12 h-56 w-56 rounded-full bg-sky-400/15 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-semibold tracking-wider text-sky-200 mb-2.5">
              <CalendarDays size={13} />
              PERIODO ACADÉMICO {db.activePeriodCode}
            </div>
            <div className="mb-2 text-xs font-medium capitalize text-sky-100/80">{formatLimaDate(now)}</div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {greetingForDate(now)}, {currentTeacher.shortName}
            </h1>
            <p className="text-sm text-sky-100/85 mt-1">
              {currentTeacher.school} · Facultad de {currentTeacher.faculty} · Universidad Nacional de Juliaca
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('Sesiones de clase')}
              className="rounded-xl bg-white text-unaj-900 hover:bg-sky-50 px-4 py-2.5 text-xs sm:text-sm font-bold shadow-sm transition inline-flex items-center gap-2"
            >
              <ClipboardCheck size={16} /> Registrar sesión
            </button>
            <button
              type="button"
              onClick={() => onNavigate('Asistencia')}
              className="rounded-xl bg-white/15 hover:bg-white/20 border border-white/20 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold transition inline-flex items-center gap-2"
            >
              <Users size={16} /> Tomar asistencia
            </button>
          </div>
        </div>
      </section>

      {/* 5 Summary KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <StatCard
          label="Cursos asignados"
          value={String(activeSections.length).padStart(2, '0')}
          note={`Periodo ${db.activePeriodCode}`}
          icon={BookOpen}
          color="blue"
          onClick={() => onNavigate('Mis cursos')}
        />
        <StatCard
          label="Horas lectivas"
          value={weeklyHours}
          suffix={`/ ${currentTeacher.maxWeeklyHours} h`}
          note="Control de carga máxima semanal"
          icon={Clock3}
          color="indigo"
          progress={Math.round((weeklyHours / currentTeacher.maxWeeklyHours) * 100)}
        />
        <StatCard
          label="Actas pendientes"
          value={String(pendingActs).padStart(2, '0')}
          note="Requieren validación o cierre"
          icon={FileCheck2}
          color="amber"
          badge={pendingActs > 0 ? 'Atención' : undefined}
          onClick={() => onNavigate('Actas')}
        />
        <StatCard
          label="Avance promedio de sílabos"
          value={`${avgSyllabus}%`}
          note="Completitud silábica del periodo"
          icon={BookMarked}
          color="sky"
          progress={avgSyllabus}
          onClick={() => onNavigate('Sílabos')}
        />
        <StatCard
          label="Asistencia registrada"
          value={`${attendanceAvg}%`}
          note={`${attendanceRecordsCount} sesiones tomadas`}
          icon={CheckCircle2}
          color="emerald"
          progress={attendanceAvg}
          onClick={() => onNavigate('Asistencia')}
        />
      </section>

      {/* Mis Cursos + Actividades Pendientes */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <section className="xl:col-span-8 institutional-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
                CARGA ACADÉMICA {db.activePeriodCode}
              </div>
              <h2 className="text-lg font-bold text-slate-900">Mis cursos</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('Mis cursos')}
              className="text-xs font-bold text-unaj-700 hover:text-unaj-900 inline-flex items-center gap-1"
            >
              Ver todos <ArrowRight size={14} />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeSections.map((sec) => {
              const sub = db.subjects.find((s) => s.id === sec.subjectId)
              const syl = db.syllabi.find((s) => s.sectionId === sec.id)
              const sesProgress = calculateSectionSessionProgress(sec, db.sessions)
              const sylProgress = calculateSyllabusProgress(syl)

              return (
                <article
                  key={sec.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between hover:border-unaj-300 hover:bg-white transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="rounded-lg bg-unaj-100 text-unaj-800 px-2 py-0.5 text-[11px] font-bold">
                        {sub?.code} · Sec. {sec.section}
                      </span>
                      <StatusBadge status={syl?.status || 'Borrador'} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{sub?.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{sub?.school}</p>

                    <div className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Users size={13} className="text-slate-400" />
                        {sec.enrolledStudentIds.length} estudiantes
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin size={13} className="text-slate-400" />
                        {sec.room}
                      </span>
                      <span className="col-span-2 inline-flex items-center gap-1.5">
                        <Clock3 size={13} className="text-slate-400 shrink-0" />
                        <span className="truncate">{sec.scheduleText}</span>
                      </span>
                    </div>

                    <div className="mt-3 space-y-2">
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-500 font-medium">Completitud del sílabo</span>
                          <strong className="text-slate-800">{sylProgress}%</strong>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full rounded-full bg-sky-600" style={{ width: `${sylProgress}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-500 font-medium">
                            Avance de sesiones ({sesProgress.recorded}/{sesProgress.planned})
                          </span>
                          <strong className="text-slate-900">{sesProgress.percent}%</strong>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full rounded-full bg-unaj-700" style={{ width: `${sesProgress.percent}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectCourse(sec.id, 'Mis cursos')}
                    className="mt-4 w-full rounded-xl border border-unaj-200 bg-white hover:bg-unaj-800 hover:text-white hover:border-unaj-800 text-unaj-800 py-2 text-xs font-bold transition inline-flex items-center justify-center gap-1.5"
                  >
                    Gestionar curso <ArrowRight size={14} />
                  </button>
                </article>
              )
            })}
          </div>
        </section>

        {/* Actividades Pendientes */}
        <section className="xl:col-span-4 institutional-card p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
              RECORDATORIOS Y PLAZOS
            </div>
            <h2 className="text-lg font-bold text-slate-900">Actividades pendientes</h2>
          </div>

          <div className="space-y-2.5 flex-1">
            {pendingActivities.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    item.sectionId
                      ? onSelectCourse(item.sectionId, item.page)
                      : onNavigate(item.page)
                  }
                  className="w-full text-left rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-unaj-50 hover:border-unaj-200 p-3 flex items-start gap-3 transition"
                >
                  <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${item.tone}`}>
                    <Icon size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{item.title}</span>
                      <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                        {item.due}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{item.detail}</p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
            <AlertTriangle size={14} className="text-amber-500 shrink-0" />
            <span>Revisa los plazos del calendario académico {db.activePeriodCode}.</span>
          </div>
        </section>
      </div>

      {/* Calendario semanal compacto */}
      <section className="institutional-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              CALENDARIO SEMANAL COMPACTO
            </div>
            <h2 className="text-lg font-bold text-slate-900">Próximas clases de la semana</h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('Mi horario')}
            className="text-xs font-bold text-unaj-700 hover:underline inline-flex items-center gap-1"
          >
            Ver horario completo <ArrowRight size={14} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {upcomingByDay.map((day) => (
            <div
              key={day.dayLbl}
              className={`rounded-xl border p-3 ${
                day.dayIndex === todayLimaIndex
                  ? 'border-unaj-400 bg-unaj-50/60 ring-1 ring-unaj-200'
                  : 'border-slate-200 bg-slate-50/40'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-extrabold text-unaj-900 inline-flex items-center gap-1.5">
                  {day.dayLbl}
                  {day.dayIndex === todayLimaIndex && (
                    <span className="rounded bg-unaj-700 px-1.5 py-0.5 text-[9px] font-bold text-white">HOY</span>
                  )}
                </span>
                <span className="text-[11px] text-slate-500 font-medium">
                  {day.blocks.length} {day.blocks.length === 1 ? 'clase' : 'clases'}
                </span>
              </div>
              <div className="space-y-2">
                {day.blocks.map((b) => (
                  <button
                    key={`${b.sectionId}-${b.startHour}`}
                    type="button"
                    onClick={() => onNavigate('Mi horario')}
                    className="w-full text-left rounded-lg bg-white border border-slate-200 p-2 hover:border-unaj-300 transition shadow-2xs"
                  >
                    <div className="text-[10px] font-bold text-unaj-700">
                      {formatHourDecimal(b.startHour)} – {formatHourDecimal(b.endHour)}
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate mt-0.5">{b.courseName}</div>
                    <div className="text-[11px] text-slate-500">
                      {b.room} · Sec. {b.section}
                    </div>
                  </button>
                ))}
                {day.blocks.length === 0 && (
                  <div className="text-[11px] text-slate-400 py-2 text-center">Sin clases</div>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <ShieldCheck size={14} className="text-emerald-600" />
          <span>Datos académicos sincronizados · Universidad Nacional de Juliaca</span>
        </div>
      </section>
    </div>
  )
}
