import React, { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { BrandMark } from '../components/BrandMark'
import { Modal } from '../components/Modal'
import { DEMO_ACCOUNTS, useAcademic } from '../context/AcademicContext'
import { UserRole } from '../types/academic'

export function LoginPage() {
  const { login, notify, db } = useAcademic()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [recoveryEmail, setRecoveryEmail] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const res = await login(username, password, remember)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || 'No se pudo iniciar sesión.')
    }
  }

  const handleDemoFillAndLogin = async (roleKey: UserRole, autoEnter = false) => {
    const acc = DEMO_ACCOUNTS[roleKey]
    setUsername(acc.email)
    setPassword(acc.password)
    setError('')
    if (autoEnter) {
      setSubmitting(true)
      const res = await login(acc.email, acc.password, remember)
      setSubmitting(false)
      if (!res.ok) setError(res.error || 'Error de acceso demo.')
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-white">
      {/* Left Institutional Visual Panel */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-gradient-to-br from-unaj-950 via-unaj-900 to-unaj-700 text-white p-10 xl:p-14 flex-col justify-between">
        <div
          className="absolute -top-24 -right-24 h-96 w-96 rounded-full bg-sky-400/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-blue-400/20 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10">
          <BrandMark light />
        </div>

        <div className="relative z-10 max-w-xl my-auto py-8">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-sky-200 mb-6">
            <Sparkles size={14} />
            PORTAL ACADÉMICO · PERIODO {db.activePeriodCode}
          </div>
          <h1 className="text-4xl xl:text-5xl font-extrabold leading-[1.12] tracking-tight">
            Gestión académica docente clara, ágil y <span className="text-sky-300">centralizada.</span>
          </h1>
          <p className="mt-4 text-base text-sky-100/85 leading-relaxed max-w-lg">
            Planifica sílabos, registra sesiones de clase, controla la asistencia, califica evaluaciones y emite actas
            académicas con trazabilidad institucional para la Universidad Nacional de Juliaca.
          </p>

          <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/15 pt-7">
            <div>
              <div className="text-xl font-extrabold text-white">{db.activePeriodCode}</div>
              <div className="text-xs text-sky-200/80 mt-0.5">Periodo académico activo</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-white">4 Perfiles</div>
              <div className="text-xs text-sky-200/80 mt-0.5">Docente, Director, Admin y Estudiante</div>
            </div>
            <div>
              <div className="text-xl font-extrabold text-white">PDF / XLSX</div>
              <div className="text-xs text-sky-200/80 mt-0.5">Reportes y actas oficiales</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-sky-200/75 border-t border-white/10 pt-5">
          <span>Universidad Nacional de Juliaca · UNAJ</span>
          <span>Juliaca, Puno · Perú</span>
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between p-6 sm:p-10 xl:p-14 bg-[#f8fafd]">
        <div className="lg:hidden mb-6">
          <BrandMark />
        </div>

        <div className="w-full max-w-md mx-auto my-auto">
          <div className="mb-7">
            <div className="text-xs font-bold uppercase tracking-[0.09em] text-unaj-600 mb-1.5">
              Universidad Nacional de Juliaca
            </div>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">SIGAD Docente</h2>
            <p className="text-sm text-slate-600 mt-1">
              Sistema Integrado de Gestión Académica Docente
            </p>
          </div>

          <form onSubmit={handleSubmit} className="institutional-card p-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
              >
                <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="login-username" className="block text-xs font-bold text-slate-700 mb-1.5">
                Usuario o correo institucional
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-username"
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="carlos.quispe@unaj.edu.pe o DOC-00125"
                  autoComplete="username"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-unaj-600 focus:outline-none focus:ring-2 focus:ring-unaj-100"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-bold text-slate-700">
                  Contraseña
                </label>
                <button
                  type="button"
                  onClick={() => setRecoveryOpen(true)}
                  className="text-xs font-semibold text-unaj-700 hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
              <div className="relative">
                <LockKeyhole size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Ingresa tu contraseña"
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-unaj-600 focus:outline-none focus:ring-2 focus:ring-unaj-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-unaj-700 focus:ring-unaj-500"
              />
              <span>Recordarme en este dispositivo</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-unaj-800 hover:bg-unaj-900 disabled:opacity-60 text-white font-semibold py-2.5 px-4 text-sm shadow-sm transition"
            >
              <span>{submitting ? 'Verificando credenciales...' : 'Ingresar'}</span>
              <ArrowRight size={16} />
            </button>

            <div className="flex items-center justify-center gap-2 pt-1 text-xs text-slate-500">
              <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
              <span>Acceso seguro con contraseñas cifradas · UNAJ</span>
            </div>
          </form>

          {/* Discreet Demo Credentials Box */}
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white/80 p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Acceso rápido de demostración
              </span>
              <span className="text-[11px] text-slate-400">Clic para ingresar</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['docente', 'director', 'admin', 'estudiante'] as UserRole[]).map((roleKey) => {
                const acc = DEMO_ACCOUNTS[roleKey]
                return (
                  <button
                    key={roleKey}
                    type="button"
                    onClick={() => handleDemoFillAndLogin(roleKey, true)}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      roleKey === 'docente'
                        ? 'border-unaj-200 bg-unaj-50 hover:bg-unaj-100/70'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-bold text-slate-900">{acc.label}</div>
                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                      {acc.username} · {acc.password}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between text-xs text-slate-400">
          <span>© 2026 Universidad Nacional de Juliaca</span>
          <span>Soporte: soporte.sigad@unaj.edu.pe</span>
        </div>
      </div>

      <Modal
        open={recoveryOpen}
        onClose={() => setRecoveryOpen(false)}
        title="Recuperar contraseña institucional"
        kicker="SEGURIDAD DE ACCESO"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setRecoveryOpen(false)
            setRecoveryEmail('')
            notify('Se enviaron las instrucciones de recuperación a tu correo institucional.', 'info')
          }}
          className="space-y-4"
        >
          <p className="text-sm text-slate-600">
            Ingresa tu correo institucional <strong>@unaj.edu.pe</strong> para recibir un enlace temporal de
            restablecimiento o comunícate con la Dirección de Tecnologías de Información.
          </p>
          <div>
            <label htmlFor="rec-email" className="block text-xs font-bold text-slate-700 mb-1.5">
              Correo institucional
            </label>
            <input
              id="rec-email"
              type="email"
              required
              value={recoveryEmail}
              onChange={(e) => setRecoveryEmail(e.target.value)}
              placeholder="carlos.quispe@unaj.edu.pe"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-unaj-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRecoveryOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-unaj-800 px-4 py-2 text-sm font-semibold text-white hover:bg-unaj-900"
            >
              Enviar solicitud
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
