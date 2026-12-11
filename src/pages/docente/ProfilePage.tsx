import React, { useEffect, useState } from 'react'
import { Check, LockKeyhole, Mail, Pencil, Phone, ShieldCheck, X } from 'lucide-react'
import { PageHeader } from '../../components/PageHeader'
import { StatusBadge } from '../../components/StatusBadge'
import { useAcademic } from '../../context/AcademicContext'
import { calculateTeacherWeeklyHours } from '../../utils/calculations'

export function ProfilePage() {
  const { db, currentTeacher, updateTeacherContact } = useAcademic()
  const [editing, setEditing] = useState(false)
  const [email, setEmail] = useState(currentTeacher.email)
  const [phone, setPhone] = useState(currentTeacher.phone)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setEmail(currentTeacher.email)
    setPhone(currentTeacher.phone)
  }, [currentTeacher])

  const assignedHours = calculateTeacherWeeklyHours(
    currentTeacher.id,
    db.activePeriodCode,
    db.sections,
    db.subjects
  )

  const institutionalFields: [string, string][] = [
    ['Nombres y apellidos', currentTeacher.fullName],
    ['Código docente', currentTeacher.code],
    ['Escuela profesional', currentTeacher.school],
    ['Facultad', currentTeacher.faculty],
    ['Categoría docente', currentTeacher.category],
    ['Condición laboral', currentTeacher.laborCondition],
    ['Grado académico', currentTeacher.academicDegree],
    ['Especialidad', currentTeacher.specialty],
    ['Carga horaria asignada', `${assignedHours} / ${currentTeacher.maxWeeklyHours} h semanales`],
  ]

  const initials = currentTeacher.fullName
    .replace(/^(Dr\.|Mg\.|Ing\.)\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    const ok = await updateTeacherContact(email, phone)
    setSaving(false)
    if (ok) setEditing(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mi perfil"
        subtitle="Consulta tu información institucional y actualiza únicamente tus datos de contacto."
        action={
          !editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 text-white px-4 py-2.5 text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition"
            >
              <Pencil size={15} /> Editar datos de contacto
            </button>
          ) : null
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Identity & Contact Card */}
        <div className="lg:col-span-5 institutional-card overflow-hidden">
          <div className="h-24 bg-gradient-to-r from-unaj-900 via-unaj-800 to-unaj-600" />
          <div className="px-6 pb-6 -mt-10">
            <div className="flex items-end justify-between gap-3">
              <div className="h-20 w-20 rounded-2xl border-4 border-white bg-gradient-to-br from-unaj-800 to-sky-600 text-white text-2xl font-extrabold flex items-center justify-center shadow-md">
                {initials}
              </div>
              <StatusBadge status={currentTeacher.accountStatus} />
            </div>

            <div className="mt-4">
              <h2 className="text-xl font-bold text-slate-900">{currentTeacher.fullName}</h2>
              <p className="text-sm text-slate-600">
                Docente {currentTeacher.category} · {currentTeacher.school}
              </p>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                Código: {currentTeacher.code}
              </div>
            </div>

            <form onSubmit={handleSave} className="mt-6 pt-5 border-t border-slate-100 space-y-4">
              <div className="text-xs font-bold uppercase tracking-wider text-unaj-700">
                Datos de contacto (editables)
              </div>

              <div>
                <label htmlFor="prof-email" className="block text-xs font-semibold text-slate-600 mb-1">
                  Correo institucional
                </label>
                {editing ? (
                  <div className="relative">
                    <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="prof-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-xl border border-unaj-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-unaj-600 focus:outline-none focus:ring-2 focus:ring-unaj-100"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900">
                    <Mail size={16} className="text-unaj-600 shrink-0" />
                    <span className="truncate">{currentTeacher.email}</span>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="prof-phone" className="block text-xs font-semibold text-slate-600 mb-1">
                  Teléfono de contacto
                </label>
                {editing ? (
                  <div className="relative">
                    <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      id="prof-phone"
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-xl border border-unaj-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-unaj-600 focus:outline-none focus:ring-2 focus:ring-unaj-100"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-900">
                    <Phone size={16} className="text-unaj-600 shrink-0" />
                    <span>{currentTeacher.phone}</span>
                  </div>
                )}
              </div>

              {editing && (
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false)
                      setEmail(currentTeacher.email)
                      setPhone(currentTeacher.phone)
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                  >
                    <X size={14} /> Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Check size={14} /> {saving ? 'Guardando...' : 'Guardar contacto'}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Read-only Institutional Details */}
        <div className="lg:col-span-7 institutional-card p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-5">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  INFORMACIÓN INSTITUCIONAL
                </div>
                <h2 className="text-lg font-bold text-slate-900">Datos académicos y laborales</h2>
              </div>
              <ShieldCheck size={20} className="text-unaj-700" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {institutionalFields.map(([label, val]) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
                  <div className="text-sm font-bold text-slate-900 mt-1">{val}</div>
                </div>
              ))}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Estado de la cuenta
                </div>
                <div className="mt-1.5">
                  <StatusBadge status={currentTeacher.accountStatus} />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-unaj-100 bg-unaj-50/70 px-4 py-3 flex items-center gap-2.5 text-xs text-unaj-900">
            <LockKeyhole size={15} className="shrink-0 text-unaj-700" />
            <span>
              Los datos institucionales, categoría, condición y grado académico son administrados por la institución y no son editables desde el portal docente.
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
