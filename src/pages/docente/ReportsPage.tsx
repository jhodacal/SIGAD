import { useCallback, useEffect, useState } from 'react'
import {
  ArrowDownToLine,
  BarChart3,
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Users,
  X,
} from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { useAcademic } from '../../context/AcademicContext'
import { apiClient } from '../../services/apiClient'
import { downloadCsvReport, downloadInstitutionalDocument } from '../../utils/exporters'

const REPORT_CATALOG = [
  {
    id: 'avance_silabico',
    title: 'Reporte de avance del sílabo',
    subtitle: 'Avance silábico por asignatura, sesiones dictadas y porcentaje ejecutado.',
    icon: BookMarked,
    requiredBadge: 'Norma SIGAD',
  },
  {
    id: 'asistencia',
    title: 'Reporte de asistencia',
    subtitle: 'Asistencia detallada por estudiante y sección, tardanzas, faltas y riesgo.',
    icon: Users,
    requiredBadge: 'Norma SIGAD',
  },
  {
    id: 'actas_notas',
    title: 'Reporte de actas y notas',
    subtitle: 'Actas de notas, aprobados, desaprobados y códigos de verificación.',
    icon: FileCheck2,
    requiredBadge: 'Norma SIGAD',
  },
  {
    id: 'rendimiento',
    title: 'Rendimiento por asignatura',
    subtitle: 'Promedio general, nota mínima, nota máxima y tasa de aprobación por curso.',
    icon: BarChart3,
    requiredBadge: 'Norma SIGAD',
  },
  {
    id: 'carga_docente',
    title: 'Reporte de carga académica',
    subtitle: 'Carga lectiva por docente con control de horas máximas semanales.',
    icon: Clock3,
    requiredBadge: 'Norma SIGAD',
  },
  {
    id: 'horario',
    title: 'Reporte de horario',
    subtitle: 'Distribución semanal de clases, secciones y ambientes asignados.',
    icon: CalendarDays,
  },
  {
    id: 'cursos_dictados',
    title: 'Reporte de cursos dictados',
    subtitle: 'Relación histórica de asignaturas dictadas por periodo y escuela.',
    icon: GraduationCap,
  },
]

export function ReportsPage() {
  const { db, currentTeacher, backendConnected, notify } = useAcademic()
  const [period, setPeriod] = useState(db.activePeriodCode)
  const [sectionId, setSectionId] = useState('')
  const [school, setSchool] = useState('Todas las escuelas')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [selectedReport, setSelectedReport] = useState(REPORT_CATALOG[0].id)
  const [preview, setPreview] = useState<{ title: string; headers: string[]; rows: (string | number)[][] } | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  const loadPreview = useCallback(
    async (reportType: string) => {
      setSelectedReport(reportType)
      if (!backendConnected) {
        setPreview({
          title: REPORT_CATALOG.find((r) => r.id === reportType)?.title || 'Reporte',
          headers: ['Curso', 'Periodo', 'Estado'],
          rows: db.sections
            .filter((s) => period === 'Todos' || s.periodCode === period)
            .map((s) => {
              const sub = db.subjects.find((item) => item.id === s.subjectId)
              return [sub?.name || s.subjectId, s.periodCode, s.status]
            }),
        })
        return
      }
      setLoadingPreview(true)
      try {
        const res = await apiClient.getReportPreview({
          type: reportType,
          period,
          sectionId,
          school,
          dateFrom,
          dateTo,
        })
        setPreview(res)
      } catch {
        notify('No se pudo cargar la vista previa del reporte.', 'error')
      } finally {
        setLoadingPreview(false)
      }
    },
    [backendConnected, db.sections, db.subjects, period, sectionId, school, dateFrom, dateTo, notify]
  )

  useEffect(() => {
    loadPreview(selectedReport)
  }, [loadPreview, selectedReport])

  const handleExport = (reportType: string, format: 'pdf' | 'xlsx') => {
    if (backendConnected) {
      const qs = new URLSearchParams({
        type: reportType,
        format,
        period,
        sectionId,
        school,
        dateFrom,
        dateTo,
      })
      window.open(`/api/reports/export?${qs.toString()}`, '_blank')
      notify(`Descarga iniciada en formato ${format.toUpperCase()}`)
      return
    }
    if (preview) {
      if (format === 'xlsx') {
        downloadCsvReport(`SIGAD_${reportType}_${period}.csv`, preview.headers, preview.rows)
      } else {
        downloadInstitutionalDocument({
          filename: `SIGAD_${reportType}_${period}.html`,
          title: preview.title,
          subtitle: 'Reporte académico SIGAD UNAJ',
          period,
          author: currentTeacher.fullName,
          metadata: [
            ['Periodo', period],
            ['Escuela', school],
            ['Registros', String(preview.rows.length)],
            ['Generado por', currentTeacher.shortName],
          ],
          headers: preview.headers,
          rows: preview.rows,
        })
      }
      notify(`Reporte "${preview.title}" descargado`)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reportes académicos"
        subtitle="Filtra, previsualiza y exporta en PDF o Excel (.xlsx) los reportes oficiales del periodo."
      />

      {/* Filters */}
      <div className="institutional-card p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-unaj-700">
            Filtros de consulta
          </span>
          <button
            type="button"
            onClick={() => {
              setPeriod(db.activePeriodCode)
              setSectionId('')
              setSchool('Todas las escuelas')
              setDateFrom('')
              setDateTo('')
            }}
            className="text-xs font-semibold text-slate-500 hover:text-unaj-800 inline-flex items-center gap-1"
          >
            <X size={13} /> Limpiar filtros
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="text-xs font-bold text-slate-700">
            Periodo académico
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium"
            >
              <option value="Todos">Todos los periodos</option>
              {db.periods.map((p) => (
                <option key={p.id} value={p.code}>
                  {p.code}
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-bold text-slate-700">
            Curso / Sección
            <select
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium"
            >
              <option value="">Todos los cursos</option>
              {db.sections.map((sec) => {
                const sub = db.subjects.find((s) => s.id === sec.subjectId)
                return (
                  <option key={sec.id} value={sec.id}>
                    {sub?.name} (Sec. {sec.section})
                  </option>
                )
              })}
            </select>
          </label>

          <label className="text-xs font-bold text-slate-700">
            Escuela profesional
            <select
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium"
            >
              <option value="Todas las escuelas">Todas las escuelas</option>
              {Array.from(
                new Set(
                  [
                    ...(db.careers ?? []),
                    ...db.subjects.map((s) => s.school),
                    ...db.teachers.map((t) => t.school),
                  ]
                    .map((s) => s?.trim())
                    .filter((s): s is string => Boolean(s))
                )
              )
                .sort((a, b) => a.localeCompare(b, 'es'))
                .map((career) => (
                  <option key={career} value={career}>
                    {career}
                  </option>
                ))}
            </select>
          </label>

          <label className="text-xs font-bold text-slate-700">
            Fecha desde
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
          </label>

          <label className="text-xs font-bold text-slate-700">
            Fecha hasta
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
            />
          </label>
        </div>
        <p className="text-[11px] text-slate-500">
          El rango de fechas filtra los registros en <strong>Avance del sílabo</strong> (sesiones dictadas),{' '}
          <strong>Asistencia</strong> (fechas tomadas) y <strong>Rendimiento por asignatura</strong> (evaluaciones programadas).
        </p>
      </div>

      {/* Report Cards Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {REPORT_CATALOG.map((rep) => {
          const Icon = rep.icon || BookOpen
          const isSelected = selectedReport === rep.id
          return (
            <article
              key={rep.id}
              className={`institutional-card p-5 flex flex-col justify-between transition ${
                isSelected ? 'ring-2 ring-unaj-600 border-unaj-400' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="h-10 w-10 rounded-xl bg-unaj-100 text-unaj-800 flex items-center justify-center">
                    <Icon size={19} />
                  </div>
                  {rep.requiredBadge && (
                    <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-bold text-sky-800">
                      {rep.requiredBadge}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900">{rep.title}</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{rep.subtitle}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadPreview(rep.id)}
                  className="rounded-xl border border-slate-200 hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                >
                  <Eye size={13} /> Vista previa
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(rep.id, 'pdf')}
                  className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1"
                >
                  <FileText size={13} /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => handleExport(rep.id, 'xlsx')}
                  className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1"
                >
                  <FileSpreadsheet size={13} /> Excel
                </button>
              </div>
            </article>
          )
        })}
      </div>

      {/* Live Report Preview Table */}
      <div className="institutional-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              VISTA PREVIA EN VIVO
            </div>
            <h2 className="text-lg font-bold text-slate-900">
              {preview?.title || 'Selecciona un reporte'}
            </h2>
          </div>
          {preview && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleExport(selectedReport, 'pdf')}
                className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ArrowDownToLine size={14} /> Descargar PDF
              </button>
              <button
                type="button"
                onClick={() => handleExport(selectedReport, 'xlsx')}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FileSpreadsheet size={14} /> Descargar Excel
              </button>
            </div>
          )}
        </div>

        {loadingPreview ? (
          <div className="py-10 text-center text-sm text-slate-500">Generando vista previa...</div>
        ) : preview && preview.rows.length > 0 ? (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {preview.headers.map((h) => (
                      <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                  {preview.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2.5 px-3 text-slate-800">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="md:hidden space-y-3">
              {preview.rows.map((row, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                  <div className="font-bold text-sm text-slate-900">
                    {row[1] ?? row[0]}
                    {row[1] && <span className="ml-1.5 text-xs font-mono text-unaj-700">({row[0]})</span>}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                    {preview.headers.map((header, cIdx) => {
                      if (cIdx <= 1 && row[1]) return null
                      return (
                        <div key={header} className="min-w-0">
                          <span className="block text-[10px] font-bold uppercase text-slate-400 truncate">{header}</span>
                          <span className="font-semibold text-slate-800 break-words">{row[cIdx]}</span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500">
            No existen registros para los filtros seleccionados.
          </div>
        )}
      </div>
    </div>
  )
}
