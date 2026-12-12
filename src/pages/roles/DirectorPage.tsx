import { useState } from 'react'
import {
  AlertTriangle,
  BookMarked,
  CalendarDays,
  Check,
  Clock3,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Plus,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { DirectorNavPage, ScheduleBlock } from '../../types/academic'
import {
  calculateStudentAverage,
  calculateSyllabusProgress,
  calculateTeacherWeeklyHours,
} from '../../utils/calculations'
import { ReportsPage } from '../docente/ReportsPage'

const WEEK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const toTimeInput = (hours: number) => {
  if (!Number.isFinite(hours)) return '08:00'
  const clamped = Math.max(0, Math.min(23.5, hours))
  const minutes = Math.round(clamped * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
const fromTimeInput = (value: string, fallback: number) => {
  if (!value || !value.includes(':')) return fallback
  const [hours, minutes] = value.split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return fallback
  return hours + minutes / 60
}
const validateScheduleBlocks = (blocks: ScheduleBlock[]): string | null => {
  if (!blocks.length) return 'Agrega al menos un bloque horario.'
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i]
    if (!Number.isFinite(b.startHour) || !Number.isFinite(b.durationHours)) {
      return `El bloque ${i + 1} tiene una hora inválida.`
    }
    if (b.durationHours <= 0) {
      return `En el bloque ${i + 1}, la hora de fin debe ser mayor a la hora de inicio.`
    }
    if (b.startHour < 7 || b.startHour + b.durationHours > 22) {
      return `El bloque ${i + 1} debe estar dentro del horario institucional (07:00–22:00).`
    }
  }
  return null
}
const makeDefaultSchedule = (weeklyHours: number, room: string): ScheduleBlock[] => {
  let remaining = Math.max(2, weeklyHours)
  const dayIndexes = [0, 2, 4, 1, 3, 5]
  return dayIndexes.flatMap((dayIndex) => {
    if (remaining <= 0) return []
    const durationHours = Math.min(2, remaining)
    remaining -= durationHours
    return [{ dayIndex, dayName: WEEK_DAYS[dayIndex], startHour: 8, durationHours, room, type: 'Teoría' as const }]
  })
}

export function DirectorPage({ activePage }: { activePage: DirectorNavPage }) {
  const { db, assignTeacher, createSection, updateSectionSchedule, reviewSyllabus, reviewActByDirector } = useAcademic()
  const [observeModal, setObserveModal] = useState<{ id: string; name: string } | null>(null)
  const [obsText, setObsText] = useState('')
  const [observeActModal, setObserveActModal] = useState<{ id: string; name: string } | null>(null)
  const [obsActText, setObsActText] = useState('')
  const [scheduleFormError, setScheduleFormError] = useState<string | null>(null)
  const [workloadError, setWorkloadError] = useState<string | null>(null)
  const [viewSyllabusId, setViewSyllabusId] = useState<string | null>(null)
  const [viewActId, setViewActId] = useState<string | null>(null)
  const [createSectionOpen, setCreateSectionOpen] = useState(false)
  const [scheduleEditId, setScheduleEditId] = useState<string | null>(null)
  const [newSubjectId, setNewSubjectId] = useState(db.subjects[0]?.id || '')
  const [newTeacherId, setNewTeacherId] = useState(db.teachers[0]?.id || '')
  const [newSection, setNewSection] = useState('A')
  const [newRoom, setNewRoom] = useState('Aula 101')
  const [newScheduleBlocks, setNewScheduleBlocks] = useState<ScheduleBlock[]>(() => makeDefaultSchedule(db.subjects[0]?.weeklyHours || 4, 'Aula 101'))
  const [newCapacity, setNewCapacity] = useState('35')

  const activeSections = db.sections.filter((s) => s.periodCode === db.activePeriodCode)
  const selectedSyllabus = db.syllabi.find((s) => s.id === viewSyllabusId)
  const selectedSyllabusSection = db.sections.find((s) => s.id === selectedSyllabus?.sectionId)
  const selectedSyllabusSubject = db.subjects.find((s) => s.id === selectedSyllabusSection?.subjectId)
  const selectedSyllabusTeacher = db.teachers.find((t) => t.id === selectedSyllabusSection?.teacherId)
  const selectedAct = db.acts.find((a) => a.id === viewActId)
  const selectedActSection = db.sections.find((s) => s.id === selectedAct?.sectionId)
  const selectedActSubject = db.subjects.find((s) => s.id === selectedActSection?.subjectId)
  const selectedActTeacher = db.teachers.find((t) => t.id === selectedActSection?.teacherId)
  const selectedActEvaluations = db.evaluations.filter((e) => e.sectionId === selectedActSection?.id)
  const selectedActGrades = selectedActSection ? db.gradeStates[selectedActSection.id] : undefined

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
          subtitle="Asigna docentes a secciones existentes o crea una sección para una nueva asignatura del catálogo. Se valida el límite máximo de horas semanales."
          action={
            <button type="button" onClick={() => setCreateSectionOpen(true)} className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2.5 text-xs font-bold inline-flex items-center gap-2">
              <Plus size={15} /> Crear sección y asignar
            </button>
          }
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

        <div className="institutional-card p-4 sm:p-5">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">Asignatura</th>
                  <th className="py-3 px-3">Sección</th>
                  <th className="py-3 px-3">Horas/sem</th>
                  <th className="py-3 px-3">Aula</th>
                  <th className="py-3 px-3">Horario asignado</th>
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
                      <td className="max-w-56 py-3 px-3 text-xs text-slate-600 whitespace-normal">{sec.scheduleText || sec.scheduleBlocks.map((block) => `${block.dayName} ${toTimeInput(block.startHour)}–${toTimeInput(block.startHour + block.durationHours)}`).join(' / ')}</td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-2">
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
                        <button type="button" onClick={() => { setScheduleEditId(sec.id); setNewRoom(sec.room); setNewScheduleBlocks(sec.scheduleBlocks.length ? sec.scheduleBlocks.map((block) => ({ ...block })) : makeDefaultSchedule(sub?.weeklyHours || 4, sec.room)) }} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-unaj-800 hover:bg-unaj-50 inline-flex items-center gap-1"><CalendarDays size={13}/> Horario</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {activeSections.map((sec) => {
              const sub = db.subjects.find((s) => s.id === sec.subjectId)
              return (
                <div key={sec.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">{sub?.name}</div>
                      <div className="text-xs text-slate-500">{sub?.code} · Sec. {sec.section} · {sec.room}</div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-unaj-50 px-2 py-0.5 text-xs font-bold text-unaj-800">
                      {sub?.weeklyHours} h/sem
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {sec.scheduleText || sec.scheduleBlocks.map((block) => `${block.dayName} ${toTimeInput(block.startHour)}–${toTimeInput(block.startHour + block.durationHours)}`).join(' / ')}
                  </div>
                  <div className="flex flex-col gap-2 pt-1">
                    <select
                      value={sec.teacherId}
                      aria-label={`Asignar docente móvil a ${sub?.name}`}
                      onChange={async (e) => {
                        setWorkloadError(null)
                        const res = await assignTeacher(sec.id, e.target.value)
                        if (!res.ok && res.error) setWorkloadError(res.error)
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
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
                    <button
                      type="button"
                      onClick={() => {
                        setScheduleEditId(sec.id)
                        setNewRoom(sec.room)
                        setNewScheduleBlocks(sec.scheduleBlocks.length ? sec.scheduleBlocks.map((block) => ({ ...block })) : makeDefaultSchedule(sub?.weeklyHours || 4, sec.room))
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-unaj-800 hover:bg-unaj-50 inline-flex items-center justify-center gap-1.5"
                    >
                      <CalendarDays size={14} /> Editar horario
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
        <Modal open={createSectionOpen} onClose={() => { setCreateSectionOpen(false); setScheduleFormError(null) }} title="Crear sección y asignar docente" wide>
          <form onSubmit={async (e) => {
            e.preventDefault()
            const scheduleErr = validateScheduleBlocks(newScheduleBlocks)
            if (scheduleErr) {
              setScheduleFormError(scheduleErr)
              return
            }
            setScheduleFormError(null)
            const formattedSchedule = newScheduleBlocks
              .map((block) => `${block.dayName} ${toTimeInput(block.startHour)}–${toTimeInput(block.startHour + block.durationHours)} · ${block.type}`)
              .join(' / ')
            const result = await createSection({
              periodCode: db.activePeriodCode,
              subjectId: newSubjectId,
              teacherId: newTeacherId,
              section: newSection,
              room: newRoom,
              scheduleText: formattedSchedule,
              scheduleBlocks: newScheduleBlocks.map((block) => ({ ...block, room: newRoom })),
              maxCapacity: Number(newCapacity),
            })
            if (result.ok) setCreateSectionOpen(false)
            else if (result.error) setWorkloadError(result.error)
          }} className="space-y-3">
            <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs text-sky-900">
              Las asignaturas nuevas creadas por Administración aparecen aquí desde el catálogo. Para asignarlas, primero se crea una sección del periodo activo.
            </div>
            <label className="block text-xs font-bold text-slate-700">Asignatura del catálogo
              <select required value={newSubjectId} onChange={(e) => { const subjectId = e.target.value; setNewSubjectId(subjectId); setNewScheduleBlocks(makeDefaultSchedule(db.subjects.find((subject) => subject.id === subjectId)?.weeklyHours || 4, newRoom)) }} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                {db.subjects.filter((s) => s.status === 'Activo').map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name} ({s.weeklyHours} h/sem)</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">Docente
              <select required value={newTeacherId} onChange={(e) => setNewTeacherId(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm">
                {db.teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName} · {calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)}/{t.maxWeeklyHours} h asignadas</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">Sección
                <input required value={newSection} onChange={(e) => setNewSection(e.target.value.toUpperCase())} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">Cupos
                <input required type="number" min={5} max={80} value={newCapacity} onChange={(e) => setNewCapacity(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">Aula
                <input required value={newRoom} onChange={(e) => { setNewRoom(e.target.value); setNewScheduleBlocks((blocks) => blocks.map((block) => ({ ...block, room: e.target.value }))) }} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><div className="text-xs font-bold text-slate-800">Horario semanal</div><p className="mt-0.5 text-[11px] text-slate-500">Elige día, hora de inicio y fin para cada bloque. Puedes añadir varias sesiones.</p></div>
                <button type="button" onClick={() => setNewScheduleBlocks((blocks) => [...blocks, { dayIndex: Math.min(blocks.length, 5), dayName: WEEK_DAYS[Math.min(blocks.length, 5)], startHour: 10, durationHours: 2, room: newRoom, type: 'Teoría' }])} className="rounded-lg border border-unaj-200 bg-white px-3 py-2 text-xs font-bold text-unaj-800 inline-flex items-center gap-1.5"><Plus size={14}/> Agregar bloque</button>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {WEEK_DAYS.map((day, dayIndex) => {
                  const dayBlocks = newScheduleBlocks.filter((block) => block.dayIndex === dayIndex)
                  return <div key={day} className={`min-h-16 rounded-lg border p-2 ${dayBlocks.length ? 'border-unaj-200 bg-white' : 'border-slate-200 bg-slate-100/70'}`}>
                    <div className="text-[10px] font-bold text-slate-600">{day.slice(0, 3)}</div>
                    {dayBlocks.length ? dayBlocks.map((block) => <div key={`${block.dayIndex}-${block.startHour}-${block.type}`} className="mt-1 rounded bg-unaj-50 px-1 py-1 text-[9px] font-semibold text-unaj-800">{toTimeInput(block.startHour)}–{toTimeInput(block.startHour + block.durationHours)}<span className="block truncate font-normal">{newRoom}</span></div>) : <div className="mt-1 text-[9px] text-slate-400">Libre</div>}
                  </div>
                })}
              </div>
              <div className="space-y-2">
                {newScheduleBlocks.map((block, index) => <div key={index} className="rounded-xl border border-slate-200 bg-white p-3">
                  <div className="mb-2 flex items-center justify-between"><span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Bloque {index + 1}</span>{newScheduleBlocks.length > 1 && <button type="button" aria-label={`Eliminar bloque ${index + 1}`} onClick={() => setNewScheduleBlocks((blocks) => blocks.filter((_, i) => i !== index))} className="text-xs font-semibold text-rose-600">Quitar</button>}</div>
                  <div className="mb-2 grid grid-cols-3 sm:grid-cols-6 gap-1">
                    {WEEK_DAYS.map((day, dayIndex) => <button key={day} type="button" onClick={() => setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, dayIndex, dayName: day } : item))} className={`rounded-md border px-1 py-1.5 text-[9px] font-semibold ${block.dayIndex === dayIndex ? 'border-unaj-700 bg-unaj-800 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{day}</button>)}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <label className="text-[10px] font-bold text-slate-600">Desde<input required type="time" min="07:00" max="21:30" value={toTimeInput(block.startHour)} onChange={(e) => { const startHour = fromTimeInput(e.target.value, block.startHour); setScheduleFormError(null); setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, startHour, durationHours: Math.max(0.5, item.durationHours), dayName: WEEK_DAYS[item.dayIndex] } : item)) }} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /></label>
                    <label className="text-[10px] font-bold text-slate-600">Hasta<input required type="time" min="07:30" max="22:00" value={toTimeInput(block.startHour + block.durationHours)} onChange={(e) => { const endHour = fromTimeInput(e.target.value, block.startHour + block.durationHours); setScheduleFormError(null); setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, durationHours: Number((endHour - item.startHour).toFixed(2)) } : item)) }} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /></label>
                    <label className="text-[10px] font-bold text-slate-600">Tipo de sesión<select value={block.type} onChange={(e) => setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, type: e.target.value as ScheduleBlock['type'] } : item))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"><option>Teoría</option><option>Práctica</option><option>Laboratorio</option></select></label>
                  </div>
                </div>)}
              </div>
              <div className={`text-xs font-semibold ${newScheduleBlocks.reduce((sum, block) => sum + block.durationHours, 0) < (db.subjects.find((subject) => subject.id === newSubjectId)?.weeklyHours || 0) ? 'text-amber-700' : 'text-emerald-700'}`}>
                Horas programadas: {Number(newScheduleBlocks.reduce((sum, block) => sum + Math.max(0, block.durationHours), 0).toFixed(2))} h · Requeridas: {db.subjects.find((subject) => subject.id === newSubjectId)?.weeklyHours || 0} h/semana
              </div>
              {scheduleFormError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{scheduleFormError}</div>}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setCreateSectionOpen(false); setScheduleFormError(null) }} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"><Plus size={14}/> Crear y asignar</button>
            </div>
          </form>
        </Modal>
        <Modal open={Boolean(scheduleEditId)} onClose={() => { setScheduleEditId(null); setScheduleFormError(null) }} title="Editar horario de sección" wide>
          <form onSubmit={async (e) => {
            e.preventDefault()
            if (!scheduleEditId) return
            const scheduleErr = validateScheduleBlocks(newScheduleBlocks)
            if (scheduleErr) {
              setScheduleFormError(scheduleErr)
              return
            }
            setScheduleFormError(null)
            const result = await updateSectionSchedule(scheduleEditId, newRoom, newScheduleBlocks.map((block) => ({ ...block, room: newRoom })))
            if (result.ok) setScheduleEditId(null)
            else if (result.error) setScheduleFormError(result.error)
          }} className="space-y-4">
            <label className="block text-xs font-bold text-slate-700">Aula de la sección<input required value={newRoom} onChange={(e) => { setNewRoom(e.target.value); setNewScheduleBlocks((blocks) => blocks.map((block) => ({ ...block, room: e.target.value }))) }} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" /></label>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">{WEEK_DAYS.map((day, dayIndex) => { const items = newScheduleBlocks.filter((block) => block.dayIndex === dayIndex); return <div key={day} className={`min-h-16 rounded-lg border p-2 ${items.length ? 'border-unaj-200 bg-white' : 'border-slate-200 bg-slate-50'}`}><b className="text-[10px] text-slate-600">{day}</b>{items.map((block, index) => <div key={`${block.dayIndex}-${block.startHour}-${index}`} className="mt-1 rounded bg-unaj-50 px-1 py-1 text-[9px] font-semibold text-unaj-800">{toTimeInput(block.startHour)}–{toTimeInput(block.startHour + block.durationHours)}<span className="block truncate font-normal">{newRoom}</span></div>)}</div>})}</div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-bold text-slate-700">Bloques de clase</span><button type="button" onClick={() => setNewScheduleBlocks((blocks) => [...blocks, { dayIndex: 1, dayName: 'Martes', startHour: 10, durationHours: 2, room: newRoom, type: 'Teoría' }])} className="rounded-lg border border-unaj-200 bg-white px-3 py-2 text-xs font-bold text-unaj-800 inline-flex items-center gap-1"><Plus size={14}/> Añadir bloque</button></div>
            {newScheduleBlocks.map((block, index) => <div key={index} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2"><div className="flex justify-between"><span className="text-[10px] font-bold uppercase text-slate-500">Bloque {index + 1}</span>{newScheduleBlocks.length > 1 && <button type="button" onClick={() => setNewScheduleBlocks((blocks) => blocks.filter((_, i) => i !== index))} className="text-[10px] font-semibold text-rose-600">Quitar</button>}</div><div className="grid grid-cols-3 sm:grid-cols-6 gap-1">{WEEK_DAYS.map((day, dayIndex) => <button type="button" key={day} onClick={() => setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, dayIndex, dayName: day } : item))} className={`rounded-md border px-1 py-1.5 text-[9px] font-semibold ${block.dayIndex === dayIndex ? 'border-unaj-700 bg-unaj-800 text-white' : 'border-slate-200 bg-white text-slate-600'}`}>{day}</button>)}</div><div className="grid grid-cols-1 sm:grid-cols-3 gap-2"><label className="text-[10px] font-bold text-slate-600">Desde<input required type="time" min="07:00" max="21:30" value={toTimeInput(block.startHour)} onChange={(e) => { const startHour = fromTimeInput(e.target.value, block.startHour); setScheduleFormError(null); setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, startHour, durationHours: Math.max(0.5, item.durationHours) } : item)) }} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /></label><label className="text-[10px] font-bold text-slate-600">Hasta<input required type="time" min="07:30" max="22:00" value={toTimeInput(block.startHour + block.durationHours)} onChange={(e) => { const endHour = fromTimeInput(e.target.value, block.startHour + block.durationHours); setScheduleFormError(null); setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, durationHours: Number((endHour - item.startHour).toFixed(2)) } : item)) }} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" /></label><label className="text-[10px] font-bold text-slate-600">Tipo<select value={block.type} onChange={(e) => setNewScheduleBlocks((blocks) => blocks.map((item, i) => i === index ? { ...item, type: e.target.value as ScheduleBlock['type'] } : item))} className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"><option>Teoría</option><option>Práctica</option><option>Laboratorio</option></select></label></div></div>)}
            {scheduleFormError && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{scheduleFormError}</div>}
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => { setScheduleEditId(null); setScheduleFormError(null) }} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button><button type="submit" className="rounded-xl bg-unaj-800 px-4 py-2 text-xs font-bold text-white inline-flex items-center gap-1.5"><Check size={14}/> Guardar horario</button></div>
          </form>
        </Modal>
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

        <div className="institutional-card p-4 sm:p-5">
          <div className="hidden md:block overflow-x-auto">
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
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button type="button" onClick={() => setViewSyllabusId(syl.id)} className="rounded-lg border border-unaj-200 bg-unaj-50 hover:bg-unaj-100 text-unaj-800 px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1">
                            <Eye size={13} /> Ver sílabo
                          </button>
                          {syl.status === 'Pendiente de revisión' ? <>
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
                          </> : <span className="px-2 text-[11px] text-slate-500">Sin dictamen pendiente</span>}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {db.syllabi.map((syl) => {
              const sec = db.sections.find((s) => s.id === syl.sectionId)
              const sub = db.subjects.find((s) => s.id === sec?.subjectId)
              const teacher = db.teachers.find((t) => t.id === sec?.teacherId)
              const pct = calculateSyllabusProgress(syl)
              return (
                <div key={syl.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">{sub?.name}</div>
                      <div className="text-xs text-slate-500">{sub?.code} · Sec. {sec?.section} · {teacher?.shortName}</div>
                    </div>
                    <StatusBadge status={syl.status} />
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">Completitud:</span>
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-unaj-700 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <strong className="text-unaj-900">{pct}%</strong>
                  </div>
                  <div className={`grid ${syl.status === 'Pendiente de revisión' ? 'grid-cols-3' : 'grid-cols-1'} gap-2 pt-1`}>
                    <button type="button" onClick={() => setViewSyllabusId(syl.id)} className="rounded-lg border border-unaj-200 bg-unaj-50 text-unaj-800 py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1">
                      <Eye size={13} /> Ver
                    </button>
                    {syl.status === 'Pendiente de revisión' && <>
                      <button type="button" onClick={() => reviewSyllabus(syl.id, 'Aprobado')} className="rounded-lg bg-emerald-600 text-white py-1.5 text-xs font-bold inline-flex items-center justify-center gap-1">
                        <Check size={13} /> Aprobar
                      </button>
                      <button type="button" onClick={() => setObserveModal({ id: syl.id, name: sub?.name || '' })} className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 py-1.5 text-xs font-bold">
                        Observar
                      </button>
                    </>}
                  </div>
                </div>
              )
            })}
          </div>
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
        <Modal open={Boolean(selectedSyllabus)} onClose={() => setViewSyllabusId(null)} title={`Sílabo · ${selectedSyllabusSubject?.name || ''}`} wide>
          {selectedSyllabus && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                {[
                  ['Docente', selectedSyllabusTeacher?.fullName || '—'],
                  ['Sección', selectedSyllabusSection?.section || '—'],
                  ['Periodo', selectedSyllabus.periodCode],
                  ['Estado', selectedSyllabus.status],
                ].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 border border-slate-200 p-3"><div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">{label}</div><div className="mt-1 text-xs font-semibold text-slate-800">{value}</div></div>)}
              </div>
              {selectedSyllabus.uploadedFileName && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900"><span><FileText size={15} className="inline mr-1.5"/><b>Adjunto:</b> {selectedSyllabus.uploadedFileName}</span>{selectedSyllabus.hasUploadedFile && <a href={`/api/syllabi/${encodeURIComponent(selectedSyllabus.id)}/download`} target="_blank" rel="noreferrer" className="rounded-lg border border-sky-300 bg-white px-3 py-1.5 font-bold text-sky-800 hover:bg-sky-100">Descargar adjunto</a>}</div>}
              <div className="space-y-3">
                {([
                  ['Datos generales', 'generalData'], ['Sumilla', 'summary'], ['Competencias', 'competencies'],
                  ['Resultados de aprendizaje', 'learningOutcomes'], ['Unidades didácticas', 'didacticUnits'],
                  ['Contenidos', 'contents'], ['Estrategias de enseñanza', 'teachingStrategies'],
                  ['Sistema de evaluación', 'evaluationSystem'], ['Bibliografía', 'bibliography'],
                ] as const).map(([label, key]) => (
                  <section key={key} className="rounded-xl border border-slate-200 overflow-hidden">
                    <h3 className="bg-slate-50 border-b border-slate-200 px-3 py-2 text-xs font-bold text-slate-800">{label}</h3>
                    <p className="whitespace-pre-wrap px-3 py-3 text-sm leading-relaxed text-slate-700">{selectedSyllabus.sections[key]?.trim() || <span className="italic text-slate-400">Sección sin completar.</span>}</p>
                  </section>
                ))}
              </div>
              {selectedSyllabus.observations && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"><b>Observaciones previas:</b><p className="mt-1 whitespace-pre-wrap">{selectedSyllabus.observations}</p></div>}
            </div>
          )}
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
      <div className="institutional-card p-4 sm:p-5">
        <div className="hidden md:block overflow-x-auto">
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
                    <td className="py-3 px-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button type="button" onClick={() => setViewActId(act.id)} className="rounded-lg border border-unaj-200 bg-unaj-50 hover:bg-unaj-100 text-unaj-800 px-2.5 py-1 text-xs font-bold inline-flex items-center gap-1">
                          <Eye size={13} /> Ver acta
                        </button>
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
                              onClick={() => {
                                setObsActText(act.observationNote || '')
                                setObserveActModal({ id: act.id, name: `${sub?.name || ''} · Sec. ${sec?.section || ''}` })
                              }}
                              className="rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-2.5 py-1 text-xs font-bold"
                            >
                              Observar
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="md:hidden space-y-3">
          {db.acts.map((act) => {
            const sec = db.sections.find((s) => s.id === act.sectionId)
            const sub = db.subjects.find((s) => s.id === sec?.subjectId)
            const teacher = db.teachers.find((t) => t.id === sec?.teacherId)
            return (
              <div key={act.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900">{sub?.name}</div>
                    <div className="text-xs text-slate-500">Sec. {sec?.section} · {act.periodCode} · {teacher?.shortName}</div>
                  </div>
                  <StatusBadge status={act.status} />
                </div>
                {act.verificationCode && (
                  <div className="unaj-seal rounded-lg px-2.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5">
                    <ShieldCheck size={13} /> {act.verificationCode}
                  </div>
                )}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => setViewActId(act.id)} className="flex-1 rounded-lg border border-unaj-200 bg-unaj-50 text-unaj-800 py-1.5 px-2 text-xs font-bold inline-flex items-center justify-center gap-1">
                    <Eye size={13} /> Ver acta
                  </button>
                  {act.status !== 'Cerrada' && (
                    <>
                      <button type="button" onClick={() => reviewActByDirector(act.id, 'Lista para cierre')} className="flex-1 rounded-lg bg-unaj-800 text-white py-1.5 px-2 text-xs font-bold">
                        Habilitar cierre
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setObsActText(act.observationNote || '')
                          setObserveActModal({ id: act.id, name: `${sub?.name || ''} · Sec. ${sec?.section || ''}` })
                        }}
                        className="flex-1 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 py-1.5 px-2 text-xs font-bold"
                      >
                        Observar
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <Modal open={Boolean(observeActModal)} onClose={() => setObserveActModal(null)} title={`Observar acta · ${observeActModal?.name || ''}`}>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!observeActModal) return
            const ok = await reviewActByDirector(observeActModal.id, 'Observada', obsActText.trim())
            if (ok) {
              setObserveActModal(null)
              setObsActText('')
            }
          }}
          className="space-y-3"
        >
          <label className="block text-xs font-bold text-slate-700">
            Motivo de observación del acta
            <textarea
              required
              rows={3}
              value={obsActText}
              onChange={(e) => setObsActText(e.target.value)}
              placeholder="Indica el motivo o ajuste requerido antes de habilitar el cierre..."
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setObserveActModal(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
            <button type="submit" className="rounded-xl bg-amber-600 text-white px-4 py-2 text-xs font-bold">Enviar observación</button>
          </div>
        </form>
      </Modal>
      <Modal open={Boolean(selectedAct)} onClose={() => setViewActId(null)} title={`Acta · ${selectedActSubject?.name || ''}`} wide>
        {selectedAct && selectedActSection && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {[
                ['Docente', selectedActTeacher?.fullName || '—'],
                ['Sección', selectedActSection.section],
                ['Periodo', selectedAct.periodCode],
                ['Estado', selectedAct.status],
              ].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 border border-slate-200 p-3"><div className="text-[10px] uppercase tracking-wide font-bold text-slate-500">{label}</div><div className="mt-1 text-xs font-semibold text-slate-800">{value}</div></div>)}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-unaj-100 bg-unaj-50 p-3 text-xs text-unaj-900">
              <span><b>Generación:</b> {selectedAct.generatedDate}</span>
              <span><b>Verificación:</b> {selectedAct.verificationCode || 'Pendiente de cierre'}</span>
              <span><b>Estudiantes:</b> {selectedActSection.enrolledStudentIds.length}</span>
            </div>
            {selectedAct.observationNote && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><b>Observación:</b> {selectedAct.observationNote}</div>}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse text-xs">
                <thead><tr className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><th className="px-3 py-2.5">Código</th><th className="px-3 py-2.5">Estudiante</th>{selectedActEvaluations.map((ev) => <th key={ev.id} className="px-3 py-2.5">{ev.name}<span className="block normal-case">{ev.weight}%</span></th>)}<th className="px-3 py-2.5">Promedio</th><th className="px-3 py-2.5">Estado</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedActSection.enrolledStudentIds.map((studentId) => {
                    const student = db.students.find((st) => st.id === studentId)
                    if (!student) return null
                    const scores = selectedActGrades?.scores[studentId] || {}
                    const calc = calculateStudentAverage(studentId, selectedActEvaluations, selectedActGrades)
                    const average = calc.average !== null ? calc.average.toFixed(1) : '—'
                    return <tr key={studentId}><td className="px-3 py-2 text-slate-500 font-mono">{student.code}</td><td className="px-3 py-2 font-semibold text-slate-800">{student.fullName}</td>{selectedActEvaluations.map((ev) => <td key={ev.id} className="px-3 py-2 text-slate-700">{typeof scores[ev.id] === 'number' ? scores[ev.id] : '—'}</td>)}<td className={`px-3 py-2 font-bold ${calc.average !== null && calc.average < 11 ? 'text-rose-600' : 'text-unaj-800'}`}>{average}</td><td className="px-3 py-2"><StatusBadge status={calc.status} /></td></tr>
                  })}
                  {selectedActSection.enrolledStudentIds.length === 0 && <tr><td colSpan={selectedActEvaluations.length + 4} className="px-3 py-8 text-center text-slate-500">Esta sección aún no tiene estudiantes matriculados.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 no-print">
              <button type="button" onClick={() => window.print()} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><Download size={14}/> Imprimir / guardar PDF</button>
              <button type="button" onClick={() => setViewActId(null)} className="rounded-xl bg-unaj-800 px-4 py-2 text-xs font-bold text-white">Cerrar vista</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
