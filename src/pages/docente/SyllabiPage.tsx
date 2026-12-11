import React, { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Check,
  CheckCheck,
  Clock3,
  Download,
  Eye,
  FileUp,
  Pencil,
  Plus,
  Send,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { SyllabusRecord, SyllabusSectionsData } from '../../types/academic'
import { calculateSyllabusProgress, SYLLABUS_SECTION_KEYS } from '../../utils/calculations'
import { downloadInstitutionalDocument } from '../../utils/exporters'

const EMPTY_SECTIONS: SyllabusSectionsData = {
  generalData: '',
  summary: '',
  competencies: '',
  learningOutcomes: '',
  didacticUnits: '',
  contents: '',
  teachingStrategies: '',
  evaluationSystem: '',
  bibliography: '',
}

export function SyllabiPage({ initialSectionId }: { initialSectionId?: string }) {
  const { db, currentTeacher, saveSyllabus, uploadSyllabusFile, backendConnected, notify } = useAcademic()
  const [statusTab, setStatusTab] = useState<string>('Todos')
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingSectionId, setEditingSectionId] = useState<string>(initialSectionId || '')
  const [stepIndex, setStepIndex] = useState(0)
  const [formSections, setFormSections] = useState<SyllabusSectionsData>(EMPTY_SECTIONS)
  const [uploadedFileName, setUploadedFileName] = useState<string>('')
  const [uploading, setUploading] = useState(false)
  const [obsModal, setObsModal] = useState<{ courseName: string; observations: string } | null>(null)

  const teacherSections = useMemo(
    () => db.sections.filter((s) => s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode),
    [db.sections, currentTeacher.id, db.activePeriodCode]
  )

  const rows = useMemo(() => {
    return teacherSections.flatMap((sec) => {
      const sub = db.subjects.find((item) => item.id === sec.subjectId)
      if (!sub) return []
      const syl = db.syllabi.find((item) => item.sectionId === sec.id)
      const progress = calculateSyllabusProgress(syl)
      return [{ sec, sub, syl, progress }]
    })
  }, [teacherSections, db.subjects, db.syllabi])

  const filtered = rows.filter((r) => statusTab === 'Todos' || (r.syl?.status || 'Borrador') === statusTab)

  const openEditorFor = (sectionId: string, syl?: SyllabusRecord) => {
    const targetSec = teacherSections.find((s) => s.id === sectionId) || teacherSections[0]
    if (!targetSec) return
    const targetSyl = syl || db.syllabi.find((item) => item.sectionId === targetSec.id)
    setEditingSectionId(targetSec.id)
    setFormSections({ ...EMPTY_SECTIONS, ...(targetSyl?.sections || {}) })
    setUploadedFileName(targetSyl?.uploadedFileName || '')
    setStepIndex(0)
    setEditorOpen(true)
  }

  const formProgress = useMemo(() => {
    const keys = Object.keys(EMPTY_SECTIONS) as (keyof SyllabusSectionsData)[]
    const filled = keys.filter((k) => (formSections[k] || '').trim().length >= 12).length
    return Math.round((filled / keys.length) * 100)
  }, [formSections])

  const handleSave = async (submitForReview: boolean) => {
    const ok = await saveSyllabus(editingSectionId, formSections, uploadedFileName || undefined, submitForReview)
    if (ok) setEditorOpen(false)
  }

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const allowed = /\.(pdf|doc|docx)$/i
    if (!allowed.test(file.name)) {
      notify('Formato no permitido. Solo se aceptan PDF, DOC o DOCX.', 'error')
      e.target.value = ''
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      notify('El archivo supera el tamaño máximo de 10 MB.', 'error')
      e.target.value = ''
      return
    }
    if (backendConnected && editingSectionId) {
      setUploading(true)
      const ok = await uploadSyllabusFile(editingSectionId, file)
      setUploading(false)
      if (ok) setUploadedFileName(file.name)
    } else {
      setUploadedFileName(file.name)
      notify(`Archivo "${file.name}" adjuntado al sílabo`, 'info')
    }
    e.target.value = ''
  }

  const handleDownloadSyllabus = (courseName: string, code: string, syl?: SyllabusRecord) => {
    if (backendConnected && syl?.hasUploadedFile) {
      window.open(`/api/syllabi/${encodeURIComponent(syl.id)}/download`, '_blank')
      notify(`Descargando archivo adjunto "${syl.uploadedFileName || courseName}"`)
      return
    }
    const data = syl?.sections || EMPTY_SECTIONS
    downloadInstitutionalDocument({
      filename: `Silabo_${code}_${db.activePeriodCode}.html`,
      title: `Sílabo de ${courseName}`,
      subtitle: 'Documento curricular estructurado según formato UNAJ.',
      period: db.activePeriodCode,
      author: currentTeacher.fullName,
      metadata: [
        ['Código', code],
        ['Asignatura', courseName],
        ['Estado', syl?.status || 'Borrador'],
        ['Completitud del sílabo', `${calculateSyllabusProgress(syl)}%`],
      ],
      headers: ['Sección del sílabo', 'Contenido registrado'],
      rows: SYLLABUS_SECTION_KEYS.map((item) => [item.title, data[item.key] || 'Pendiente de completar']),
    })
    notify(`Descarga del sílabo de ${courseName} iniciada`)
  }

  const tabs = ['Todos', 'Borrador', 'Pendiente de revisión', 'Observado', 'Aprobado']
  const approvedCount = rows.filter((r) => r.syl?.status === 'Aprobado').length
  const pendingCount = rows.filter((r) => r.syl?.status === 'Pendiente de revisión' || r.syl?.status === 'Observado').length
  const avgProgress = rows.length ? Math.round(rows.reduce((a, b) => a + b.progress, 0) / rows.length) : 0

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sílabos"
        subtitle="Elabora, adjunta archivos, revisa observaciones y envía a aprobación los sílabos de tus asignaturas."
        action={
          <button
            type="button"
            disabled={uploading}
            onClick={() => openEditorFor(initialSectionId || teacherSections[0]?.id || '')}
            className="rounded-xl bg-unaj-800 hover:bg-unaj-900 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <Plus size={16} /> Crear / editar sílabo
          </button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="institutional-card p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-unaj-100 text-unaj-700 flex items-center justify-center shrink-0">
            <BookMarked size={18} />
          </div>
          <div>
            <div className="text-xs text-slate-500">Sílabos {db.activePeriodCode}</div>
            <div className="text-xl font-extrabold text-slate-900">{rows.length}</div>
          </div>
        </div>
        <div className="institutional-card p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <CheckCheck size={18} />
          </div>
          <div>
            <div className="text-xs text-slate-500">Aprobados</div>
            <div className="text-xl font-extrabold text-slate-900">{approvedCount}</div>
          </div>
        </div>
        <div className="institutional-card p-4 flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Clock3 size={18} />
          </div>
          <div>
            <div className="text-xs text-slate-500">Por atender</div>
            <div className="text-xl font-extrabold text-slate-900">{pendingCount}</div>
          </div>
        </div>
        <div className="institutional-card p-4">
          <div className="flex justify-between text-xs text-slate-500 mb-1">
            <span>Avance promedio</span>
            <strong className="text-slate-900">{avgProgress}%</strong>
          </div>
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden mt-2">
            <div className="h-full bg-unaj-700 rounded-full" style={{ width: `${avgProgress}%` }} />
          </div>
        </div>
      </div>

      {/* Table + Tabs */}
      <div className="institutional-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
          {tabs.map((tab) => {
            const count =
              tab === 'Todos' ? rows.length : rows.filter((r) => (r.syl?.status || 'Borrador') === tab).length
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusTab(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  statusTab === tab
                    ? 'bg-unaj-800 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                <span>{tab}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    statusTab === tab ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-3">Curso</th>
                <th className="py-3 px-3">Periodo</th>
                <th className="py-3 px-3">Fecha actualización</th>
                <th className="py-3 px-3">Estado</th>
                <th className="py-3 px-3">Avance</th>
                <th className="py-3 px-3">Última modificación</th>
                <th className="py-3 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map(({ sec, sub, syl, progress }) => {
                const status = syl?.status || 'Borrador'
                return (
                  <tr key={sec.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900">{sub.name}</div>
                      <div className="text-xs text-slate-500">
                        {sub.code} · Sección {sec.section}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-semibold">{sec.periodCode}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{syl?.updatedAt || '—'}</td>
                    <td className="py-3 px-3">
                      <StatusBadge status={status} />
                    </td>
                    <td className="py-3 px-3 min-w-[130px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-unaj-700 rounded-full" style={{ width: `${progress}%` }} />
                        </div>
                        <span className="text-xs font-bold text-slate-800">{progress}%</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">{syl?.lastModifiedLabel || '—'}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          title="Editar sílabo"
                          onClick={() => openEditorFor(sec.id, syl)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-unaj-50 hover:text-unaj-800"
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          title="Ver observaciones"
                          onClick={() =>
                            setObsModal({
                              courseName: sub.name,
                              observations:
                                syl?.observations ||
                                'Este sílabo no presenta observaciones registradas por la Dirección de Escuela.',
                            })
                          }
                          className={`rounded-lg border p-1.5 ${
                            status === 'Observado'
                              ? 'border-rose-200 bg-rose-50 text-rose-700'
                              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          title="Descargar PDF / Documento"
                          onClick={() => handleDownloadSyllabus(sub.name, sub.code, syl)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                        >
                          <Download size={15} />
                        </button>
                        {(status === 'Borrador' || status === 'Observado') && (
                          <button
                            type="button"
                            title="Enviar a revisión"
                            onClick={() =>
                              saveSyllabus(sec.id, syl?.sections || EMPTY_SECTIONS, syl?.uploadedFileName, true)
                            }
                            className="rounded-lg bg-unaj-800 hover:bg-unaj-900 p-1.5 text-white"
                          >
                            <Send size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden space-y-3">
          {filtered.map(({ sec, sub, syl, progress }) => {
            const status = syl?.status || 'Borrador'
            return (
              <div key={sec.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 text-sm">{sub.name}</div>
                    <div className="text-xs text-slate-500">
                      {sub.code} · Sec. {sec.section} · {sec.periodCode}
                    </div>
                  </div>
                  <StatusBadge status={status} />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">Completitud</span>
                    <strong>{progress}%</strong>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-unaj-700" style={{ width: `${progress}%` }} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openEditorFor(sec.id, syl)}
                    className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-bold text-slate-700"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSyllabus(sub.name, sub.code, syl)}
                    className="flex-1 rounded-lg border border-slate-200 py-1.5 text-xs font-bold text-slate-700"
                  >
                    Descargar
                  </button>
                  {(status === 'Borrador' || status === 'Observado') && (
                    <button
                      type="button"
                      onClick={() =>
                        saveSyllabus(sec.id, syl?.sections || EMPTY_SECTIONS, syl?.uploadedFileName, true)
                      }
                      className="flex-1 rounded-lg bg-unaj-800 text-white py-1.5 text-xs font-bold"
                    >
                      Enviar
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* 9-Section Syllabus Form Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title="Editor estructurado de sílabo"
        kicker="GESTIÓN SILÁBICA UNAJ"
        wide
      >
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-unaj-50 border border-unaj-100 p-3.5">
            <label className="text-xs font-bold text-slate-700 flex-1">
              Curso asignado
              <select
                value={editingSectionId}
                onChange={(e) => {
                  const id = e.target.value
                  const syl = db.syllabi.find((s) => s.sectionId === id)
                  setEditingSectionId(id)
                  setFormSections({ ...EMPTY_SECTIONS, ...(syl?.sections || {}) })
                  setUploadedFileName(syl?.uploadedFileName || '')
                }}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
              >
                {teacherSections.map((sec) => {
                  const sub = db.subjects.find((s) => s.id === sec.subjectId)
                  return (
                    <option key={sec.id} value={sec.id}>
                      {sub?.name} ({sub?.code}) · Sección {sec.section}
                    </option>
                  )
                })}
              </select>
            </label>

            <div className="sm:w-52">
              <div className="flex justify-between text-xs font-bold text-unaj-900 mb-1">
                <span>Completitud del sílabo</span>
                <span>{formProgress}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-white border border-unaj-200 overflow-hidden">
                <div className="h-full bg-unaj-700 transition-all" style={{ width: `${formProgress}%` }} />
              </div>
            </div>
          </div>

          {/* Stepper of 9 sections */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {SYLLABUS_SECTION_KEYS.map((item, idx) => {
              const filled = (formSections[item.key] || '').trim().length >= 12
              const active = stepIndex === idx
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setStepIndex(idx)}
                  className={`rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold border transition flex items-center gap-1.5 ${
                    active
                      ? 'bg-unaj-800 text-white border-unaj-800'
                      : filled
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span className="font-bold">{filled ? <Check size={12} /> : `${idx + 1}.`}</span>
                  <span className="truncate">{item.title}</span>
                </button>
              )
            })}
          </div>

          {/* Active Section Field */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600 mb-1">
              Sección {stepIndex + 1} de 9
            </div>
            <label className="block text-sm font-bold text-slate-900 mb-2">
              {SYLLABUS_SECTION_KEYS[stepIndex].title}
            </label>
            <textarea
              rows={5}
              value={formSections[SYLLABUS_SECTION_KEYS[stepIndex].key] ?? ''}
              onChange={(e) =>
                setFormSections((prev) => ({
                  ...prev,
                  [SYLLABUS_SECTION_KEYS[stepIndex].key]: e.target.value,
                }))
              }
              placeholder={SYLLABUS_SECTION_KEYS[stepIndex].placeholder}
              className="w-full rounded-xl border border-slate-200 p-3.5 text-sm text-slate-900 focus:border-unaj-600 focus:outline-none focus:ring-2 focus:ring-unaj-100"
            />
          </div>

          {/* Upload File Attachment */}
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <FileUp size={18} className="text-unaj-700 shrink-0" />
              <div>
                <div className="font-bold text-slate-800">Archivo adjunto del sílabo (opcional)</div>
                <div className="text-slate-500">
                  {uploadedFileName ? `Adjunto: ${uploadedFileName}` : 'Formatos permitidos: PDF o DOCX'}
                </div>
              </div>
            </div>
            <label className="rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer text-center">
              Subir archivo
              <input type="file" accept=".pdf,.doc,.docx" onChange={handleUploadFile} className="sr-only" />
            </label>
          </div>

          {/* Modal Footer */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex gap-2">
              <button
                type="button"
                disabled={stepIndex === 0}
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <ArrowLeft size={14} /> Anterior
              </button>
              <button
                type="button"
                disabled={stepIndex === SYLLABUS_SECTION_KEYS.length - 1}
                onClick={() => setStepIndex((i) => Math.min(SYLLABUS_SECTION_KEYS.length - 1, i + 1))}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-40 inline-flex items-center gap-1"
              >
                Siguiente <ArrowRight size={14} />
              </button>
            </div>

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => handleSave(false)}
                className="rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700"
              >
                Guardar borrador
              </button>
              <button
                type="button"
                onClick={() => handleSave(true)}
                className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Send size={14} /> Enviar a revisión
              </button>
            </div>
          </div>
        </div>
      </Modal>

      {/* Observations Modal */}
      <Modal
        open={Boolean(obsModal)}
        onClose={() => setObsModal(null)}
        title={`Observaciones · ${obsModal?.courseName || ''}`}
        kicker="REVISIÓN DE DIRECCIÓN"
      >
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-sm text-amber-950">
          <AlertTriangle size={18} className="shrink-0 mt-0.5 text-amber-600" />
          <p>{obsModal?.observations}</p>
        </div>
      </Modal>
    </div>
  )
}
