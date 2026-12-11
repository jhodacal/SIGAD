import React, { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Eye,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { EmptyState } from '../../components/EmptyState'
import { ConfirmDialog, Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { ClassSession } from '../../types/academic'
import { formatShortDate } from '../../utils/calculations'
import { getLimaIsoDate } from '../../utils/dateTime'

export function SessionsPage({ initialSectionId }: { initialSectionId?: string }) {
  const { db, currentTeacher, createSession, updateSession, deleteSession } = useAcademic()
  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode),
    [db.sections, currentTeacher.id, db.activePeriodCode]
  )

  const [filterSection, setFilterSection] = useState<string>(initialSectionId || 'ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ClassSession | null>(null)
  const [detailSession, setDetailSession] = useState<ClassSession | null>(null)

  const [sectionId, setSectionId] = useState(initialSectionId || teacherSections[0]?.id || '')
  const [date, setDate] = useState(() => getLimaIsoDate())

  useEffect(() => {
    if (initialSectionId) {
      setFilterSection(initialSectionId)
      setSectionId(initialSectionId)
    }
  }, [initialSectionId])
  const [unit, setUnit] = useState('Unidad III · Desarrollo temático')
  const [topic, setTopic] = useState('')
  const [activities, setActivities] = useState('')
  const [strategy, setStrategy] = useState('Aprendizaje basado en problemas')
  const [evidence, setEvidence] = useState('')
  const [progressPercent, setProgressPercent] = useState(72)
  const [observations, setObservations] = useState('')
  const [saving, setSaving] = useState(false)

  const teacherSessions = useMemo(() => {
    const allowedIds = new Set(teacherSections.map((s) => s.id))
    return db.sessions.filter(
      (ses) => allowedIds.has(ses.sectionId) && (filterSection === 'ALL' || ses.sectionId === filterSection)
    )
  }, [db.sessions, teacherSections, filterSection])

  const plannedTotal = useMemo(() => {
    const scope = filterSection === 'ALL' ? teacherSections : teacherSections.filter((s) => s.id === filterSection)
    return scope.reduce((sum, s) => sum + s.totalPlannedSessions, 0)
  }, [teacherSections, filterSection])

  const recordedCount = teacherSessions.filter((s) => s.status === 'Completada').length
  const pendingCount = Math.max(0, plannedTotal - recordedCount)
  const courseProgress = plannedTotal
    ? Math.min(100, Math.round((recordedCount / plannedTotal) * 100))
    : 0

  const selectedSecObj = teacherSections.find((s) => s.id === (sectionId || teacherSections[0]?.id))

  const openCreateModal = () => {
    setEditingSessionId(null)
    setSectionId(filterSection !== 'ALL' ? filterSection : teacherSections[0]?.id || '')
    setDate(getLimaIsoDate())
    setUnit('Unidad III · Desarrollo temático')
    setTopic('')
    setActivities('')
    setStrategy('Aprendizaje basado en problemas')
    setEvidence('')
    setProgressPercent(72)
    setObservations('')
    setModalOpen(true)
  }

  const openEditModal = (ses: ClassSession) => {
    setEditingSessionId(ses.id)
    setSectionId(ses.sectionId)
    setDate(ses.date)
    setUnit(ses.unit)
    setTopic(ses.topic)
    setActivities(ses.activities)
    setStrategy(ses.strategy)
    setEvidence(ses.evidence)
    setProgressPercent(ses.progressPercent)
    setObservations(ses.observations)
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const targetId = sectionId || teacherSections[0]?.id
    if (!targetId) return
    setSaving(true)
    const ok = editingSessionId
      ? await updateSession(editingSessionId, {
          date,
          unit,
          topic,
          activities,
          strategy,
          evidence,
          progressPercent,
          observations,
        })
      : await createSession({
          sectionId: targetId,
          date,
          unit,
          topic,
          activities,
          strategy,
          evidence,
          progressPercent,
          observations,
        })
    setSaving(false)
    if (ok) {
      setModalOpen(false)
      setEditingSessionId(null)
      setTopic('')
      setActivities('')
      setEvidence('')
      setObservations('')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sesiones de clase"
        subtitle="Registra el tema desarrollado, actividades y porcentaje de avance silábico de cada sesión lectiva."
        action={
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <Plus size={16} /> Registrar sesión
          </button>
        }
      />

      {/* 4 Indicators */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Sesiones programadas"
          value={plannedTotal}
          note="Según plan del periodo"
          icon={CalendarDays}
          color="blue"
        />
        <StatCard
          label="Sesiones registradas"
          value={recordedCount}
          note="Con tema y avance guardado"
          icon={CheckCircle2}
          color="emerald"
        />
        <StatCard
          label="Sesiones pendientes"
          value={pendingCount}
          note="Por dictar en el semestre"
          icon={Clock3}
          color="amber"
        />
        <StatCard
          label="Avance de sesiones dictadas"
          value={`${courseProgress}%`}
          note={`${recordedCount} de ${plannedTotal} sesiones ejecutadas`}
          icon={Activity}
          color="indigo"
          progress={courseProgress}
        />
      </div>

      {/* History Panel */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              HISTORIAL DE CLASES
            </div>
            <h2 className="text-lg font-bold text-slate-900">Sesiones registradas</h2>
          </div>

          <select
            aria-label="Filtrar sesiones por curso"
            value={filterSection}
            onChange={(e) => setFilterSection(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">Todos mis cursos</option>
            {teacherSections.map((sec) => {
              const sub = db.subjects.find((s) => s.id === sec.subjectId)
              return (
                <option key={sec.id} value={sec.id}>
                  {sub?.name} · Sec. {sec.section}
                </option>
              )
            })}
          </select>
        </div>

        {teacherSessions.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Aún no hay sesiones registradas"
            description="Registra tu primera sesión de clase para actualizar el avance silábico."
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-3">Sesión</th>
                    <th className="py-3 px-3">Curso / Sección</th>
                    <th className="py-3 px-3">Unidad</th>
                    <th className="py-3 px-3">Tema desarrollado</th>
                    <th className="py-3 px-3">Fecha</th>
                    <th className="py-3 px-3">Avance</th>
                    <th className="py-3 px-3">Estado</th>
                    <th className="py-3 px-3 text-right">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {teacherSessions.map((ses) => {
                    const sec = db.sections.find((s) => s.id === ses.sectionId)
                    const sub = db.subjects.find((s) => s.id === sec?.subjectId)
                    return (
                      <tr key={ses.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-unaj-50 font-bold text-xs text-unaj-800">
                            {String(ses.sessionNumber).padStart(2, '0')}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900">{sub?.name}</div>
                          <div className="text-xs text-slate-500">Sección {sec?.section}</div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 max-w-[180px] truncate">{ses.unit}</td>
                        <td className="py-3 px-3 text-xs font-medium text-slate-800 max-w-[240px]">
                          {ses.topic}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">{formatShortDate(ses.date)}</td>
                        <td className="py-3 px-3 text-xs font-bold text-unaj-800">{ses.progressPercent}%</td>
                        <td className="py-3 px-3">
                          <StatusBadge status={ses.status} />
                        </td>
                        <td className="py-3 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailSession(ses)}
                              aria-label={`Ver sesión ${ses.sessionNumber}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                            >
                              <Eye size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(ses)}
                              aria-label={`Editar sesión ${ses.sessionNumber}`}
                              className="rounded-lg border border-slate-200 p-1.5 text-unaj-700 hover:bg-unaj-50"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(ses)}
                              aria-label={`Eliminar sesión ${ses.sessionNumber}`}
                              className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                            >
                              <Trash2 size={15} />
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
              {teacherSessions.map((ses) => {
                const sec = db.sections.find((s) => s.id === ses.sectionId)
                const sub = db.subjects.find((s) => s.id === sec?.subjectId)
                return (
                  <div key={ses.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-unaj-800">
                        Sesión #{ses.sessionNumber} · {formatShortDate(ses.date)}
                      </span>
                      <StatusBadge status={ses.status} />
                    </div>
                    <div className="font-bold text-slate-900 text-sm">{ses.topic}</div>
                    <div className="text-xs text-slate-500">
                      {sub?.name} (Sec. {sec?.section}) · {ses.unit}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-bold text-unaj-700">Avance: {ses.progressPercent}%</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDetailSession(ses)}
                          className="text-xs font-bold text-unaj-800 underline"
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(ses)}
                          className="text-xs font-bold text-slate-700 underline"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ses)}
                          className="text-xs font-bold text-rose-600 underline"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      {/* Create / Edit Session Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false)
          setEditingSessionId(null)
        }}
        title={editingSessionId ? 'Editar sesión de clase' : 'Registrar sesión de clase'}
        kicker="AVANCE SILÁBICO"
        wide
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block text-xs font-bold text-slate-700">
              Curso y sección
              <select
                required
                value={sectionId}
                onChange={(e) => setSectionId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium bg-white"
              >
                {teacherSections.map((sec) => {
                  const sub = db.subjects.find((s) => s.id === sec.subjectId)
                  return (
                    <option key={sec.id} value={sec.id}>
                      {sub?.name} · Sección {sec.section}
                    </option>
                  )
                })}
              </select>
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Sección asignada / Aula
              <input
                readOnly
                value={selectedSecObj ? `Sección ${selectedSecObj.section} · ${selectedSecObj.room}` : ''}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Fecha de clase
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Unidad didáctica
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option>Unidad I · Fundamentos conceptuales</option>
                <option>Unidad II · Metodologías y análisis</option>
                <option>Unidad III · Desarrollo temático</option>
                <option>Unidad IV · Aplicación e integración</option>
              </select>
            </label>
          </div>

          <label className="block text-xs font-bold text-slate-700">
            Tema desarrollado
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ej. Estructuras repetitivas y arreglos bidimensionales"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <label className="block text-xs font-bold text-slate-700">
            Actividades realizadas
            <textarea
              rows={2}
              value={activities}
              onChange={(e) => setActivities(e.target.value)}
              placeholder="Describe ejercicios, prácticas de laboratorio o dinámicas desarrolladas..."
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block text-xs font-bold text-slate-700">
              Estrategia de enseñanza
              <select
                value={strategy}
                onChange={(e) => setStrategy(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option>Aprendizaje basado en problemas</option>
                <option>Clase demostrativa</option>
                <option>Laboratorio guiado</option>
                <option>Trabajo colaborativo</option>
                <option>Exposición dialogada</option>
              </select>
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Porcentaje de avance silábico ({progressPercent}%)
              <input
                type="range"
                min={0}
                max={100}
                value={progressPercent}
                onChange={(e) => setProgressPercent(Number(e.target.value))}
                className="mt-2.5 w-full accent-unaj-800"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="block text-xs font-bold text-slate-700">
              Evidencias o materiales
              <input
                type="text"
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="Ej. Diapositivas S12, Guía Lab.pdf"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              Observaciones
              <input
                type="text"
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Comentarios adicionales de la sesión..."
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Check size={15} /> {saving ? 'Guardando...' : 'Guardar sesión'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Session Detail Modal */}
      <Modal
        open={Boolean(detailSession)}
        onClose={() => setDetailSession(null)}
        title={`Sesión #${detailSession?.sessionNumber || ''} · ${detailSession?.topic || ''}`}
        kicker="DETALLE DE SESIÓN"
      >
        {detailSession && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
              <div>
                <span className="text-slate-400 block">Fecha</span>
                <strong className="text-slate-900">{formatShortDate(detailSession.date)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Avance acumulado</span>
                <strong className="text-unaj-800">{detailSession.progressPercent}%</strong>
              </div>
              <div className="col-span-2">
                <span className="text-slate-400 block">Unidad</span>
                <strong className="text-slate-900">{detailSession.unit}</strong>
              </div>
            </div>
            <div>
              <strong className="text-xs text-slate-500 uppercase">Actividades realizadas</strong>
              <p className="text-slate-800 mt-1">{detailSession.activities || 'Sin detalle adicional.'}</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <strong className="text-slate-500 uppercase block">Estrategia</strong>
                <span className="text-slate-800">{detailSession.strategy || '—'}</span>
              </div>
              <div>
                <strong className="text-slate-500 uppercase block">Evidencias</strong>
                <span className="text-slate-800">{detailSession.evidence || '—'}</span>
              </div>
            </div>
            {detailSession.observations && (
              <div className="rounded-xl bg-unaj-50 border border-unaj-100 p-3 text-xs text-unaj-900">
                <strong>Observaciones:</strong> {detailSession.observations}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Eliminar sesión #${deleteTarget?.sessionNumber ?? ''}`}
        message={`¿Deseas dar de baja lógica a la sesión "${deleteTarget?.topic || ''}"?`}
        confirmLabel="Sí, eliminar"
        danger
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return
          const id = deleteTarget.id
          setDeleteTarget(null)
          await deleteSession(id)
        }}
      />
    </div>
  )
}
