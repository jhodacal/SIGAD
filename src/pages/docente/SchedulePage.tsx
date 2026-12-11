import { useState } from 'react'
import { CalendarClock, Clock3, Download, List, MapPin, Smartphone, Table, X } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { useAcademic } from '../../context/AcademicContext'
import { CourseColor } from '../../types/academic'
import { formatHourDecimal } from '../../utils/dateTime'
import { downloadInstitutionalDocument } from '../../utils/exporters'

const START_HOUR = 7
const END_HOUR = 22
const HOUR_HEIGHT = 54

const COURSE_COLORS: Record<CourseColor, string> = {
  blue: 'bg-unaj-100 border-unaj-300 text-unaj-950',
  indigo: 'bg-indigo-50 border-indigo-300 text-indigo-950',
  teal: 'bg-teal-50 border-teal-300 text-teal-950',
  sky: 'bg-sky-50 border-sky-300 text-sky-950',
}

const DOT_COLORS: Record<CourseColor, string> = {
  blue: 'bg-unaj-700',
  indigo: 'bg-indigo-600',
  teal: 'bg-teal-600',
  sky: 'bg-sky-500',
}

export function SchedulePage() {
  const { db, currentTeacher, backendConnected, notify } = useAcademic()
  const [view, setView] = useState<'semanal' | 'lista' | 'movil'>('semanal')
  const [alertVisible, setAlertVisible] = useState(true)

  const activeSections = db.sections.filter(
    (s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode
  )

  const reprogrammed = activeSections.find((s) => s.reprogrammedNote)
  const days = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i)

  const allBlocks = activeSections.flatMap((sec) => {
    const sub = db.subjects.find((item) => item.id === sec.subjectId)
    return sec.scheduleBlocks.map((b) => ({
      ...b,
      sectionId: sec.id,
      code: sub?.code || '',
      courseName: sub?.name || '',
      section: sec.section,
      color: sec.color,
    }))
  })
  allBlocks.sort((a, b) => a.dayIndex - b.dayIndex || a.startHour - b.startHour)

  const handleDownloadSchedule = () => {
    if (backendConnected) {
      window.open(
        `/api/reports/export?type=horario&format=pdf&period=${encodeURIComponent(db.activePeriodCode)}&teacherId=${encodeURIComponent(currentTeacher.id)}`,
        '_blank'
      )
      notify('Descargando horario docente en PDF')
      return
    }
    downloadInstitutionalDocument({
      filename: `SIGAD_Horario_${db.activePeriodCode}.html`,
      title: 'Horario Académico Docente',
      subtitle: 'Distribución semanal de clases de lunes a sábado.',
      period: db.activePeriodCode,
      author: currentTeacher.fullName,
      metadata: [
        ['Docente', currentTeacher.fullName],
        ['Código', currentTeacher.code],
        ['Escuela', currentTeacher.school],
        ['Periodo', db.activePeriodCode],
      ],
      headers: ['Día', 'Horario', 'Código', 'Asignatura', 'Sección', 'Aula'],
      rows: allBlocks.map((b) => [
        b.dayName,
        `${formatHourDecimal(b.startHour)} – ${formatHourDecimal(b.startHour + b.durationHours)}`,
        b.code,
        b.courseName,
        b.section,
        b.room,
      ]),
    })
    notify('Horario descargado correctamente')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi horario"
        subtitle="Consulta tus bloques horarios semanales de lunes a sábado, aulas asignadas y posibles reprogramaciones."
        action={
          <button
            type="button"
            onClick={handleDownloadSchedule}
            className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-700 inline-flex items-center gap-2 shadow-2xs"
          >
            <Download size={16} /> Descargar horario
          </button>
        }
      />

      {reprogrammed && alertVisible && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-amber-950"
        >
          <div className="h-9 w-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <CalendarClock size={18} />
          </div>
          <div className="flex-1 text-sm">
            <strong className="block font-bold">Alerta de reprogramación de horario</strong>
            <p className="text-xs sm:text-sm text-amber-900 mt-0.5">{reprogrammed.reprogrammedNote}</p>
          </div>
          <button
            type="button"
            onClick={() => setAlertVisible(false)}
            aria-label="Ocultar alerta"
            className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* View Switcher Toolbar */}
      <div className="institutional-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs sm:text-sm text-slate-600">
          Periodo <strong className="text-slate-900">{db.activePeriodCode}</strong> · {allBlocks.length} bloques
          semanales programados
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setView('semanal')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              view === 'semanal' ? 'bg-white text-unaj-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table size={14} /> Vista semanal
          </button>
          <button
            type="button"
            onClick={() => setView('lista')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              view === 'lista' ? 'bg-white text-unaj-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List size={14} /> Vista de lista
          </button>
          <button
            type="button"
            onClick={() => setView('movil')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              view === 'movil' ? 'bg-white text-unaj-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone size={14} /> Vista móvil
          </button>
        </div>
      </div>

      {/* Weekly Calendar Grid */}
      {view === 'semanal' && (
        <div className="institutional-card p-4 overflow-x-auto">
          <div className="min-w-[780px]">
            <div className="grid grid-cols-[72px_repeat(6,1fr)] border-b border-slate-200 pb-2 mb-2 text-center">
              <div className="text-[11px] font-bold text-slate-400 self-center">HORA</div>
              {days.map((d) => (
                <div key={d} className="text-xs font-extrabold uppercase tracking-wider text-unaj-900 py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-[72px_repeat(6,1fr)]">
              {/* Time axis */}
              <div className="divide-y divide-slate-100">
                {hours.map((hour) => (
                  <div
                    key={hour}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="text-xs font-semibold text-slate-400 pr-3 pt-1.5 text-right"
                  >
                    {formatHourDecimal(hour)}
                  </div>
                ))}
              </div>

              {/* Proportional Day Columns (07:00–22:00, supports :30 and late blocks) */}
              {days.map((dayName, dayIdx) => {
                const dayBlocks = allBlocks.filter((b) => b.dayIndex === dayIdx)
                return (
                  <div
                    key={dayName}
                    style={{ height: `${hours.length * HOUR_HEIGHT}px` }}
                    className="relative border-l border-slate-100"
                  >
                    {hours.map((hour) => (
                      <div
                        key={hour}
                        style={{ height: `${HOUR_HEIGHT}px` }}
                        className="border-b border-slate-100/90"
                      />
                    ))}

                    {dayBlocks.map((b, idx) => {
                      const clampedStart = Math.max(START_HOUR, Math.min(END_HOUR - 0.5, b.startHour))
                      const end = Math.min(END_HOUR, b.startHour + Math.max(0.5, b.durationHours))
                      const topPx = (clampedStart - START_HOUR) * HOUR_HEIGHT + 2
                      const heightPx = Math.max(36, (end - clampedStart) * HOUR_HEIGHT - 4)
                      return (
                        <div
                          key={`${b.sectionId}-${b.startHour}-${idx}`}
                          style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                          className={`absolute left-1 right-1 z-10 rounded-xl border p-2 shadow-xs flex flex-col justify-between overflow-hidden ${
                            COURSE_COLORS[b.color]
                          }`}
                        >
                          <div>
                            <div className="text-[10px] font-bold opacity-80">
                              {formatHourDecimal(b.startHour)} – {formatHourDecimal(b.startHour + b.durationHours)}
                            </div>
                            <div className="text-xs font-extrabold leading-snug mt-0.5 line-clamp-2">
                              {b.courseName}
                            </div>
                          </div>
                          <div className="text-[10px] font-semibold opacity-90 truncate">
                            {b.room} · Sec. {b.section}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* List View */}
      {view === 'lista' && (
        <div className="institutional-card divide-y divide-slate-100">
          {allBlocks.map((b) => (
            <div
              key={`${b.sectionId}-${b.dayIndex}-${b.startHour}`}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
            >
              <div className="flex items-center gap-3.5">
                <span className={`h-10 w-1.5 rounded-full ${DOT_COLORS[b.color]}`} />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-unaj-700">
                    {b.dayName} · {b.type}
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {b.courseName} ({b.code})
                  </div>
                  <div className="text-xs text-slate-500">
                    Sección {b.section} · {b.room}
                  </div>
                </div>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-unaj-50 border border-unaj-100 px-3 py-1.5 text-xs font-bold text-unaj-900 self-start sm:self-center">
                <Clock3 size={14} />
                {formatHourDecimal(b.startHour)} – {formatHourDecimal(b.startHour + b.durationHours)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Mobile Compact Cards View */}
      {view === 'movil' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {days.map((dayName, dayIdx) => {
            const dayBlocks = allBlocks.filter((b) => b.dayIndex === dayIdx)
            return (
              <div key={dayName} className="institutional-card p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <strong className="text-sm font-bold text-unaj-900">{dayName}</strong>
                  <span className="text-xs text-slate-500">{dayBlocks.length} bloques</span>
                </div>
                {dayBlocks.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center">Sin clases programadas</p>
                ) : (
                  dayBlocks.map((b) => (
                    <div key={`${b.sectionId}-${b.startHour}`} className={`rounded-xl border p-3 ${COURSE_COLORS[b.color]}`}>
                      <div className="text-[11px] font-bold">
                        {formatHourDecimal(b.startHour)} – {formatHourDecimal(b.startHour + b.durationHours)}
                      </div>
                      <div className="text-sm font-bold mt-0.5">{b.courseName}</div>
                      <div className="text-xs mt-1 flex items-center gap-2 opacity-90">
                        <span className="inline-flex items-center gap-1">
                          <MapPin size={12} /> {b.room}
                        </span>
                        <span>· Sec. {b.section}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Course Color Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 px-1">
        {activeSections.map((sec) => {
          const sub = db.subjects.find((s) => s.id === sec.subjectId)
          return (
            <span key={sec.id} className="inline-flex items-center gap-2 font-medium">
              <span className={`h-2.5 w-2.5 rounded-full ${DOT_COLORS[sec.color]}`} />
              {sub?.name} (Sec. {sec.section})
            </span>
          )
        })}
      </div>
    </div>
  )
}
