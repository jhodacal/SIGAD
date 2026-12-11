import React, { useState } from 'react'
import {
  AlertCircle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  FileText,
  Mail,
  Phone,
  Send,
} from 'lucide-react'
import { Modal } from '../../components/Modal'
import { PageHeader } from '../../components/PageHeader'
import { useAcademic } from '../../context/AcademicContext'
import { downloadInstitutionalDocument } from '../../utils/exporters'

const FAQS = [
  {
    q: '¿Cómo envío un sílabo a revisión?',
    a: 'Ingresa al módulo Sílabos, edita o completa las 9 secciones requeridas hasta alcanzar el porcentaje adecuado y presiona "Enviar a revisión". Dirección de Escuela podrá aprobarlo o devolverlo con observaciones.',
  },
  {
    q: '¿Cómo registro la asistencia de una sesión?',
    a: 'En el módulo Asistencia selecciona el curso y la fecha de clase. Puedes usar "Marcar todos como presentes", ajustar tardanzas o faltas, agregar observaciones individuales y guardar.',
  },
  {
    q: '¿Cómo se calcula el promedio final en Evaluaciones y notas?',
    a: 'El sistema multiplica automáticamente cada calificación vigesimal (0 a 20) por su peso porcentual. La suma de los pesos de las evaluaciones debe ser exactamente 100% para habilitar la publicación.',
  },
  {
    q: '¿Qué ocurre al cerrar un acta de calificaciones?',
    a: 'Al confirmar el cierre, el acta recibe un sello y código de verificación institucional. Las notas quedan bloqueadas y cualquier rectificación posterior requiere autorización académica.',
  },
]

const buildGuides = (activePeriodCode: string) => [
  {
    title: 'Guía rápida del docente SIGAD',
    meta: `Lectura 5 min · Flujo completo ${activePeriodCode}`,
    content:
      '1. Verifica tu carga horaria en Inicio y Mis cursos.\n2. Completa y envía tus sílabos.\n3. Registra cada sesión dictada con tema y avance.\n4. Toma asistencia en cada sesión.\n5. Programa prácticas, trabajos y exámenes sumando 100%.\n6. Publica calificaciones y cierra el acta oficial.',
  },
  {
    title: 'Manual de registro de notas',
    meta: 'Normativa vigesimal 0–20 · Escala UNAJ',
    content:
      'Las evaluaciones se califican en escala de 00 a 20. La nota mínima aprobatoria es 11. Ninguna publicación es permitida si la suma de porcentajes de evaluación difiere de 100%.',
  },
  {
    title: 'Manual de control de asistencia',
    meta: 'Estados: Presente, Tardanza, Falta, Justificado',
    content:
      'Registra la asistencia en cada sesión lectiva. Los estudiantes que acumulen 2 o más faltas o menos del 80% de asistencia son marcados automáticamente en riesgo por inasistencia.',
  },
]

export function HelpPage() {
  const { currentTeacher, submitSupportTicket, notify, db } = useAcademic()
  const guides = buildGuides(db.activePeriodCode)
  const [openFaq, setOpenFaq] = useState<number>(0)
  const [guideModal, setGuideModal] = useState<(typeof guides)[number] | null>(null)
  const [ticketOpen, setTicketOpen] = useState(false)
  const [subject, setSubject] = useState('')
  const [category, setCategory] = useState('Registro de notas / actas')
  const [description, setDescription] = useState('')

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const ok = await submitSupportTicket(subject, category, description)
    if (ok) {
      setTicketOpen(false)
      setSubject('')
      setDescription('')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centro de ayuda"
        subtitle="Encuentra preguntas frecuentes, guías operativas del docente y canales de soporte técnico de la UNAJ."
        action={
          <button
            type="button"
            onClick={() => setTicketOpen(true)}
            className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <AlertCircle size={16} /> Reportar un problema
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* FAQs */}
        <section className="lg:col-span-7 institutional-card p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-unaj-100 text-unaj-800 flex items-center justify-center">
              <CircleHelp size={18} />
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
                ORIENTACIÓN DOCENTE
              </div>
              <h2 className="text-lg font-bold text-slate-900">Preguntas frecuentes</h2>
            </div>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx
              return (
                <div key={item.q} className="bg-white">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <span className="text-sm font-bold text-slate-900">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp size={17} className="text-unaj-700 shrink-0" />
                    ) : (
                      <ChevronDown size={17} className="text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Guides & Support Contact */}
        <div className="lg:col-span-5 space-y-5">
          <section className="institutional-card p-5 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-unaj-600">
              MANUALES Y GUÍAS
            </div>
            <h2 className="text-lg font-bold text-slate-900">Documentación de apoyo</h2>

            <div className="space-y-2.5">
              {guides.map((g) => (
                <button
                  key={g.title}
                  type="button"
                  onClick={() => setGuideModal(g)}
                  className="w-full text-left rounded-xl border border-slate-200 hover:border-unaj-300 hover:bg-unaj-50/40 p-3.5 flex items-center gap-3 transition"
                >
                  <div className="h-9 w-9 rounded-lg bg-unaj-100 text-unaj-800 flex items-center justify-center shrink-0">
                    <FileText size={17} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-slate-900">{g.title}</div>
                    <div className="text-xs text-slate-500">{g.meta}</div>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="institutional-card p-5 bg-gradient-to-br from-unaj-50 to-white space-y-3">
            <div className="flex items-center gap-2 text-unaj-900 font-bold text-base">
              <BookOpen size={18} className="text-unaj-700" />
              <span>Soporte académico UNAJ</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              ¿Tienes inconvenientes con el acceso, horarios o cierre de actas? Comunícate con la Dirección de Servicios Académicos.
            </p>
            <div className="space-y-1.5 text-xs text-slate-700 pt-1">
              <div className="flex items-center gap-2">
                <Mail size={14} className="text-unaj-700" />
                <span>soporte.sigad@unaj.edu.pe</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone size={14} className="text-unaj-700" />
                <span>(051) 328-412 · Anexo 214 (Lun–Vie 8:00–17:00)</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTicketOpen(true)}
              className="w-full mt-2 rounded-xl border border-unaj-200 bg-white hover:bg-unaj-800 hover:text-white text-unaj-800 py-2 text-xs font-bold transition"
            >
              Reportar un problema
            </button>
          </section>
        </div>
      </div>

      {/* Guide Reader Modal */}
      <Modal
        open={Boolean(guideModal)}
        onClose={() => setGuideModal(null)}
        title={guideModal?.title || 'Manual'}
        kicker="GUÍA OPERATIVA"
      >
        {guideModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{guideModal.content}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  downloadInstitutionalDocument({
                    filename: `${guideModal.title.toLowerCase().replace(/\s+/g, '_')}.html`,
                    title: guideModal.title,
                    subtitle: guideModal.meta,
                    period: db.activePeriodCode,
                    author: currentTeacher.fullName,
                    metadata: [
                      ['Documento', guideModal.title],
                      ['Institución', 'Universidad Nacional de Juliaca'],
                      ['Dirigido a', 'Personal Docente'],
                      ['Versión', db.activePeriodCode],
                    ],
                    headers: ['Contenido del manual'],
                    rows: [[guideModal.content]],
                  })
                  notify(`Descarga de "${guideModal.title}" iniciada`)
                }}
                className="rounded-xl bg-unaj-800 text-white px-4 py-2 text-xs font-bold"
              >
                Descargar manual
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Support Ticket Modal */}
      <Modal
        open={ticketOpen}
        onClose={() => setTicketOpen(false)}
        title="Reportar un problema"
        kicker="MESA DE AYUDA SIGAD"
      >
        <form onSubmit={handleTicketSubmit} className="space-y-4">
          <label className="block text-xs font-bold text-slate-700">
            Categoría
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option>Registro de notas / actas</option>
              <option>Sílabos y sesiones</option>
              <option>Asistencia y horario</option>
              <option>Acceso o perfil docente</option>
            </select>
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Asunto
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ej. Inconveniente al validar acta de sección"
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Descripción detallada
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe brevemente lo ocurrido..."
              className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTicketOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Send size={14} /> Enviar reporte
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
