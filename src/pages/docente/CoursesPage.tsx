import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  ChartColumn,
  ClipboardCheck,
  Clock3,
  LayoutGrid,
  ListFilter,
  MapPin,
  Search,
  Table2,
  Users,
} from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { CourseSection, DocenteNavPage } from '../../types/academic'
import { calculateSectionSessionProgress, calculateTeacherWeeklyHours } from '../../utils/calculations'

export function CoursesPage({
  initialSectionId,
  onManageNavigate,
}: {
  initialSectionId?: string
  onManageNavigate: (sectionId: string, page: DocenteNavPage) => void
}) {
  const { db, currentTeacher } = useAcademic()
  const [search, setSearch] = useState('')
  const [periodFilter, setPeriodFilter] = useState(db.activePeriodCode)
  const [schoolFilter, setSchoolFilter] = useState('Todas las escuelas')
  const [statusFilter, setStatusFilter] = useState('Todos')
  const [view, setView] = useState<'cards' | 'table'>('cards')
  const [selectedSection, setSelectedSection] = useState<CourseSection | null>(() =>
    initialSectionId ? db.sections.find((s) => s.id === initialSectionId) || null : null
  )

  useEffect(() => {
    if (initialSectionId) {
      const target = db.sections.find((s) => s.id === initialSectionId)
      if (target) setSelectedSection(target)
    }
  }, [initialSectionId, db.sections])

  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id),
    [db.sections, currentTeacher.id]
  )

  const schools = useMemo(() => {
    const set = new Set<string>()
    teacherSections.forEach((sec) => {
      const sub = db.subjects.find((s) => s.id === sec.subjectId)
      if (sub) set.add(sub.school)
    })
    return ['Todas las escuelas', ...Array.from(set)]
  }, [teacherSections, db.subjects])

  const filtered = useMemo(() => {
    return teacherSections.filter((sec) => {
      const sub = db.subjects.find((s) => s.id === sec.subjectId)
      if (!sub) return false
      const matchesPeriod = periodFilter === 'Todos' || sec.periodCode === periodFilter
      const matchesSchool = schoolFilter === 'Todas las escuelas' || sub.school === schoolFilter
      const matchesStatus = statusFilter === 'Todos' || sec.status === statusFilter
      const matchesQuery = `${sub.name} ${sub.code} ${sub.school} ${sec.room}`
        .toLowerCase()
        .includes(search.toLowerCase())
      return matchesPeriod && matchesSchool && matchesStatus && matchesQuery
    })
  }, [teacherSections, db.subjects, periodFilter, schoolFilter, statusFilter, search])

  const weeklyHours = calculateTeacherWeeklyHours(
    currentTeacher.id,
    periodFilter === 'Todos' ? db.activePeriodCode : periodFilter,
    db.sections,
    db.subjects
  )
  const totalStudents = filtered.reduce((acc, s) => acc + s.enrolledStudentIds.length, 0)

  const selectedSubject = selectedSection
    ? db.subjects.find((s) => s.id === selectedSection.subjectId)
    : undefined

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mis cursos"
        subtitle="Consulta tu carga académica asignada, estudiantes matriculados y accede a la gestión de cada asignatura."
      />

      {/* Workload & Summary Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="institutional-card p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-unaj-100 text-unaj-700 flex items-center justify-center shrink-0">
            <BookOpen size={20} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500">Cursos filtrados</div>
            <div className="text-xl font-extrabold text-slate-900">
              {filtered.length === 1 ? '1 asignatura' : `${filtered.length} asignaturas`}
            </div>
          </div>
        </div>

        <div className="institutional-card p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <Clock3 size={20} />
          </div>
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Carga lectiva ({periodFilter === 'Todos' ? db.activePeriodCode : periodFilter})</span>
              <strong className="text-slate-900">
                {weeklyHours} / {currentTeacher.maxWeeklyHours} h
              </strong>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  weeklyHours > currentTeacher.maxWeeklyHours ? 'bg-rose-500' : 'bg-indigo-600'
                }`}
                style={{ width: `${Math.min(100, (weeklyHours / Math.max(1, currentTeacher.maxWeeklyHours)) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="institutional-card p-4 flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Users size={20} />
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-500">Estudiantes atendidos</div>
            <div className="text-xl font-extrabold text-slate-900">{totalStudents} matriculados</div>
          </div>
        </div>
      </div>

      {/* Filters & Content */}
      <div className="institutional-card p-4 sm:p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar curso"
              placeholder="Buscar por código, nombre del curso o aula..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 py-2.5 text-sm focus:bg-white focus:border-unaj-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
              <ListFilter size={14} className="text-slate-400" />
              <select
                aria-label="Filtrar por periodo"
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="bg-transparent focus:outline-none"
              >
                <option value="Todos">Todos los periodos</option>
                {db.periods.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.code}
                  </option>
                ))}
              </select>
            </label>

            <select
              aria-label="Filtrar por escuela"
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              {schools.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value="Todos">Todos los estados</option>
              <option value="En curso">En curso</option>
              <option value="Finalizado">Finalizado</option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setView('cards')}
                aria-label="Vista de tarjetas"
                className={`rounded-lg p-1.5 transition ${
                  view === 'cards' ? 'bg-white text-unaj-800 shadow-xs' : 'text-slate-500'
                }`}
              >
                <LayoutGrid size={16} />
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                aria-label="Vista de tabla"
                className={`rounded-lg p-1.5 transition ${
                  view === 'table' ? 'bg-white text-unaj-800 shadow-xs' : 'text-slate-500'
                }`}
              >
                <Table2 size={16} />
              </button>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title="No se encontraron cursos"
            description="Ajusta el buscador o los filtros de periodo, escuela y estado."
          />
        ) : view === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map((sec) => {
              const sub = db.subjects.find((s) => s.id === sec.subjectId)
              if (!sub) return null
              const sesProg = calculateSectionSessionProgress(sec, db.sessions)
              return (
                <article
                  key={sec.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between hover:border-unaj-300 shadow-2xs transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="rounded-lg bg-unaj-50 border border-unaj-100 px-2.5 py-1 text-xs font-bold text-unaj-800">
                        {sub.code} · {sec.periodCode}
                      </span>
                      <StatusBadge status={sec.status} />
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{sub.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{sub.school}</p>

                    <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3">
                      <div>
                        <span className="text-slate-400 block text-[11px]">Semestre / Sec.</span>
                        <strong className="text-slate-900">
                          {sub.semester} · Sec. {sec.section}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Créditos / Horas</span>
                        <strong className="text-slate-900">
                          {sub.credits} cr · {sub.weeklyHours}h/sem
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Estudiantes</span>
                        <strong className="text-slate-900">{sec.enrolledStudentIds.length} alumnos</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[11px]">Aula</span>
                        <strong className="text-slate-900">{sec.room}</strong>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-500">Avance de sesiones</span>
                        <strong className="text-slate-900">{sesProg.percent}%</strong>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-unaj-700 rounded-full" style={{ width: `${sesProg.percent}%` }} />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedSection(sec)}
                    className="mt-4 w-full rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    Gestionar curso <ArrowRight size={14} />
                  </button>
                </article>
              )
            })}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50">
                    <th className="py-3 px-3">Código</th>
                    <th className="py-3 px-3">Asignatura</th>
                    <th className="py-3 px-3">Escuela profesional</th>
                    <th className="py-3 px-3">Sem. / Sec.</th>
                    <th className="py-3 px-3">Créd. / Horas</th>
                    <th className="py-3 px-3">Estudiantes</th>
                    <th className="py-3 px-3">Aula</th>
                    <th className="py-3 px-3">Estado</th>
                    <th className="py-3 px-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.map((sec) => {
                    const sub = db.subjects.find((s) => s.id === sec.subjectId)
                    if (!sub) return null
                    return (
                      <tr key={sec.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 font-bold text-unaj-800">{sub.code}</td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{sub.name}</div>
                          <div className="text-xs text-slate-500">Periodo {sec.periodCode}</div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">{sub.school}</td>
                        <td className="py-3 px-3 text-xs font-medium">
                          {sub.semester} · Sec. {sec.section}
                        </td>
                        <td className="py-3 px-3 text-xs">
                          {sub.credits} cr · {sub.weeklyHours}h
                        </td>
                        <td className="py-3 px-3 font-semibold">{sec.enrolledStudentIds.length}</td>
                        <td className="py-3 px-3 text-xs text-slate-600">{sec.room}</td>
                        <td className="py-3 px-3">
                          <StatusBadge status={sec.status} />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSection(sec)}
                            className="rounded-lg bg-unaj-50 hover:bg-unaj-800 text-unaj-800 hover:text-white px-3 py-1.5 text-xs font-bold transition"
                          >
                            Gestionar curso
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Responsive Fallback Cards */}
            <div className="md:hidden space-y-3">
              {filtered.map((sec) => {
                const sub = db.subjects.find((s) => s.id === sec.subjectId)
                if (!sub) return null
                return (
                  <div key={sec.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-unaj-700">
                        {sub.code} · {sec.periodCode}
                      </span>
                      <StatusBadge status={sec.status} />
                    </div>
                    <div className="font-bold text-slate-900">{sub.name}</div>
                    <div className="text-xs text-slate-500">
                      {sub.school} · Sem. {sub.semester} · Sec. {sec.section}
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                      <span>
                        <MapPin size={12} className="inline mr-1" />
                        {sec.room}
                      </span>
                      <span>
                        {sub.credits} cr · {sub.weeklyHours}h · {sec.enrolledStudentIds.length} est.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedSection(sec)}
                      className="w-full mt-2 rounded-xl bg-unaj-800 text-white py-2 text-xs font-bold"
                    >
                      Gestionar curso
                    </button>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {/* Course Management Modal */}
      <Modal
        open={Boolean(selectedSection)}
        onClose={() => setSelectedSection(null)}
        title={selectedSubject ? `${selectedSubject.name} · Sección ${selectedSection?.section}` : 'Gestionar curso'}
        kicker={`GESTIÓN DE ASIGNATURA · ${selectedSubject?.code || ''}`}
      >
        {selectedSection && selectedSubject && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-xl bg-unaj-50 border border-unaj-100 p-3 text-xs">
              <div>
                <span className="text-slate-500 block">Periodo</span>
                <strong className="text-slate-900">{selectedSection.periodCode}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Ambiente</span>
                <strong className="text-slate-900">{selectedSection.room}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Horas / Créd.</span>
                <strong className="text-slate-900">
                  {selectedSubject.weeklyHours}h · {selectedSubject.credits} cr
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Matriculados</span>
                <strong className="text-slate-900">{selectedSection.enrolledStudentIds.length}</strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  ['Sílabos', 'Editar sílabo y enviar a revisión', BookMarked],
                  ['Sesiones de clase', 'Registrar tema y avance silábico', ClipboardCheck],
                  ['Asistencia', 'Pasar lista de estudiantes', Users],
                  ['Evaluaciones y notas', 'Programar prácticas y registrar notas', ChartColumn],
                ] as const
              ).map(([target, desc, Icon]) => (
                <button
                  key={target}
                  type="button"
                  onClick={() => {
                    const secId = selectedSection.id
                    setSelectedSection(null)
                    onManageNavigate(secId, target)
                  }}
                  className="rounded-xl border border-slate-200 hover:border-unaj-400 hover:bg-unaj-50/60 p-3.5 text-left transition flex items-start gap-3"
                >
                  <div className="h-9 w-9 rounded-lg bg-unaj-100 text-unaj-700 flex items-center justify-center shrink-0">
                    <Icon size={17} />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-bold text-slate-900">{target}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{desc}</div>
                  </div>
                </button>
              ))}
            </div>

            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Nómina de estudiantes matriculados ({selectedSection.enrolledStudentIds.length})
              </div>
              <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
                {selectedSection.enrolledStudentIds.map((stId) => {
                  const st = db.students.find((x) => x.id === stId)
                  if (!st) return null
                  return (
                    <div key={st.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">{st.fullName}</span>
                      <span className="text-slate-500 font-mono">{st.code}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
