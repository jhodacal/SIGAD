import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  CalendarDays,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  LucideIcon,
  Menu,
  Scale,
  Shield,
  ShieldCheck,
  UserCheck,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { DEMO_ACCOUNTS, IS_DEMO_MODE, useAcademic } from '../context/AcademicContext'
import {
  AdminNavPage,
  DirectorNavPage,
  DocenteNavPage,
  StudentNavPage,
  UserRole,
} from '../types/academic'
import { BrandMark } from './BrandMark'
import { Modal } from './Modal'

export type AnyNavPage = DocenteNavPage | AdminNavPage | DirectorNavPage | StudentNavPage

interface NavItem {
  name: AnyNavPage
  icon: LucideIcon
  badge?: number
}

interface NavGroup {
  label: string
  items: NavItem[]
}

export function AppShell({
  activePage,
  onNavigate,
  children,
}: {
  activePage: AnyNavPage
  onNavigate: (page: AnyNavPage) => void
  children: React.ReactNode
}) {
  const {
    db,
    role,
    currentTeacher,
    currentStudent,
    logout,
    changePassword,
    switchDemoRole,
    markNotificationRead,
    markAllNotificationsRead,
    backendConnected,
  } = useAcademic()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [pwModalOpen, setPwModalOpen] = useState(false)
  const [currentPw, setCurrentPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [pwError, setPwError] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!notifOpen && !userMenuOpen) return
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false)
      }
      if (userMenuOpen && userMenuRef.current && !userMenuRef.current.contains(target)) {
        setUserMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false)
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [notifOpen, userMenuOpen])

  const unreadCount = db.notifications.filter((n) => !n.read).length
  const pendingActsCount = db.acts.filter(
    (a) =>
      a.status !== 'Cerrada' &&
      db.sections.some((s) => s.id === a.sectionId && s.teacherId === currentTeacher.id && s.periodCode === db.activePeriodCode)
  ).length

  const navGroups: NavGroup[] = (() => {
    if (role === 'docente') {
      return [
        {
          label: 'GENERAL',
          items: [
            { name: 'Inicio', icon: LayoutDashboard },
            { name: 'Mi perfil', icon: UserRound },
          ],
        },
        {
          label: 'ACTIVIDAD ACADÉMICA',
          items: [
            { name: 'Mis cursos', icon: BookOpen },
            { name: 'Mi horario', icon: CalendarDays },
            { name: 'Sílabos', icon: BookMarked },
            { name: 'Sesiones de clase', icon: ClipboardCheck },
            { name: 'Asistencia', icon: Users },
            { name: 'Evaluaciones y notas', icon: BarChart3 },
            { name: 'Actas', icon: FileCheck2, badge: pendingActsCount || undefined },
          ],
        },
        {
          label: 'CONSULTAS Y SOPORTE',
          items: [
            { name: 'Reportes', icon: FileText },
            { name: 'Ayuda', icon: CircleHelp },
          ],
        },
      ]
    }
    if (role === 'director') {
      return [
        {
          label: 'DIRECCIÓN ACADÉMICA',
          items: [
            { name: 'Panel directivo', icon: LayoutDashboard },
            { name: 'Carga académica', icon: Scale },
            { name: 'Revisión de sílabos', icon: BookMarked },
            { name: 'Control de actas', icon: FileCheck2 },
            { name: 'Rendimiento y reportes', icon: BarChart3 },
          ],
        },
      ]
    }
    if (role === 'admin') {
      return [
        {
          label: 'ADMINISTRACIÓN SIGAD',
          items: [
            { name: 'Resumen institucional', icon: LayoutDashboard },
            { name: 'Periodos académicos', icon: CalendarDays },
            { name: 'Carreras profesionales', icon: GraduationCap },
            { name: 'Asignaturas', icon: Layers },
            { name: 'Docentes', icon: GraduationCap },
            { name: 'Estudiantes', icon: Users },
            { name: 'Matrícula por sección', icon: UserCheck },
            { name: 'Reportes', icon: FileText },
          ],
        },
      ]
    }
    return [
      {
        label: 'PORTAL DEL ESTUDIANTE',
        items: [
          { name: 'Mi resumen', icon: LayoutDashboard },
          { name: 'Mis cursos', icon: BookOpen },
          { name: 'Mi horario', icon: CalendarDays },
          { name: 'Sílabos', icon: BookMarked },
          { name: 'Mis calificaciones', icon: Award },
          { name: 'Mi asistencia', icon: Users },
          { name: 'Actividades académicas', icon: ClipboardCheck },
        ],
      },
    ]
  })()

  const displayName =
    role === 'docente'
      ? currentTeacher.shortName
      : role === 'estudiante'
        ? currentStudent.fullName.split(',')[0]
        : db.currentUser?.fullName || DEMO_ACCOUNTS[role].name

  const roleTitle = DEMO_ACCOUNTS[role].label
  const initials = displayName
    .replace(/^(Dr\.|Mg\.|Ing\.)\s*/i, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('')

  const handleNav = (item: AnyNavPage) => {
    onNavigate(item)
    setMobileOpen(false)
    setNotifOpen(false)
    setUserMenuOpen(false)
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-100">
        <BrandMark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Cerrar menú"
        >
          <X size={19} />
        </button>
      </div>

      <div className="px-4 pt-3 pb-2">
        <div className="flex items-center justify-between rounded-xl bg-unaj-50 border border-unaj-100 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>Periodo actual</span>
          </div>
          <strong className="text-unaj-900 font-bold">{db.activePeriodCode}</strong>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-5" aria-label="Menú principal">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-[0.09em] text-slate-400">
              {group.label}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const isActive = activePage === item.name
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={() => handleNav(item.name)}
                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                      isActive
                        ? 'bg-unaj-800 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-unaj-50 hover:text-unaj-900'
                    }`}
                  >
                    <Icon size={18} className={isActive ? 'text-sky-300' : 'text-slate-400'} />
                    <span className="flex-1 text-left truncate">{item.name}</span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          isActive ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-100 space-y-2.5">
        {role === 'docente' ? (
          <div className="rounded-xl bg-gradient-to-br from-unaj-50 to-sky-50 border border-unaj-100 p-3">
            <div className="flex items-center gap-2 text-unaj-900 font-bold text-xs">
              <CircleHelp size={15} className="text-unaj-700" />
              <span>¿Necesitas ayuda?</span>
            </div>
            <p className="text-[11px] text-slate-600 mt-1">
              Consulta manuales de asistencia, sílabos y registro de notas.
            </p>
            <button
              type="button"
              onClick={() => handleNav('Ayuda')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-unaj-700 hover:text-unaj-900"
            >
              Ir a Ayuda <ArrowRight size={13} />
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 flex items-center gap-2">
            <Shield size={14} className="text-unaj-700 shrink-0" />
            <span className="truncate">Perfil: <strong className="text-slate-900">{roleTitle}</strong></span>
          </div>
        )}

        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition"
        >
          <LogOut size={16} />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] z-10 shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Abrir menú lateral"
              className="lg:hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100 border border-slate-200"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 min-w-0">
              <span className="hidden sm:inline font-medium">SIGAD UNAJ</span>
              <ChevronRight size={14} className="hidden sm:inline text-slate-400" />
              <strong className="text-slate-900 font-bold truncate">{activePage}</strong>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:flex items-center gap-1.5 rounded-full bg-unaj-50 border border-unaj-100 px-3 py-1.5 text-xs text-unaj-900 font-semibold">
              <CalendarDays size={14} className="text-unaj-700" />
              <span>Periodo {db.activePeriodCode}</span>
            </div>

            <span
              title={backendConnected ? 'Conectado a Flask + SQLite' : 'Modo demostración local'}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
                backendConnected
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <ShieldCheck size={12} />
              {backendConnected ? 'SQLite activo' : 'Demo local'}
            </span>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                aria-expanded={notifOpen}
                aria-label={`Notificaciones (${unreadCount} sin leer)`}
                onClick={() => {
                  setNotifOpen((v) => !v)
                  setUserMenuOpen(false)
                }}
                className={`relative rounded-xl p-2 border transition ${
                  notifOpen
                    ? 'bg-unaj-50 border-unaj-300 text-unaj-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
                    <div>
                      <div className="text-sm font-bold text-slate-900">Notificaciones</div>
                      <div className="text-xs text-slate-500">
                        {unreadCount === 1 ? '1 pendiente por leer' : `${unreadCount} pendientes por leer`}
                      </div>
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markAllNotificationsRead()}
                        className="text-xs font-semibold text-unaj-700 hover:underline inline-flex items-center gap-1"
                      >
                        <CheckCheck size={14} /> Marcar leídas
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {db.notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          markNotificationRead(n.id)
                          if (role === 'docente' && n.targetPage) {
                            handleNav(n.targetPage)
                          }
                        }}
                        className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 transition ${
                          n.read ? 'opacity-65' : 'bg-unaj-50/40'
                        }`}
                      >
                        <span
                          className={`mt-0.5 h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                            n.kind === 'error'
                              ? 'bg-rose-100 text-rose-700'
                              : n.kind === 'warning'
                                ? 'bg-amber-100 text-amber-700'
                                : n.kind === 'success'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {n.kind === 'success' ? (
                            <Check size={15} />
                          ) : n.kind === 'error' || n.kind === 'warning' ? (
                            <AlertTriangle size={15} />
                          ) : (
                            <Bell size={15} />
                          )}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-xs font-bold text-slate-900">{n.text}</span>
                          <span className="block text-xs text-slate-500 mt-0.5">{n.detail}</span>
                          <span className="block text-[11px] text-slate-400 mt-1">{n.time}</span>
                        </span>
                        {!n.read && <span className="mt-2 h-2 w-2 rounded-full bg-unaj-600 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User menu */}
            <div ref={userMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={userMenuOpen}
                onClick={() => {
                  setUserMenuOpen((v) => !v)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white pl-1.5 pr-2.5 py-1 hover:bg-slate-50 transition"
              >
                <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-unaj-900 to-unaj-600 text-white text-xs font-bold flex items-center justify-center">
                  {initials || 'CQ'}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-bold text-slate-900 max-w-[140px] truncate">{displayName}</div>
                  <div className="text-[11px] text-slate-500">{roleTitle}</div>
                </div>
                <ChevronDown size={15} className="text-slate-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl bg-white border border-slate-200 shadow-2xl py-2 z-40">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <div className="text-xs font-bold text-slate-900 truncate">{displayName}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {db.currentUser?.email || DEMO_ACCOUNTS[role].email}
                    </div>
                  </div>
                  {role === 'docente' && (
                    <button
                      type="button"
                      onClick={() => handleNav('Mi perfil')}
                      className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <UserRound size={15} className="text-slate-400" />
                      Mi perfil institucional
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false)
                      setPwError('')
                      setCurrentPw('')
                      setNewPw('')
                      setConfirmPw('')
                      setPwModalOpen(true)
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <KeyRound size={15} className="text-slate-400" />
                    Cambiar contraseña
                  </button>
                  {IS_DEMO_MODE && (
                    <>
                      <div className="px-4 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Cambiar vista de rol (Demo)
                      </div>
                      {(['docente', 'director', 'admin', 'estudiante'] as UserRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={async () => {
                            setUserMenuOpen(false)
                            await switchDemoRole(r)
                          }}
                          className={`w-full px-4 py-1.5 text-left text-xs flex items-center justify-between hover:bg-unaj-50 ${
                            role === r ? 'font-bold text-unaj-800 bg-unaj-50/70' : 'text-slate-600'
                          }`}
                        >
                          <span>{DEMO_ACCOUNTS[r].label}</span>
                          {role === r && <Check size={14} className="text-unaj-700" />}
                        </button>
                      ))}
                    </>
                  )}
                  <div className="my-1.5 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false)
                      logout()
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 flex items-center gap-2"
                  >
                    <LogOut size={15} />
                    Cerrar sesión
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">{children}</main>
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwModalOpen}
        onClose={() => setPwModalOpen(false)}
        title="Cambiar contraseña"
        kicker="SEGURIDAD DE CUENTA"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            setPwError('')
            if (newPw !== confirmPw) {
              setPwError('La confirmación no coincide con la nueva contraseña.')
              return
            }
            setPwSaving(true)
            const res = await changePassword(currentPw, newPw)
            setPwSaving(false)
            if (res.ok) {
              setPwModalOpen(false)
              setCurrentPw('')
              setNewPw('')
              setConfirmPw('')
            } else {
              setPwError(res.error || 'No se pudo actualizar la contraseña.')
            }
          }}
          className="space-y-4"
        >
          {pwError && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
              {pwError}
            </div>
          )}
          <label className="block text-xs font-bold text-slate-700">
            Contraseña actual
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Nueva contraseña (mín. 8 caracteres, mayúscula, minúscula y número)
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-bold text-slate-700">
            Confirmar nueva contraseña
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPwModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pwSaving}
              className="rounded-xl bg-unaj-800 hover:bg-unaj-900 disabled:opacity-60 text-white px-4 py-2 text-xs font-bold"
            >
              {pwSaving ? 'Guardando...' : 'Actualizar contraseña'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
