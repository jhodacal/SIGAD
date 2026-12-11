import { useState } from 'react'
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  History,
  Layers,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { AdminNavPage, TeacherProfile } from '../../types/academic'
import { calculateTeacherWeeklyHours } from '../../utils/calculations'
import { ReportsPage } from '../docente/ReportsPage'

export function AdminPage({ activePage }: { activePage: AdminNavPage }) {
  const {
    db,
    createPeriod,
    createCareer,
    activatePeriod,
    deletePeriod,
    createSubject,
    updateSubject,
    deleteSubject,
    createTeacher,
    updateTeacher,
    deleteTeacher,
    createStudent,
    updateStudent,
    deleteStudent,
    deleteCareer,
    createSection,
    toggleEnrollment,
  } = useAcademic()

  const careerOptions = Array.from(new Set([
    ...(db.careers ?? []),
    ...db.subjects.map((item) => item.school),
    ...db.teachers.map((item) => item.school),
    ...db.students.map((item) => item.school),
  ].map((name) => name?.trim()).filter((name): name is string => Boolean(name))))
    .sort((a, b) => a.localeCompare(b, 'es'))

  // Period form
  const [periodModal, setPeriodModal] = useState(false)
  const [pCode, setPCode] = useState('')
  const [pName, setPName] = useState('')
  const [pStart, setPStart] = useState('2027-03-15')
  const [pEnd, setPEnd] = useState('2027-07-16')
  const [pStatus, setPStatus] = useState<'Planificado' | 'Activo' | 'Cerrado'>('Planificado')
  const [careerName, setCareerName] = useState('')
  const [careerFaculty, setCareerFaculty] = useState('Ingenierías')
  const [confirmState, setConfirmState] = useState<{
    title: string
    message: string
    onConfirm: () => Promise<unknown> | void
  } | null>(null)

  const confirmDialog = (
    <ConfirmDialog
      open={Boolean(confirmState)}
      title={confirmState?.title || 'Confirmar baja lógica'}
      message={confirmState?.message || ''}
      confirmLabel="Sí, dar de baja"
      danger
      onClose={() => setConfirmState(null)}
      onConfirm={async () => {
        if (!confirmState) return
        const fn = confirmState.onConfirm
        setConfirmState(null)
        await fn()
      }}
    />
  )

  // Subject form
  const [subModal, setSubModal] = useState(false)
  const [editingSubId, setEditingSubId] = useState<string | null>(null)
  const [sCode, setSCode] = useState('')
  const [sName, setSName] = useState('')
  const [sSchool, setSSchool] = useState('Ingeniería de Sistemas')
  const [sSem, setSSem] = useState('IV')
  const [sCredits, setSCredits] = useState('4')
  const [sHours, setSHours] = useState('4')

  // Teacher form
  const [tModal, setTModal] = useState(false)
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null)
  const [tCode, setTCode] = useState('')
  const [tName, setTName] = useState('')
  const [tEmail, setTEmail] = useState('')
  const [tSchool, setTSchool] = useState('Ingeniería de Sistemas')
  const [tCat, setTCat] = useState<TeacherProfile['category']>('Asociado')
  const [tCond, setTCond] = useState<TeacherProfile['laborCondition']>('Nombrado')
  const [tDeg, setTDeg] = useState('Magíster en Ingeniería')
  const [tSpec, setTSpec] = useState('Ingeniería de Software')
  const [tMaxH, setTMaxH] = useState('16')
  const [tPassword, setTPassword] = useState('')

  // Student form
  const [stModal, setStModal] = useState(false)
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null)
  const [stCode, setStCode] = useState('')
  const [stName, setStName] = useState('')
  const [stEmail, setStEmail] = useState('')
  const [stSchool, setStSchool] = useState('Ingeniería de Sistemas')
  const [stSem, setStSem] = useState('III')
  const [stPassword, setStPassword] = useState('')

  // Section + Enrollment
  const [secModal, setSecModal] = useState(false)
  const [secPeriod, setSecPeriod] = useState(db.activePeriodCode)
  const [secSubject, setSecSubject] = useState(db.subjects[0]?.id || '')
  const [secTeacher, setSecTeacher] = useState(db.teachers[1]?.id || db.teachers[0]?.id || '')
  const [secCode, setSecCode] = useState('B')
  const [secRoom, setSecRoom] = useState('Aula 205')
  const [secSched, setSecSched] = useState('Vie 08:00 – 12:00')
  const [secCap, setSecCap] = useState('35')
  const [selectedSectionId, setSelectedSectionId] = useState(db.sections[0]?.id || '')

  if (activePage === 'Reportes') {
    return <ReportsPage />
  }

  if (activePage === 'Carreras profesionales') {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="CATÁLOGO ACADÉMICO" title="Carreras profesionales" subtitle="Registra las escuelas profesionales que se usarán al crear asignaturas, docentes y estudiantes." />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <form onSubmit={async (e) => { e.preventDefault(); const ok = await createCareer({ name: careerName.trim(), faculty: careerFaculty.trim() }); if (ok) setCareerName('') }} className="institutional-card p-5 space-y-4">
            <div><div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">NUEVA CARRERA</div><h2 className="mt-1 text-base font-bold text-slate-900">Agregar al catálogo</h2></div>
            <label className="block text-xs font-bold text-slate-700">Nombre de la carrera<input required minLength={3} maxLength={140} value={careerName} onChange={(e) => setCareerName(e.target.value)} placeholder="Ej. Ingeniería Ambiental" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
            <label className="block text-xs font-bold text-slate-700">Facultad<input required value={careerFaculty} onChange={(e) => setCareerFaculty(e.target.value)} placeholder="Ej. Ingenierías" className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm" /></label>
            <button type="submit" className="rounded-xl bg-unaj-800 hover:bg-unaj-900 px-4 py-2.5 text-xs font-bold text-white inline-flex items-center gap-2"><Plus size={15}/> Registrar carrera</button>
          </form>
          <div className="institutional-card p-5 lg:col-span-2 space-y-3">
            <div className="flex items-center justify-between"><div><div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">ESCUELAS PROFESIONALES</div><h2 className="mt-1 text-base font-bold text-slate-900">Carreras registradas</h2></div><span className="rounded-full bg-unaj-50 px-2.5 py-1 text-xs font-bold text-unaj-800">{careerOptions.length}</span></div>
            {careerOptions.length ? <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{careerOptions.map((career) => <div key={career} className="rounded-xl border border-slate-200 bg-white p-4"><div className="flex items-start justify-between gap-2"><div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-unaj-50 text-unaj-700"><GraduationCap size={18}/></span><div><b className="text-sm text-slate-800">{career}</b><p className="mt-1 text-xs text-slate-500">{db.subjects.filter((s) => s.school === career).length} asignaturas · {db.teachers.filter((t) => t.school === career).length} docentes</p></div></div><button type="button" aria-label={`Dar de baja ${career}`} onClick={() => setConfirmState({ title: 'Dar de baja carrera', message: `¿Deseas dar de baja lógica a "${career}"?`, onConfirm: () => deleteCareer(career) })} className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button></div></div>)}</div> : <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center"><GraduationCap className="mx-auto text-slate-400" size={28}/><p className="mt-2 text-sm font-semibold text-slate-700">Aún no hay carreras registradas</p><p className="mt-1 text-xs text-slate-500">Agrega una carrera para usarla en asignaturas, docentes y estudiantes.</p></div>}
          </div>
        </div>
        {confirmDialog}
      </div>
    )
  }

  if (activePage === 'Resumen institucional') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="ADMINISTRACIÓN SIGAD UNAJ"
          title="Panel administrativo académico"
          subtitle="Gestión centralizada de periodos académicos, asignaturas, docentes, estudiantes, matrícula por sección y trazabilidad."
        />

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Periodos activos"
            value={db.periods.filter((p) => p.status === 'Activo').length}
            note={`Total: ${db.periods.length} · Actual: ${db.activePeriodCode}`}
            icon={CalendarDays}
            color="blue"
          />
          <StatCard label="Asignaturas" value={db.subjects.length} note="Catálogo curricular" icon={Layers} color="indigo" />
          <StatCard label="Docentes" value={db.teachers.length} note="Con control de horas" icon={GraduationCap} color="sky" />
          <StatCard label="Estudiantes" value={db.students.length} note="Padrón académico" icon={Users} color="emerald" />
        </div>

        {/* Bitácora de Auditoría / Trazabilidad */}
        <section className="institutional-card p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-unaj-100 text-unaj-800 flex items-center justify-center">
              <History size={18} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
                TRAZABILIDAD DEL SISTEMA
              </div>
              <h2 className="text-lg font-bold text-slate-900">Bitácora de operaciones</h2>
            </div>
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Fecha y hora</th>
                  <th className="py-2.5 px-3">Usuario</th>
                  <th className="py-2.5 px-3">Rol</th>
                  <th className="py-2.5 px-3">Acción</th>
                  <th className="py-2.5 px-3">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {(db.auditLogs || []).slice(0, 20).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-500 whitespace-nowrap">{log.createdAt}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{log.actorName}</td>
                    <td className="py-2.5 px-3 uppercase text-[11px] font-bold text-unaj-700">{log.actorRole}</td>
                    <td className="py-2.5 px-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-2.5">
            {(db.auditLogs || []).slice(0, 20).map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 truncate">{log.actorName}</span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 shrink-0">{log.action}</span>
                </div>
                <div className="text-slate-600 leading-snug">{log.detail}</div>
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span className="uppercase font-bold text-unaj-700">{log.actorRole}</span>
                  <span className="font-mono">{log.createdAt}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    )
  }

  if (activePage === 'Periodos académicos') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="ADMINISTRACIÓN SIGAD"
          title="Gestión de periodos académicos"
          subtitle="Registra periodos lectivos, activa el periodo vigente o realiza bajas lógicas."
          action={
            <button
              type="button"
              onClick={() => setPeriodModal(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={16} /> Nuevo periodo
            </button>
          }
        />

        <div className="institutional-card p-4 sm:p-5">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">Código</th>
                  <th className="py-3 px-3">Denominación</th>
                  <th className="py-3 px-3">Inicio</th>
                  <th className="py-3 px-3">Fin</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.periods.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-3 font-bold text-unaj-800">{p.code}</td>
                    <td className="py-3 px-3 font-semibold text-slate-900">{p.name}</td>
                    <td className="py-3 px-3 text-xs">{p.startDate}</td>
                    <td className="py-3 px-3 text-xs">{p.endDate}</td>
                    <td className="py-3 px-3"><StatusBadge status={p.status} /></td>
                    <td className="py-3 px-3 text-right space-x-2">
                      {p.status !== 'Activo' && (
                        <>
                          <button
                            type="button"
                            onClick={() => activatePeriod(p.id)}
                            className="rounded-lg bg-emerald-50 text-emerald-700 px-2.5 py-1 text-xs font-bold hover:bg-emerald-100"
                          >
                            Activar
                          </button>
                          <button
                            type="button"
                            onClick={() =>
  setConfirmState({
    title: `Dar de baja periodo ${p.code}`,
    message: `¿Deseas dar de baja lógica al periodo académico "${p.name}" (${p.code})?`,
    onConfirm: () => deletePeriod(p.id),
  })
}
                            title="Baja lógica"
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">
            {db.periods.map((p) => (
              <div key={p.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-unaj-800">{p.code}</div>
                    <div className="font-bold text-sm text-slate-900">{p.name}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5">
                  <div><span className="block text-[10px] font-bold uppercase text-slate-400">Inicio</span>{p.startDate}</div>
                  <div><span className="block text-[10px] font-bold uppercase text-slate-400">Fin</span>{p.endDate}</div>
                </div>
                {p.status !== 'Activo' && (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => activatePeriod(p.id)}
                      className="flex-1 rounded-lg bg-emerald-50 text-emerald-700 py-1.5 text-xs font-bold hover:bg-emerald-100"
                    >
                      Activar periodo
                    </button>
                    <button
                      type="button"
                      onClick={() =>
  setConfirmState({
    title: `Dar de baja periodo ${p.code}`,
    message: `¿Deseas dar de baja lógica al periodo académico "${p.name}" (${p.code})?`,
    onConfirm: () => deletePeriod(p.id),
  })
}
                      aria-label={`Dar de baja periodo ${p.code}`}
                      className="rounded-lg border border-rose-200 px-3 py-1.5 text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 text-xs font-bold"
                    >
                      <Trash2 size={13} /> Baja
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        <Modal open={periodModal} onClose={() => setPeriodModal(false)} title="Registrar periodo académico">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const ok = await createPeriod({ code: pCode, name: pName, startDate: pStart, endDate: pEnd, status: pStatus })
              if (ok) {
                setPeriodModal(false)
                setPCode('')
                setPName('')
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Código
                <input required value={pCode} onChange={(e) => setPCode(e.target.value)} placeholder="2027-I" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Estado inicial
                <select value={pStatus} onChange={(e) => setPStatus(e.target.value as typeof pStatus)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                  <option value="Planificado">Planificado</option>
                  <option value="Activo">Activo</option>
                  <option value="Cerrado">Cerrado</option>
                </select>
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Nombre del periodo
              <input required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Semestre Académico 2027-I" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Fecha inicio
                <input type="date" required value={pStart} onChange={(e) => setPStart(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Fecha fin
                <input type="date" required value={pEnd} onChange={(e) => setPEnd(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPeriodModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold">Guardar periodo</button>
            </div>
          </form>
        </Modal>
        {confirmDialog}
      </div>
    )
  }

  if (activePage === 'Asignaturas') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="CATÁLOGO CURRICULAR"
          title="Gestión de asignaturas"
          subtitle="Registra cursos, créditos, horas semanales y gestiona bajas lógicas del plan de estudios."
          action={
            <button
              type="button"
              onClick={() => setSubModal(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={16} /> Nueva asignatura
            </button>
          }
        />

        <div className="institutional-card p-5 overflow-x-auto">
          {db.subjects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
              <BookOpen className="mx-auto text-slate-400" size={30} />
              <p className="mt-3 text-sm font-semibold text-slate-700">Aún no hay asignaturas en el catálogo</p>
              <p className="mt-1 text-xs text-slate-500">Registra una asignatura para que aparezca en la lista y pueda asignarse a un docente.</p>
              <button type="button" onClick={() => setSubModal(true)} className="mt-4 rounded-xl bg-unaj-800 px-4 py-2 text-xs font-bold text-white hover:bg-unaj-900">Registrar asignatura</button>
            </div>
          ) : (
          <>
          <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="py-3 px-3">Código</th>
                <th className="py-3 px-3">Nombre</th>
                <th className="py-3 px-3">Escuela</th>
                <th className="py-3 px-3">Sem.</th>
                <th className="py-3 px-3">Créditos</th>
                <th className="py-3 px-3">Horas/sem</th>
                <th className="py-3 px-3 text-right">Baja</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {db.subjects.map((sub) => (
                <tr key={sub.id}>
                  <td className="py-3 px-3 font-bold text-unaj-800">{sub.code}</td>
                  <td className="py-3 px-3 font-semibold text-slate-900">{sub.name}</td>
                  <td className="py-3 px-3 text-xs text-slate-600">{sub.school}</td>
                  <td className="py-3 px-3 text-xs">{sub.semester}</td>
                  <td className="py-3 px-3 text-xs font-bold">{sub.credits}</td>
                  <td className="py-3 px-3 text-xs font-bold">{sub.weeklyHours} h</td>
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubId(sub.id)
                          setSCode(sub.code)
                          setSName(sub.name)
                          setSSchool(sub.school)
                          setSSem(sub.semester)
                          setSCredits(String(sub.credits))
                          setSHours(String(sub.weeklyHours))
                          setSubModal(true)
                        }}
                        title="Editar asignatura"
                        className="rounded-lg border border-slate-200 p-1.5 text-unaj-700 hover:bg-unaj-50"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
  setConfirmState({
    title: `Dar de baja asignatura ${sub.code}`,
    message: `¿Deseas dar de baja lógica a "${sub.name}" (${sub.code}) del catálogo curricular?`,
    onConfirm: () => deleteSubject(sub.id),
  })
}
                        title="Dar de baja lógica"
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="md:hidden space-y-3">
            {db.subjects.map((sub) => (
              <div key={sub.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-unaj-800">{sub.code} · Sem. {sub.semester}</div>
                    <div className="font-bold text-sm text-slate-900">{sub.name}</div>
                    <div className="text-xs text-slate-500">{sub.school}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
  setConfirmState({
    title: `Dar de baja asignatura ${sub.code}`,
    message: `¿Deseas dar de baja lógica a "${sub.name}" (${sub.code}) del catálogo curricular?`,
    onConfirm: () => deleteSubject(sub.id),
  })
}
                    aria-label={`Dar de baja ${sub.name}`}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 shrink-0"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="flex items-center gap-3 text-xs font-semibold text-slate-700">
                  <span>{sub.credits} créditos</span>
                  <span>·</span>
                  <span>{sub.weeklyHours} h/semana</span>
                </div>
              </div>
            ))}
          </div>
          </>
          )}
        </div>

        <Modal open={subModal} onClose={() => { setSubModal(false); setEditingSubId(null) }} title={editingSubId ? 'Editar asignatura' : 'Registrar asignatura'}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const ok = editingSubId
                ? await updateSubject(editingSubId, {
                    name: sName,
                    school: sSchool,
                    semester: sSem,
                    credits: Number(sCredits),
                    weeklyHours: Number(sHours),
                  })
                : await createSubject({
                    code: sCode,
                    name: sName,
                    school: sSchool,
                    semester: sSem,
                    credits: Number(sCredits),
                    weeklyHours: Number(sHours),
                  })
              if (ok) {
                setSubModal(false)
                setEditingSubId(null)
                setSCode('')
                setSName('')
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Código
                <input required value={sCode} onChange={(e) => setSCode(e.target.value)} placeholder="IS-410" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Semestre
                <input required value={sSem} onChange={(e) => setSSem(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Nombre de la asignatura
              <input required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Arquitectura de Software" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-1 text-xs font-bold text-slate-700">
                Créditos
                <input type="number" min={1} max={8} value={sCredits} onChange={(e) => setSCredits(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="col-span-1 text-xs font-bold text-slate-700">
                Horas/sem
                <input type="number" min={1} max={12} value={sHours} onChange={(e) => setSHours(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="col-span-1 text-xs font-bold text-slate-700">
                Escuela
                <select value={sSchool} onChange={(e) => setSSchool(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-2 py-2 text-xs bg-white">
                  {careerOptions.map((career) => <option key={career}>{career}</option>)}
                </select>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSubModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold">Registrar</button>
            </div>
          </form>
        </Modal>
        {confirmDialog}
      </div>
    )
  }

  if (activePage === 'Docentes') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="PLANA DOCENTE"
          title="Gestión de docentes"
          subtitle="Registra docentes y define su tope máximo de horas lectivas semanales."
          action={
            <button
              type="button"
              onClick={() => setTModal(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={16} /> Nuevo docente
            </button>
          }
        />

        <div className="institutional-card p-4 sm:p-5">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">Código</th>
                  <th className="py-3 px-3">Docente</th>
                  <th className="py-3 px-3">Escuela</th>
                  <th className="py-3 px-3">Categoría</th>
                  <th className="py-3 px-3">Carga / Tope máx.</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 text-right">Baja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.teachers.map((t) => {
                  const hrs = calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)
                  return (
                    <tr key={t.id}>
                      <td className="py-3 px-3 font-mono text-xs font-bold text-unaj-800">{t.code}</td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{t.fullName}</div>
                        <div className="text-xs text-slate-500">{t.email}</div>
                      </td>
                      <td className="py-3 px-3 text-xs">{t.school}</td>
                      <td className="py-3 px-3 text-xs">{t.category} · {t.laborCondition}</td>
                      <td className="py-3 px-3 text-xs font-bold">{hrs} / {t.maxWeeklyHours} h</td>
                      <td className="py-3 px-3"><StatusBadge status={t.accountStatus} /></td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTeacherId(t.id)
                              setTCode(t.code)
                              setTName(t.fullName)
                              setTEmail(t.email)
                              setTSchool(t.school)
                              setTCat(t.category)
                              setTCond(t.laborCondition)
                              setTDeg(t.academicDegree)
                              setTSpec(t.specialty)
                              setTMaxH(String(t.maxWeeklyHours))
                              setTPassword('')
                              setTModal(true)
                            }}
                            title="Editar docente"
                            className="rounded-lg border border-slate-200 p-1.5 text-unaj-700 hover:bg-unaj-50"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
  setConfirmState({
    title: 'Dar de baja docente',
    message: `¿Deseas dar de baja lógica a ${t.fullName} (${t.code})?`,
    onConfirm: () => deleteTeacher(t.id),
  })
}
                            title="Dar de baja lógica"
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">
            {db.teachers.map((t) => {
              const hrs = calculateTeacherWeeklyHours(t.id, db.activePeriodCode, db.sections, db.subjects)
              return (
                <div key={t.id} className="rounded-xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-unaj-800">{t.code}</div>
                      <div className="font-bold text-sm text-slate-900">{t.fullName}</div>
                      <div className="text-xs text-slate-500 break-all">{t.email}</div>
                    </div>
                    <StatusBadge status={t.accountStatus} />
                  </div>
                  <div className="text-xs text-slate-600">
                    {t.school} · {t.category} ({t.laborCondition})
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-bold text-unaj-900">Carga: {hrs} / {t.maxWeeklyHours} h</span>
                    <button
                      type="button"
                      onClick={() =>
  setConfirmState({
    title: 'Dar de baja docente',
    message: `¿Deseas dar de baja lógica a ${t.fullName} (${t.code})?`,
    onConfirm: () => deleteTeacher(t.id),
  })
}
                      aria-label={`Dar de baja a ${t.fullName}`}
                      className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                    >
                      <Trash2 size={13} /> Baja
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <Modal open={tModal} onClose={() => { setTModal(false); setEditingTeacherId(null) }} title={editingTeacherId ? 'Editar docente' : 'Registrar docente'}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const ok = editingTeacherId
                ? await updateTeacher(editingTeacherId, {
                    fullName: tName,
                    email: tEmail,
                    school: tSchool,
                    category: tCat,
                    laborCondition: tCond,
                    academicDegree: tDeg,
                    specialty: tSpec,
                    maxWeeklyHours: Number(tMaxH),
                  })
                : await createTeacher({
                    code: tCode,
                    fullName: tName,
                    email: tEmail,
                    school: tSchool,
                    category: tCat,
                    laborCondition: tCond,
                    academicDegree: tDeg,
                    specialty: tSpec,
                    maxWeeklyHours: Number(tMaxH),
                    password: tPassword.trim() || undefined,
                  })
              if (ok) {
                setTModal(false)
                setEditingTeacherId(null)
                setTCode('')
                setTName('')
                setTEmail('')
                setTPassword('')
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Código docente
                <input required value={tCode} onChange={(e) => setTCode(e.target.value)} placeholder="DOC-00280" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Tope horas/sem
                <input type="number" min={4} max={40} required value={tMaxH} onChange={(e) => setTMaxH(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Nombre completo
              <input required value={tName} onChange={(e) => setTName(e.target.value)} placeholder="Mg. Rosa Quispe Flores" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Correo institucional
              <input type="email" required value={tEmail} onChange={(e) => setTEmail(e.target.value)} placeholder="rosa.quispe@unaj.edu.pe" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <div className="grid grid-cols-3 gap-2">
              <label className="text-xs font-bold text-slate-700">
                Categoría
                <select value={tCat} onChange={(e) => setTCat(e.target.value as TeacherProfile['category'])} className="mt-1 w-full rounded-xl border border-slate-200 px-2 py-2 text-xs bg-white">
                  <option>Principal</option>
                  <option>Asociado</option>
                  <option>Auxiliar</option>
                  <option>Contratado</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Condición
                <select value={tCond} onChange={(e) => setTCond(e.target.value as TeacherProfile['laborCondition'])} className="mt-1 w-full rounded-xl border border-slate-200 px-2 py-2 text-xs bg-white">
                  <option>Nombrado</option>
                  <option>Contratado</option>
                </select>
              </label>
              <label className="text-xs font-bold text-slate-700">
                Escuela
                <select value={tSchool} onChange={(e) => setTSchool(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-2 py-2 text-xs bg-white">
                  {careerOptions.map((career) => <option key={career}>{career}</option>)}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Grado académico
                <input value={tDeg} onChange={(e) => setTDeg(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Especialidad
                <input value={tSpec} onChange={(e) => setTSpec(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Contraseña inicial (opcional)
              <input
                type="password"
                minLength={8}
                value={tPassword}
                onChange={(e) => setTPassword(e.target.value)}
                placeholder="Dejar vacío para contraseña temporal por defecto"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold">Guardar docente</button>
            </div>
          </form>
        </Modal>
        {confirmDialog}
      </div>
    )
  }

  if (activePage === 'Estudiantes') {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="PADRÓN ESTUDIANTIL"
          title="Gestión de estudiantes"
          subtitle="Registra y administra el padrón de estudiantes para habilitar su matrícula por sección."
          action={
            <button
              type="button"
              onClick={() => setStModal(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Plus size={16} /> Nuevo estudiante
            </button>
          }
        />

        <div className="institutional-card p-4 sm:p-5">
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-3">Código</th>
                  <th className="py-3 px-3">Apellidos y nombres</th>
                  <th className="py-3 px-3">Escuela</th>
                  <th className="py-3 px-3">Semestre</th>
                  <th className="py-3 px-3">Estado</th>
                  <th className="py-3 px-3 text-right">Baja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.students.map((st) => (
                  <tr key={st.id}>
                    <td className="py-3 px-3 font-mono text-xs font-bold text-unaj-800">{st.code}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{st.fullName}</div>
                      <div className="text-xs text-slate-500">{st.email}</div>
                    </td>
                    <td className="py-3 px-3 text-xs">{st.school}</td>
                    <td className="py-3 px-3 text-xs font-semibold">{st.semester}</td>
                    <td className="py-3 px-3"><StatusBadge status={st.status} /></td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingStudentId(st.id)
                            setStCode(st.code)
                            setStName(st.fullName)
                            setStEmail(st.email)
                            setStSchool(st.school)
                            setStSem(st.semester)
                            setStPassword('')
                            setStModal(true)
                          }}
                          title="Editar estudiante"
                          className="rounded-lg border border-slate-200 p-1.5 text-unaj-700 hover:bg-unaj-50"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
  setConfirmState({
    title: 'Dar de baja estudiante',
    message: `¿Deseas dar de baja lógica a ${st.fullName} (${st.code})?`,
    onConfirm: () => deleteStudent(st.id),
  })
}
                          title="Dar de baja lógica"
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="md:hidden space-y-3">
            {db.students.map((st) => (
              <div key={st.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-bold text-unaj-800">{st.code} · Sem. {st.semester}</div>
                    <div className="font-bold text-sm text-slate-900">{st.fullName}</div>
                    <div className="text-xs text-slate-500 break-all">{st.email}</div>
                  </div>
                  <StatusBadge status={st.status} />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
                  <span>{st.school}</span>
                  <button
                    type="button"
                    onClick={() =>
  setConfirmState({
    title: 'Dar de baja estudiante',
    message: `¿Deseas dar de baja lógica a ${st.fullName} (${st.code})?`,
    onConfirm: () => deleteStudent(st.id),
  })
}
                    aria-label={`Dar de baja a ${st.fullName}`}
                    className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1"
                  >
                    <Trash2 size={13} /> Baja
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <Modal open={stModal} onClose={() => { setStModal(false); setEditingStudentId(null) }} title={editingStudentId ? 'Editar estudiante' : 'Registrar estudiante'}>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const ok = editingStudentId
                ? await updateStudent(editingStudentId, {
                    fullName: stName,
                    email: stEmail,
                    school: stSchool,
                    semester: stSem,
                  })
                : await createStudent({
                    code: stCode,
                    fullName: stName,
                    email: stEmail,
                    school: stSchool,
                    semester: stSem,
                    password: stPassword.trim() || undefined,
                  })
              if (ok) {
                setStModal(false)
                setEditingStudentId(null)
                setStCode('')
                setStName('')
                setStEmail('')
                setStPassword('')
              }
            }}
            className="space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-bold text-slate-700">
                Código
                <input required value={stCode} onChange={(e) => setStCode(e.target.value)} placeholder="EST-23199" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Semestre
                <input required value={stSem} onChange={(e) => setStSem(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
              </label>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Apellidos y nombres
              <input required value={stName} onChange={(e) => setStName(e.target.value)} placeholder="Quispe Apaza, Mateo" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Correo institucional
              <input type="email" required value={stEmail} onChange={(e) => setStEmail(e.target.value)} placeholder="mateo.quispe@est.unaj.edu.pe" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Escuela profesional
              <select value={stSchool} onChange={(e) => setStSchool(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                {careerOptions.map((career) => <option key={career}>{career}</option>)}
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Contraseña inicial (opcional)
              <input
                type="password"
                minLength={8}
                value={stPassword}
                onChange={(e) => setStPassword(e.target.value)}
                placeholder="Dejar vacío para contraseña temporal por defecto"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setStModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
              <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold">Guardar</button>
            </div>
          </form>
        </Modal>
        {confirmDialog}
      </div>
    )
  }

  // Matrícula por sección
  const currentSec = db.sections.find((s) => s.id === selectedSectionId) || db.sections[0]
  const currentSub = db.subjects.find((s) => s.id === currentSec?.subjectId)

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SECCIONES Y MATRÍCULA"
        title="Matrícula por sección"
        subtitle="Crea secciones de asignaturas y gestiona la matrícula de estudiantes respetando los cupos máximos."
        action={
          <button
            type="button"
            onClick={() => setSecModal(true)}
            className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
          >
            <Plus size={16} /> Crear sección
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 institutional-card p-4 space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-2 pb-1">
            Secciones disponibles ({db.sections.length})
          </div>
          {db.sections.map((sec) => {
            const sub = db.subjects.find((s) => s.id === sec.subjectId)
            const teacher = db.teachers.find((t) => t.id === sec.teacherId)
            const active = sec.id === currentSec?.id
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setSelectedSectionId(sec.id)}
                className={`w-full text-left rounded-xl border p-3.5 transition ${
                  active ? 'border-unaj-600 bg-unaj-50/80' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-unaj-800">
                  <span>{sub?.code} · Sec. {sec.section} ({sec.periodCode})</span>
                  <span>{sec.enrolledStudentIds.length}/{sec.maxCapacity} cupos</span>
                </div>
                <div className="font-bold text-sm text-slate-900 mt-0.5">{sub?.name}</div>
                <div className="text-xs text-slate-500">{teacher?.shortName} · {sec.room}</div>
              </button>
            )
          })}
        </div>

        <div className="lg:col-span-7 institutional-card p-5 space-y-4">
          {currentSec && (
            <>
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <div className="text-xs font-bold text-unaj-700">MATRÍCULA EN SECCIÓN {currentSec.section}</div>
                  <h2 className="text-lg font-bold text-slate-900">{currentSub?.name}</h2>
                </div>
                <span className="rounded-xl bg-unaj-50 border border-unaj-200 px-3 py-1 text-xs font-bold text-unaj-900">
                  {currentSec.enrolledStudentIds.length} / {currentSec.maxCapacity} matriculados
                </span>
              </div>

              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {db.students.map((st) => {
                  const enrolled = currentSec.enrolledStudentIds.includes(st.id)
                  return (
                    <div key={st.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">{st.fullName}</div>
                        <div className="text-xs text-slate-500">{st.code} · {st.school}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleEnrollment(currentSec.id, st.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition ${
                          enrolled
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200'
                            : 'bg-unaj-800 text-white hover:bg-unaj-900'
                        }`}
                      >
                        {enrolled ? (
                          <>
                            <CheckCircle2 size={14} /> Matriculado (Retirar)
                          </>
                        ) : (
                          <>
                            <UserCheck size={14} /> Matricular
                          </>
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            </>
          )}
        </div>
      </div>

      <Modal open={secModal} onClose={() => setSecModal(false)} title="Crear nueva sección académica">
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            const subObj = db.subjects.find((s) => s.id === secSubject)
            const weeklyHours = Math.max(2, subObj?.weeklyHours || 4)
            const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
            const daySequence = [0, 2, 4, 1, 3, 5]
            let remaining = weeklyHours
            const generatedBlocks = daySequence.flatMap((dayIndex) => {
              if (remaining <= 0) return []
              const durationHours = Math.min(2, remaining)
              remaining -= durationHours
              return [{ dayIndex, dayName: dayNames[dayIndex], startHour: 8, durationHours, room: secRoom, type: 'Teoría' as const }]
            })
            const res = await createSection({
              periodCode: secPeriod,
              subjectId: secSubject,
              teacherId: secTeacher,
              section: secCode,
              room: secRoom,
              scheduleText: secSched,
              scheduleBlocks: generatedBlocks,
              maxCapacity: Number(secCap),
            })
            if (res.ok) setSecModal(false)
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700">
              Periodo
              <select value={secPeriod} onChange={(e) => setSecPeriod(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
                {db.periods.map((p) => (
                  <option key={p.id} value={p.code}>{p.code}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Sección
              <input required value={secCode} onChange={(e) => setSecCode(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>
          <label className="block text-xs font-bold text-slate-700">
            Asignatura
            <select value={secSubject} onChange={(e) => setSecSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
              {db.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.code} · {sub.name} ({sub.weeklyHours}h)</option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Docente asignado
            <select value={secTeacher} onChange={(e) => setSecTeacher(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white">
              {db.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} (Tope {t.maxWeeklyHours}h)
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs font-bold text-slate-700">
              Aula
              <input required value={secRoom} onChange={(e) => setSecRoom(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Cupos
              <input type="number" min={5} max={80} value={secCap} onChange={(e) => setSecCap(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Horario
              <input required value={secSched} onChange={(e) => setSecSched(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSecModal(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold">Cancelar</button>
            <button type="submit" className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1">
              <BookOpen size={14} /> Crear sección
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
