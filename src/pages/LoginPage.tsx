import React, { useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  LockKeyhole,
  Mail,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react'
import { Modal } from '../components/Modal'
import { DEMO_ACCOUNTS, IS_DEMO_MODE, useAcademic } from '../context/AcademicContext'
import { UserRole } from '../types/academic'

const ROLE_META: Record<
  UserRole,
  { icon: React.ComponentType<{ size?: number; className?: string }>; badge: string }
> = {
  docente: { icon: GraduationCap, badge: 'Principal' },
  director: { icon: Building2, badge: 'Gestión' },
  admin: { icon: Shield, badge: 'Control' },
  estudiante: { icon: BookOpen, badge: 'Consulta' },
}

export function LoginPage() {
  const { db, login, notify, requestPasswordRecovery } = useAcademic()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [demoOpen, setDemoOpen] = useState(false)
  const [recoveryOpen, setRecoveryOpen] = useState(false)
  const [recoveryEmail, setRecoveryEmail] = useState('')
  const [recoverySubmitting, setRecoverySubmitting] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')

  const activePeriod = db.periods.find((p) => p.status === 'Activo')?.name || db.activePeriodCode || '2026-I'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const res = await login(username.trim(), password, remember)
    setSubmitting(false)
    if (!res.ok) {
      setError(res.error || 'No se pudo iniciar sesión. Verifica tus credenciales.')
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
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f6f8fb] text-slate-900">
      {/* Left Institutional Panel (Text-only branding, zero logos) */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-gradient-to-br from-[#0b1f34] via-[#123354] to-[#194a73] text-white p-10 xl:p-14 flex-col justify-between">
        {/* Subtle architectural grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.5) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
          aria-hidden="true"
        />
        {/* Ambient light accents */}
        <div
          className="absolute -top-32 -right-24 h-[28rem] w-[28rem] rounded-full bg-sky-400/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-cyan-300/10 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        {/* Top Institutional Header */}
        <header className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 select-none">
            <span className="h-9 w-1 rounded-full bg-sky-400" aria-hidden="true" />
            <div className="leading-tight">
              <div className="font-['Manrope'] text-base font-extrabold tracking-tight text-white">
                SIGAD
              </div>
              <div className="text-[11px] font-medium tracking-wide text-sky-200/80">
                Universidad Nacional de Juliaca
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] border border-white/15 px-3.5 py-1.5 text-xs font-medium text-sky-100 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
            <span>{activePeriod}</span>
          </div>
        </header>

        {/* Main Hero Content */}
        <div className="relative z-10 max-w-xl my-auto py-12">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-sky-300/90 mb-5">
            Sistema Integrado de Gestión Académica Docente
          </p>
          <h1 className="font-['Manrope'] text-4xl xl:text-[3.1rem] font-extrabold leading-[1.1] tracking-tight text-white">
            Gestión académica con{' '}
            <span className="text-sky-300">precisión y trazabilidad.</span>
          </h1>
          <p className="mt-5 text-base text-sky-100/80 leading-relaxed max-w-lg">
            Plataforma unificada para docentes, directores de departamento, administradores y estudiantes:
            centraliza la carga académica, el avance silábico, la asistencia y las actas oficiales.
          </p>
        </div>

        {/* Footer Strip */}
        <footer className="relative z-10 flex items-center justify-end text-xs text-sky-200/70 border-t border-white/10 pt-5">
          <span>Juliaca, Puno · Perú</span>
        </footer>
      </aside>

      {/* Right Login Form Panel */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-5 py-8 sm:px-10 xl:px-14">
        {/* Mobile/Tablet Institutional Header */}
        <div className="lg:hidden flex items-center justify-between pb-6 border-b border-slate-200/80 mb-6">
          <div className="flex items-center gap-3">
            <span className="h-8 w-1 rounded-full bg-unaj-700" aria-hidden="true" />
            <div className="leading-tight">
              <div className="font-['Manrope'] text-sm font-extrabold text-slate-900">SIGAD</div>
              <div className="text-[11px] font-medium text-slate-500">Universidad Nacional de Juliaca</div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {activePeriod}
          </span>
        </div>

        {/* Centered Auth Container */}
        <div className="w-full max-w-[430px] mx-auto my-auto">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-[0_14px_40px_-14px_rgba(16,40,60,0.12)] p-7 sm:p-8">
            {/* Form Heading */}
            <div className="mb-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-unaj-600">
                Portal de acceso institucional
              </p>
              <h2 className="font-['Manrope'] text-2xl sm:text-[1.7rem] font-extrabold text-slate-900 tracking-tight mt-1">
                Iniciar sesión
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                Ingresa con tu correo institucional o código de usuario.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4.5">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/90 px-3.5 py-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              {/* Username / Email Field */}
              <div>
                <label htmlFor="login-username" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Usuario o correo institucional
                </label>
                <div className="relative group">
                  <Mail
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-unaj-600 transition-colors"
                  />
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="carlos.quispe@unaj.edu.pe o DOC-00125"
                    autoComplete="username"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:border-unaj-600 focus:outline-none focus:ring-4 focus:ring-unaj-600/10"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="text-xs font-semibold text-slate-700">
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => setRecoveryOpen(true)}
                    className="text-xs font-semibold text-unaj-700 hover:text-unaj-900 hover:underline transition-colors"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative group">
                  <LockKeyhole
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-unaj-600 transition-colors"
                  />
                  <input
                    id="login-password"
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ingresa tu contraseña"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:bg-white focus:border-unaj-600 focus:outline-none focus:ring-4 focus:ring-unaj-600/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Remember Me */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-unaj-700 accent-unaj-800 focus:ring-unaj-500"
                  />
                  <span>Recordarme en este dispositivo</span>
                </label>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={submitting}
                className="group w-full flex items-center justify-center gap-2 rounded-xl bg-unaj-900 hover:bg-unaj-950 active:scale-[0.99] disabled:opacity-60 text-white font-semibold py-3 px-4 text-sm shadow-sm shadow-unaj-950/15 transition"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Verificando credenciales...</span>
                  </>
                ) : (
                  <>
                    <span>Ingresar al sistema</span>
                    <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </form>

            {/* Security Trust Footer inside Card */}
            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-500">
              <ShieldCheck size={15} className="text-emerald-600 shrink-0" />
              <span>Conexión protegida · Contraseñas cifradas y auditoría activa</span>
            </div>
          </div>

          {/* Discreet Collapsible Demo Quick-Access (solo desarrollo / VITE_DEMO_MODE) */}
          {IS_DEMO_MODE && (
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-white/80 overflow-hidden transition-all">
            <button
              type="button"
              onClick={() => setDemoOpen((v) => !v)}
              aria-expanded={demoOpen}
              className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50/90 transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <KeyRound size={14} className="text-unaj-600" />
                <span>Acceso rápido de demostración</span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                  4 perfiles
                </span>
              </span>
              <ChevronDown
                size={15}
                className={`text-slate-400 transition-transform duration-200 ${demoOpen ? 'rotate-180' : ''}`}
              />
            </button>

            <div
              aria-hidden={!demoOpen}
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                demoOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div
                  className={`border-t border-slate-100 p-3 bg-slate-50/60 transition-transform duration-300 ease-out ${
                    demoOpen ? 'translate-y-0' : '-translate-y-2'
                  }`}
                >
                  <p className="text-[11px] text-slate-500 mb-2.5 px-0.5">
                    Selecciona un perfil de prueba para autocompletar e ingresar automáticamente:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(['docente', 'director', 'admin', 'estudiante'] as UserRole[]).map((roleKey, idx) => {
                      const acc = DEMO_ACCOUNTS[roleKey]
                      const RoleIcon = ROLE_META[roleKey].icon
                      return (
                        <button
                          key={roleKey}
                          type="button"
                          tabIndex={demoOpen ? 0 : -1}
                          disabled={submitting}
                          onClick={() => handleDemoFillAndLogin(roleKey, true)}
                          style={{ transitionDelay: demoOpen ? `${idx * 40}ms` : '0ms' }}
                          className={`group flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-unaj-300 hover:bg-unaj-50/50 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 ${
                            demoOpen ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1.5'
                          }`}
                        >
                          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-unaj-50 text-unaj-700 group-hover:bg-unaj-100 transition-colors">
                            <RoleIcon size={14} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-slate-900 truncate">{acc.label}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">{acc.username}</div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
          )}
        </div>

        {/* Bottom Legal / Support Footer */}
        <footer className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <span>© 2026 SIGAD · Universidad Nacional de Juliaca</span>
          <span>Soporte: soporte.sigad@unaj.edu.pe</span>
        </footer>
      </main>

      {/* Password Recovery Modal */}
      <Modal
        open={recoveryOpen}
        onClose={() => {
          setRecoveryOpen(false)
          setRecoveryError('')
        }}
        title="Recuperar contraseña institucional"
        kicker="SEGURIDAD DE ACCESO"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setRecoveryError('')
            setRecoverySubmitting(true)
            const res = await requestPasswordRecovery(recoveryEmail.trim())
            setRecoverySubmitting(false)
            if (res.ok) {
              setRecoveryOpen(false)
              setRecoveryEmail('')
              notify(
                res.message || 'Solicitud registrada ante la Mesa de Ayuda TI de la UNAJ.',
                'info'
              )
            } else {
              setRecoveryError(res.error || 'No se pudo procesar tu solicitud.')
            }
          }}
          className="space-y-4"
        >
          <p className="text-sm text-slate-600 leading-relaxed">
            Ingresa tu correo institucional <strong>@unaj.edu.pe</strong> o <strong>@est.unaj.edu.pe</strong> para registrar una solicitud de restablecimiento ante la Dirección de Tecnologías de Información.
          </p>
          {recoveryError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {recoveryError}
            </div>
          )}
          <div>
            <label htmlFor="rec-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Correo institucional
            </label>
            <div className="relative">
              <UserCheck size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="rec-email"
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="carlos.quispe@unaj.edu.pe"
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3.5 py-2.5 text-sm focus:border-unaj-600 focus:outline-none focus:ring-4 focus:ring-unaj-600/10"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setRecoveryOpen(false)
                setRecoveryError('')
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={recoverySubmitting}
              className="rounded-xl bg-unaj-900 px-4 py-2 text-sm font-semibold text-white hover:bg-unaj-950 disabled:opacity-60 transition"
            >
              {recoverySubmitting ? 'Registrando...' : 'Enviar solicitud'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
