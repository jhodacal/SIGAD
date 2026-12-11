import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Download,
  Eye,
  MapPin,
  TrendingUp,
  Users,
} from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { apiClient } from '../../services/apiClient'
import { StudentNavPage, SyllabusRecord } from '../../types/academic'
import {
  calculateSectionSessionProgress,
  calculateStudentAttendanceSummary,
  calculateStudentAverage,
  formatShortDate,
  SYLLABUS_SECTION_KEYS,
} from '../../utils/calculations'
import { downloadInstitutionalDocument } from '../../utils/exporters'

const PASSING_MIN = 11
const WEEK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const
const SEGMENT_COLORS = [
  'bg-[#163d63]',
  'bg-[#1e6495]',
  'bg-[#0f8a6a]',
  'bg-[#5c6f84]',
  'bg-[#3b82f6]',
]

function formatDecimalHour(value: number): string {
  const hours = Math.floor(value)
  const minutes = Math.round((value - hours) * 60)
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

export function StudentPage({
  activePage,
  onNavigate,
}: {
  activePage: StudentNavPage
  onNavigate: (page: StudentNavPage) => void
}) {
  const { db, currentStudent, backendConnected, notify, refreshDatabase } = useAcademic()
  const lastSyncTokenRef = useRef<string | null>(null)
  const [viewingSyllabus, setViewingSyllabus] = useState<{
    courseName: string
    code: string
    section: string
    teacherName: string
    syllabus: SyllabusRecord
  } | null>(null)

  useEffect(() => {
    if (
      activePage !== 'Actividades académicas' &&
      activePage !== 'Mis calificaciones' &&
      activePage !== 'Mi resumen'
    ) {
      return
    }

    let checking = false
    const checkAndRefresh = async (force = false) => {
      if (document.visibilityState !== 'visible' || checking) return
      checking = true
      try {
        if (!backendConnected) {
          if (force) await refreshDatabase('estudiante')
          return
        }
        const sync = await apiClient.getSyncVersion()
        const token = `${sync.version}|${sync.gradeUpdatedAt}`
        if (force || lastSyncTokenRef.current === null || lastSyncTokenRef.current !== token) {
          lastSyncTokenRef.current = token
          await refreshDatabase('estudiante')
        }
      } catch {
        // Silencioso en caso de desconexión temporal
      } finally {
        checking = false
      }
    }

    void checkAndRefresh(true)
    const interval = window.setInterval(() => {
      void checkAndRefresh(false)
    }, 15_000)
    const onFocusOrVisible = () => {
      void checkAndRefresh(false)
    }
    window.addEventListener('focus', onFocusOrVisible)
    document.addEventListener('visibilitychange', onFocusOrVisible)

    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocusOrVisible)
      document.removeEventListener('visibilitychange', onFocusOrVisible)
    }
  }, [activePage, backendConnected, refreshDatabase])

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
    return enrolledSections
      .map((sec) => {
        const sub = db.subjects.find((s) => s.id === sec.subjectId)
        if (!sub) return null
        const teacher = db.teachers.find((t) => t.id === sec.teacherId)
        const evals = db.evaluations.filter((e) => e.sectionId === sec.id)
        const rawGradeState = db.gradeStates[sec.id]
        const isPublished = Boolean(rawGradeState?.published)
        const gradeState = isPublished ? rawGradeState : undefined
        const gradeCalc = isPublished
          ? calculateStudentAverage(currentStudent.id, evals, gradeState)
          : {
              average: null,
              hasMissing: true,
              isValidWeights: evals.reduce((s, e) => s + Number(e.weight || 0), 0) === 100,
              totalWeight: evals.reduce((s, e) => s + Number(e.weight || 0), 0),
              status: 'Pendiente' as const,
            }
        const sesProgress = calculateSectionSessionProgress(sec, db.sessions)
        const attSummary = calculateStudentAttendanceSummary(currentStudent.id, sec.id, db.attendanceRecords)
        const recentSessions = db.sessions.filter((s) => s.sectionId === sec.id).slice(0, 3)

        return {
          sec,
          sub,
          teacher,
          evals,
          isPublished,
          gradeState,
          gradeCalc,
          sesProgress,
          attSummary,
          recentSessions,
        }
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
  }, [enrolledSections, db, currentStudent.id])

  const overallAvg = useMemo(() => {
    const valid = courseSummaries
      .filter((c) => c.isPublished)
      .map((c) => c.gradeCalc.average)
      .filter((v): v is number => v !== null)
    if (!valid.length) return null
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
      .map((evaluation) => {
        const secGrade = db.gradeStates[evaluation.sectionId]
        const rawScore = secGrade?.published ? secGrade.scores[currentStudent.id]?.[evaluation.id] : undefined
        const hasStudentScore =
          rawScore !== undefined && rawScore !== null && rawScore !== '' && Number.isFinite(Number(rawScore))

        return {
          ...evaluation,
          status: hasStudentScore
            ? 'Calificada' as const
            : evaluation.status === 'Calificada'
              ? 'En evaluación' as const
              : evaluation.status,
        }
      })
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
  }, [db.evaluations, db.gradeStates, enrolledSections, currentStudent.id])

  const gradeOverview = useMemo(() => {
    const approvedCount = courseSummaries.filter(
      (c) => c.isPublished && c.gradeCalc.average !== null && c.gradeCalc.average >= PASSING_MIN
    ).length
    const publishedCount = courseSummaries.filter((c) => c.isPublished).length

    let totalEvals = 0
    let gradedEvals = 0
    let bestCourse: { name: string; average: number; maxScore: number | null } | null = null

    for (const c of courseSummaries) {
      totalEvals += c.evals.length
      if (!c.isPublished) continue
      let courseMax: number | null = null
      for (const ev of c.evals) {
        const raw = c.gradeState?.scores[currentStudent.id]?.[ev.id]
        if (raw !== undefined && raw !== '' && Number.isFinite(Number(raw))) {
          gradedEvals += 1
          const num = Number(raw)
          if (courseMax === null || num > courseMax) courseMax = num
        }
      }
      if (
        c.gradeCalc.average !== null &&
        (!bestCourse || c.gradeCalc.average > bestCourse.average)
      ) {
        bestCourse = {
          name: c.sub.name,
          average: c.gradeCalc.average,
          maxScore: courseMax,
        }
      }
    }

    const gradedPct = totalEvals > 0 ? Math.round((gradedEvals / totalEvals) * 100) : 0
    const diffFromMin = overallAvg !== null ? Number((overallAvg - PASSING_MIN).toFixed(1)) : null

    return {
      approvedCount,
      publishedCount,
      totalCourses: courseSummaries.length,
      gradedPct,
      diffFromMin,
      bestCourse,
    }
  }, [courseSummaries, currentStudent.id, overallAvg])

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
          <StatCard label="Promedio ponderado" value={overallAvg !== null ? overallAvg.toFixed(1) : '—'} note="Solo notas publicadas (0–20)" icon={Award} color="indigo" onClick={() => onNavigate('Mis calificaciones')} />
          <StatCard label="Asistencia promedio" value={`${overallAtt}%`} note="Consolidado de sesiones" icon={Users} color="emerald" progress={overallAtt} onClick={() => onNavigate('Mi asistencia')} />
          <StatCard label="Actividades registradas" value={upcomingActivities.length} note="Prácticas, trabajos y exámenes" icon={ClipboardCheck} color="sky" onClick={() => onNavigate('Actividades académicas')} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="institutional-card p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Avance silábico y notas por curso</h2>
            {courseSummaries.length === 0 ? (
              <EmptyState
                title="Sin cursos matriculados"
                description={`No tienes asignaturas registradas en el periodo ${db.activePeriodCode}.`}
              />
            ) : (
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
                        {c.isPublished && c.gradeCalc.average !== null ? c.gradeCalc.average.toFixed(1) : '—'}
                      </span>
                      <div className="text-[11px] text-slate-500">
                        {c.isPublished ? 'Publicado' : 'Sin publicar'}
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
            )}
          </section>

          <section className="institutional-card p-5 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">Cronograma de actividades académicas</h2>
            {upcomingActivities.length === 0 ? (
              <EmptyState
                title="Sin actividades programadas"
                description="Aún no se han programado evaluaciones en tus cursos matriculados."
              />
            ) : (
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
            )}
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
        {courseSummaries.length === 0 ? (
          <EmptyState
            title="Sin asignaturas matriculadas"
            description={`No cuentas con matrícula activa en el periodo ${db.activePeriodCode}.`}
          />
        ) : (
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
        )}
      </div>
    )
  }

  if (activePage === 'Mi horario') {
    const blocksByDay = WEEK_DAYS.map((dayName, dayIndex) => {
      const items = courseSummaries
        .flatMap((c) =>
          (c.sec.scheduleBlocks || [])
            .filter((b) => b.dayIndex === dayIndex)
            .map((b) => ({
              ...b,
              courseName: c.sub.name,
              code: c.sub.code,
              section: c.sec.section,
              teacherName: c.teacher?.shortName || 'Por asignar',
              room: b.room || c.sec.room,
            }))
        )
        .sort((a, b) => a.startHour - b.startHour)
      return { dayName, dayIndex, items }
    })
    const totalBlocks = blocksByDay.reduce((sum, d) => sum + d.items.length, 0)

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow={`HORARIO SEMANAL · ${db.activePeriodCode}`}
          title="Mi horario de clases"
          subtitle="Distribución semanal de tus asignaturas matriculadas de lunes a sábado con aulas y docentes."
        />

        {courseSummaries.length === 0 || totalBlocks === 0 ? (
          <EmptyState
            title="Sin bloques horarios registrados"
            description={`No existen horarios publicados para tus cursos en el periodo ${db.activePeriodCode}.`}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {blocksByDay.map((day) => (
              <section key={day.dayName} className="institutional-card p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <CalendarDays size={15} className="text-unaj-700" />
                    {day.dayName}
                  </h2>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                    {day.items.length === 1 ? '1 bloque' : `${day.items.length} bloques`}
                  </span>
                </div>
                {day.items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">Sin clases programadas</p>
                ) : (
                  <div className="space-y-2.5">
                    {day.items.map((block, idx) => (
                      <div
                        key={`${block.code}-${block.startHour}-${idx}`}
                        className="rounded-xl border border-unaj-100 bg-unaj-50/40 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-unaj-900 tabular-nums">
                            {formatDecimalHour(block.startHour)} – {formatDecimalHour(block.startHour + block.durationHours)}
                          </span>
                          <span className="rounded-md bg-white border border-unaj-200 px-1.5 py-0.5 text-[10px] font-bold text-unaj-700">
                            {block.type}
                          </span>
                        </div>
                        <div className="font-bold text-sm text-slate-900 leading-snug">{block.courseName}</div>
                        <div className="text-xs text-slate-500">
                          {block.code} · Sec. {block.section} · {block.teacherName}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                          <MapPin size={12} className="text-unaj-600" />
                          {block.room}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (activePage === 'Sílabos') {
    const approvedSyllabi = courseSummaries
      .map((c) => {
        const syl = db.syllabi.find((s) => s.sectionId === c.sec.id && s.status === 'Aprobado')
        return syl ? { ...c, syllabus: syl } : null
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item))

    const handleDownloadApprovedSyllabus = (item: (typeof approvedSyllabi)[number]) => {
      downloadInstitutionalDocument({
        filename: `Silabo_${item.sub.code}_${db.activePeriodCode}.html`,
        title: `Sílabo oficial — ${item.sub.name}`,
        subtitle: `Documento curricular aprobado · Periodo ${db.activePeriodCode}`,
        period: db.activePeriodCode,
        author: item.teacher?.fullName || 'Docente UNAJ',
        metadata: [
          ['Código', item.sub.code],
          ['Asignatura', item.sub.name],
          ['Sección', item.sec.section],
          ['Docente', item.teacher?.fullName || 'Por asignar'],
        ],
        headers: ['Sección del sílabo', 'Contenido'],
        rows: SYLLABUS_SECTION_KEYS.map((secKey) => [
          secKey.title,
          item.syllabus.sections[secKey.key] || 'Sin contenido registrado',
        ]),
      })
      notify(`Sílabo de ${item.sub.name} descargado correctamente.`, 'success')
    }

    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="DOCUMENTACIÓN CURRICULAR"
          title="Sílabos aprobados"
          subtitle="Consulta y descarga los sílabos oficialmente aprobados por la Dirección de Escuela de tus cursos matriculados."
        />

        {approvedSyllabi.length === 0 ? (
          <EmptyState
            title="Sin sílabos aprobados disponibles"
            description="Cuando la Dirección de Escuela apruebe los sílabos de tus asignaturas matriculadas, aparecerán aquí para consulta."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {approvedSyllabi.map((item) => (
              <article key={item.sec.id} className="institutional-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 px-2 py-0.5 text-xs font-bold">
                      {item.sub.code} · Sec. {item.sec.section}
                    </span>
                    <h3 className="text-base font-bold text-slate-900 mt-1.5">{item.sub.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Docente: {item.teacher?.fullName || 'Por asignar'}
                    </p>
                  </div>
                  <StatusBadge status="Aprobado" />
                </div>

                <p className="text-xs text-slate-600 line-clamp-3">
                  {item.syllabus.sections.summary || item.syllabus.sections.generalData || 'Sílabo aprobado disponible para lectura completa.'}
                </p>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">
                    Actualizado: {item.syllabus.updatedAt || '—'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setViewingSyllabus({
                          courseName: item.sub.name,
                          code: item.sub.code,
                          section: item.sec.section,
                          teacherName: item.teacher?.fullName || 'Por asignar',
                          syllabus: item.syllabus,
                        })
                      }
                      className="rounded-xl border border-slate-200 bg-white hover:bg-unaj-50 text-slate-700 hover:text-unaj-800 px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Eye size={14} /> Ver sílabo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadApprovedSyllabus(item)}
                      className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Download size={14} /> Descargar
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        <Modal
          open={Boolean(viewingSyllabus)}
          onClose={() => setViewingSyllabus(null)}
          title={viewingSyllabus ? `${viewingSyllabus.courseName} (${viewingSyllabus.code})` : 'Sílabo aprobado'}
          kicker={`SÍLABO APROBADO · SECCIÓN ${viewingSyllabus?.section || ''}`}
          wide
        >
          {viewingSyllabus && (
            <div className="space-y-4">
              <div className="rounded-xl bg-unaj-50 border border-unaj-100 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-unaj-900 inline-flex items-center gap-1.5">
                  <BookMarked size={14} /> Docente: {viewingSyllabus.teacherName}
                </span>
                <span className="text-slate-600">Periodo {db.activePeriodCode}</span>
              </div>
              <div className="space-y-3">
                {SYLLABUS_SECTION_KEYS.map((secKey, index) => (
                  <div key={secKey.key} className="rounded-xl border border-slate-200 p-3.5 bg-white">
                    <div className="text-xs font-bold text-unaj-800 mb-1">
                      {index + 1}. {secKey.title}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {viewingSyllabus.syllabus.sections[secKey.key] || 'Sin detalle registrado.'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Modal>
      </div>
    )
  }

  const handleDownloadBoleta = () => {
    if (backendConnected) {
      window.open(apiClient.getStudentBoletaPdfUrl(db.activePeriodCode), '_blank', 'noopener,noreferrer')
      notify('Descarga de boleta oficial en PDF iniciada.', 'success')
      return
    }
    const rows = courseSummaries.map((c) => {
      if (!c.isPublished) {
        return [
          `${c.sub.code} · Sec. ${c.sec.section}`,
          c.sub.name,
          c.teacher?.fullName || '—',
          'Pendiente de publicación por el docente',
          '—',
          'Pendiente',
        ]
      }
      const detail = c.evals
        .map((ev) => {
          const raw = c.gradeState?.scores[currentStudent.id]?.[ev.id]
          const val = raw !== undefined && raw !== '' ? raw : '—'
          return `${ev.type} (${ev.weight}%): ${val}`
        })
        .join(' · ')
      return [
        `${c.sub.code} · Sec. ${c.sec.section}`,
        c.sub.name,
        c.teacher?.fullName || '—',
        detail || 'Sin evaluaciones',
        c.gradeCalc.average !== null ? c.gradeCalc.average.toFixed(1) : '—',
        c.gradeCalc.status,
      ]
    })

    downloadInstitutionalDocument({
      filename: `boleta_notas_${currentStudent.code}_${db.activePeriodCode}.html`,
      title: 'Boleta de Calificaciones',
      subtitle: `Consolidado oficial de evaluaciones publicadas y promedios ponderados del periodo ${db.activePeriodCode}.`,
      period: db.activePeriodCode,
      author: currentStudent.fullName,
      metadata: [
        ['Estudiante', currentStudent.fullName],
        ['Código', currentStudent.code],
        ['Escuela Profesional', currentStudent.school],
        ['Promedio General', overallAvg !== null ? `${overallAvg.toFixed(1)} / 20.0` : 'Pendiente'],
      ],
      headers: ['Código / Sec.', 'Asignatura', 'Docente', 'Detalle de evaluaciones', 'Promedio', 'Estado'],
      rows,
      footerNote: `Publicadas: ${gradeOverview.publishedCount} de ${gradeOverview.totalCourses} · Aprobadas: ${gradeOverview.approvedCount} · Generado desde SIGAD`,
    })
    notify('Boleta de calificaciones descargada correctamente.', 'success')
  }

  if (activePage === 'Mis calificaciones') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="BOLETA DE NOTAS EN VIVO"
          title="Consulta de calificaciones"
          subtitle="Resumen general del ciclo y aporte proporcional de cada evaluación publicada al promedio final."
          action={
            <button
              type="button"
              onClick={handleDownloadBoleta}
              className="inline-flex items-center gap-2 rounded-xl bg-unaj-900 hover:bg-unaj-950 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm transition"
            >
              <Download size={15} />
              <span>{backendConnected ? 'Descargar boleta PDF' : 'Descargar boleta'}</span>
            </button>
          }
        />

        {/* Top 3 KPI Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="institutional-card p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Promedio general {db.activePeriodCode}
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                  {overallAvg !== null ? overallAvg.toFixed(1) : '—'}
                </span>
                <span className="text-xs font-semibold text-slate-400">/ 20.0</span>
              </div>
              <p
                className={`mt-2 text-xs font-medium ${
                  gradeOverview.diffFromMin === null
                    ? 'text-slate-500'
                    : gradeOverview.diffFromMin >= 0
                      ? 'text-emerald-700'
                      : 'text-rose-600'
                }`}
              >
                {gradeOverview.diffFromMin === null
                  ? 'Sin calificaciones publicadas aún'
                  : gradeOverview.diffFromMin >= 0
                    ? `+${gradeOverview.diffFromMin.toFixed(1)} puntos sobre nota mínima`
                    : `${gradeOverview.diffFromMin.toFixed(1)} puntos bajo nota mínima`}
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-sky-50 border border-sky-100 text-unaj-700 flex items-center justify-center shrink-0">
              <BarChart3 size={20} />
            </div>
          </div>

          <div className="institutional-card p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Asignaturas aprobadas
              </div>
              <div className="mt-1.5 flex items-baseline gap-1.5">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums leading-none">
                  {gradeOverview.approvedCount}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  de {gradeOverview.totalCourses} {gradeOverview.totalCourses === 1 ? 'curso' : 'cursos'}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {gradeOverview.publishedCount} de {gradeOverview.totalCourses} con notas publicadas ({gradeOverview.gradedPct}% eval.)
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </div>

          <div className="institutional-card p-5 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Mejor rendimiento
              </div>
              <div className="mt-1.5 text-lg font-extrabold text-slate-900 truncate">
                {gradeOverview.bestCourse ? gradeOverview.bestCourse.name : 'Sin notas publicadas'}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {gradeOverview.bestCourse
                  ? `Promedio ${gradeOverview.bestCourse.average.toFixed(1)}${
                      gradeOverview.bestCourse.maxScore !== null
                        ? ` · Nota máx. ${gradeOverview.bestCourse.maxScore}`
                        : ''
                    }`
                  : 'Esperando publicación del docente'}
              </p>
            </div>
            <div className="h-11 w-11 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <TrendingUp size={20} />
            </div>
          </div>
        </div>

        {/* Per-Course Detailed Grade Cards */}
        {courseSummaries.length === 0 ? (
          <EmptyState
            title="Sin asignaturas matriculadas"
            description={`No tienes cursos registrados en el periodo ${db.activePeriodCode}.`}
          />
        ) : (
        <div className="space-y-5">
          {courseSummaries.map((c) => {
            const evalItems = c.evals.map((ev, idx) => {
              const raw = c.isPublished ? c.gradeState?.scores[currentStudent.id]?.[ev.id] : undefined
              const hasScore = raw !== undefined && raw !== '' && Number.isFinite(Number(raw))
              const numericScore = hasScore ? Math.min(20, Math.max(0, Number(raw))) : null
              const contribution = numericScore !== null ? (numericScore * ev.weight) / 100 : 0
              return {
                ev,
                hasScore,
                numericScore,
                contribution,
                colorClass: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
              }
            })

            const rawAccumulated = evalItems.reduce((sum, item) => sum + item.contribution, 0)
            const accumulatedPoints = Math.min(20, rawAccumulated)
            const scaleFactor = rawAccumulated > 20 ? 20 / rawAccumulated : 1

            return (
              <section key={c.sec.id} className="institutional-card p-5 sm:p-6 space-y-5">
                {/* Course Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                        {c.sub.name}
                      </h2>
                      <span className="rounded-md bg-slate-100 border border-slate-200/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                        {c.sub.code} · Sec. {c.sec.section}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Docente: {c.teacher?.fullName || 'Por asignar'}
                    </p>
                  </div>

                  <div className="flex items-center gap-3.5 shrink-0">
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Promedio ponderado
                      </div>
                      <div
                        className={`text-2xl sm:text-[1.75rem] font-extrabold leading-tight tabular-nums ${
                          c.isPublished && c.gradeCalc.average !== null && c.gradeCalc.average < PASSING_MIN
                            ? 'text-rose-600'
                            : 'text-unaj-900'
                        }`}
                      >
                        {c.isPublished && c.gradeCalc.average !== null ? c.gradeCalc.average.toFixed(1) : '—'}
                      </div>
                    </div>
                    <StatusBadge status={c.isPublished ? c.gradeCalc.status : 'Pendiente'} />
                  </div>
                </div>

                {!c.isPublished ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
                    <strong>Pendiente de publicación:</strong> El docente aún no ha publicado oficialmente las calificaciones de esta asignatura. Cuando sean publicadas aparecerán aquí automáticamente.
                  </div>
                ) : (
                  <>
                    {/* Accumulated Contribution Progress Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-500 font-medium">
                          Aporte acumulado hacia 20 puntos (mínimo aprobatorio: {PASSING_MIN})
                        </span>
                        <span className="font-bold text-slate-700 tabular-nums">
                          {accumulatedPoints.toFixed(1)} / 20.0 pts
                        </span>
                      </div>
                      <div className="relative h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
                        {evalItems.map((item) => {
                          const pct = Math.min(100, Math.max(0, ((item.contribution * scaleFactor) / 20) * 100))
                          if (pct <= 0) return null
                          return (
                            <div
                              key={item.ev.id}
                              style={{ width: `${pct}%` }}
                              title={`${item.ev.name} (${item.ev.weight}%): +${item.contribution.toFixed(1)} pts`}
                              className={`h-full ${item.colorClass} border-r border-white/60 last:border-r-0 transition-all duration-300`}
                            />
                          )
                        })}
                        {/* Passing threshold marker at 11 / 20 = 55% */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-slate-400/60 pointer-events-none"
                          style={{ left: `${(PASSING_MIN / 20) * 100}%` }}
                          title={`Mínimo aprobatorio: ${PASSING_MIN}`}
                        />
                      </div>
                    </div>

                    {/* 4-Column Evaluation Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      {evalItems.map(({ ev, hasScore, numericScore, contribution }) => (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-slate-200/90 bg-slate-50/50 hover:bg-white hover:border-slate-300/90 transition p-4 flex flex-col justify-between min-h-[124px]"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-500">{ev.type}</span>
                              <span className="rounded-md bg-sky-50 border border-sky-100 text-unaj-800 px-2 py-0.5 text-[11px] font-bold tabular-nums">
                                {ev.weight}%
                              </span>
                            </div>
                            <div className="text-sm font-bold text-slate-900 leading-snug mt-2">
                              {ev.name}
                            </div>
                          </div>

                          <div className="mt-4 flex items-end justify-between gap-2">
                            <span className="text-[11px] text-slate-400">
                              {formatShortDate(ev.scheduledDate)}
                            </span>
                            <div className="text-right">
                              <div
                                className={`text-2xl font-extrabold leading-none tabular-nums ${
                                  numericScore !== null && numericScore < PASSING_MIN
                                    ? 'text-rose-600'
                                    : 'text-slate-900'
                                }`}
                              >
                                {hasScore ? numericScore : '—'}
                              </div>
                              <div className="text-[11px] font-semibold text-slate-500 mt-1 tabular-nums">
                                {hasScore ? `+${contribution.toFixed(1)} pts` : 'Pendiente'}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )
          })}
        </div>
        )}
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

        {courseSummaries.length === 0 ? (
          <EmptyState
            title="Sin registros de asistencia"
            description={`No tienes asignaturas matriculadas en el periodo ${db.activePeriodCode}.`}
          />
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {courseSummaries.map((c) => (
            <div key={c.sec.id} className="institutional-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-base text-slate-900">{c.sub.name}</h3>
                  <p className="text-xs text-slate-500">
                    {c.sub.code} · {c.attSummary.totalSessions === 0 ? 'Sin sesiones registradas' : `${c.attSummary.totalSessions} sesiones registradas`}
                  </p>
                </div>
                <StatusBadge
                  status={
                    c.attSummary.totalSessions === 0
                      ? 'Pendiente'
                      : c.attSummary.atRisk
                      ? 'En riesgo'
                      : 'Regular'
                  }
                />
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
                  <strong>{c.attSummary.totalSessions === 0 ? 'Sin registros' : `${c.attSummary.rate}%`}</strong>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      c.attSummary.totalSessions === 0
                        ? 'bg-slate-300'
                        : c.attSummary.atRisk
                        ? 'bg-rose-500'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${c.attSummary.totalSessions === 0 ? 0 : c.attSummary.rate}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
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
      {upcomingActivities.length === 0 ? (
        <EmptyState
          title="Sin actividades programadas"
          description="Cuando tus docentes programen prácticas, trabajos o exámenes aparecerán en esta agenda."
        />
      ) : (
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
      )}
    </div>
  )
}
