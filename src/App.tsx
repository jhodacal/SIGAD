import { Suspense, lazy, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AnyNavPage, AppShell } from './components/AppShell'
import { LoadingState } from './components/EmptyState'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ToastContainer } from './components/ToastContainer'
import { AcademicProvider, useAcademic } from './context/AcademicContext'
import {
  AdminNavPage,
  DirectorNavPage,
  DocenteNavPage,
  StudentNavPage,
  UserRole,
} from './types/academic'

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })))
const DashboardPage = lazy(() => import('./pages/docente/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const ProfilePage = lazy(() => import('./pages/docente/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const CoursesPage = lazy(() => import('./pages/docente/CoursesPage').then((m) => ({ default: m.CoursesPage })))
const SchedulePage = lazy(() => import('./pages/docente/SchedulePage').then((m) => ({ default: m.SchedulePage })))
const SyllabiPage = lazy(() => import('./pages/docente/SyllabiPage').then((m) => ({ default: m.SyllabiPage })))
const SessionsPage = lazy(() => import('./pages/docente/SessionsPage').then((m) => ({ default: m.SessionsPage })))
const AttendancePage = lazy(() => import('./pages/docente/AttendancePage').then((m) => ({ default: m.AttendancePage })))
const GradesPage = lazy(() => import('./pages/docente/GradesPage').then((m) => ({ default: m.GradesPage })))
const ActsPage = lazy(() => import('./pages/docente/ActsPage').then((m) => ({ default: m.ActsPage })))
const ReportsPage = lazy(() => import('./pages/docente/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const HelpPage = lazy(() => import('./pages/docente/HelpPage').then((m) => ({ default: m.HelpPage })))
const AdminPage = lazy(() => import('./pages/roles/AdminPage').then((m) => ({ default: m.AdminPage })))
const DirectorPage = lazy(() => import('./pages/roles/DirectorPage').then((m) => ({ default: m.DirectorPage })))
const StudentPage = lazy(() => import('./pages/roles/StudentPage').then((m) => ({ default: m.StudentPage })))

const PAGE_TO_PATH: Record<UserRole, Record<string, string>> = {
  docente: {
    Inicio: '/docente/inicio',
    'Mi perfil': '/docente/perfil',
    'Mis cursos': '/docente/cursos',
    'Mi horario': '/docente/horario',
    Sílabos: '/docente/silabos',
    'Sesiones de clase': '/docente/sesiones',
    Asistencia: '/docente/asistencia',
    'Evaluaciones y notas': '/docente/evaluaciones',
    Actas: '/docente/actas',
    Reportes: '/docente/reportes',
    Ayuda: '/docente/ayuda',
  },
  director: {
    'Panel directivo': '/director/panel',
    'Carga académica': '/director/carga',
    'Revisión de sílabos': '/director/silabos',
    'Control de actas': '/director/actas',
    'Rendimiento y reportes': '/director/reportes',
  },
  admin: {
    'Resumen institucional': '/admin/resumen',
    'Periodos académicos': '/admin/periodos',
    'Carreras profesionales': '/admin/carreras',
    Asignaturas: '/admin/asignaturas',
    Docentes: '/admin/docentes',
    Estudiantes: '/admin/estudiantes',
    'Matrícula por sección': '/admin/matricula',
    Reportes: '/admin/reportes',
  },
  estudiante: {
    'Mi resumen': '/estudiante/resumen',
    'Mis cursos': '/estudiante/cursos',
    'Mi horario': '/estudiante/horario',
    Sílabos: '/estudiante/silabos',
    'Mis calificaciones': '/estudiante/calificaciones',
    'Mi asistencia': '/estudiante/asistencia',
    'Actividades académicas': '/estudiante/actividades',
  },
}

const DEFAULT_PAGE_BY_ROLE: Record<UserRole, AnyNavPage> = {
  docente: 'Inicio',
  director: 'Panel directivo',
  admin: 'Resumen institucional',
  estudiante: 'Mi resumen',
}

function getDefaultPath(role: UserRole): string {
  return PAGE_TO_PATH[role][DEFAULT_PAGE_BY_ROLE[role]]
}

function resolveActivePage(role: UserRole, pathname: string): AnyNavPage {
  const map = PAGE_TO_PATH[role]
  const normalized = pathname.replace(/\/+$/, '') || '/'
  for (const [page, path] of Object.entries(map)) {
    if (path === normalized) return page as AnyNavPage
  }
  return DEFAULT_PAGE_BY_ROLE[role]
}

function SigadRouter() {
  const { loading, signedIn, role } = useAcademic()
  const location = useLocation()
  const navigate = useNavigate()
  const [preselectedSectionId, setPreselectedSectionId] = useState<string | undefined>(undefined)

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname, signedIn])

  useEffect(() => {
    setPreselectedSectionId(undefined)
  }, [role, signedIn])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#ebf0f6]">
        <LoadingState label="Iniciando SIGAD Docente UNAJ..." />
      </div>
    )
  }

  if (!signedIn) {
    return (
      <>
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-[#f6f8fb]">
              <LoadingState label="Cargando portal de acceso..." />
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </Suspense>
        <ToastContainer />
      </>
    )
  }

  const activePage = resolveActivePage(role, location.pathname)
  const defaultPath = getDefaultPath(role)

  const handleNavigate = (page: AnyNavPage) => {
    const targetPath = PAGE_TO_PATH[role][page] || defaultPath
    if (location.pathname !== targetPath) {
      navigate(targetPath)
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' })
    }
  }

  const handleSelectCourseAndNavigate = (sectionId: string, target: DocenteNavPage = 'Mis cursos') => {
    setPreselectedSectionId(sectionId)
    handleNavigate(target)
  }

  return (
    <>
      <AppShell activePage={activePage} onNavigate={handleNavigate}>
        <Suspense fallback={<LoadingState label="Cargando módulo..." />}>
          <Routes>
            {role === 'docente' && (
              <>
                <Route
                  path="/docente/inicio"
                  element={
                    <DashboardPage
                      onNavigate={handleNavigate}
                      onSelectCourse={handleSelectCourseAndNavigate}
                    />
                  }
                />
                <Route path="/docente/perfil" element={<ProfilePage />} />
                <Route
                  path="/docente/cursos"
                  element={
                    <CoursesPage
                      initialSectionId={preselectedSectionId}
                      onManageNavigate={handleSelectCourseAndNavigate}
                    />
                  }
                />
                <Route path="/docente/horario" element={<SchedulePage />} />
                <Route
                  path="/docente/silabos"
                  element={<SyllabiPage initialSectionId={preselectedSectionId} />}
                />
                <Route
                  path="/docente/sesiones"
                  element={<SessionsPage initialSectionId={preselectedSectionId} />}
                />
                <Route
                  path="/docente/asistencia"
                  element={<AttendancePage initialSectionId={preselectedSectionId} />}
                />
                <Route
                  path="/docente/evaluaciones"
                  element={<GradesPage initialSectionId={preselectedSectionId} />}
                />
                <Route
                  path="/docente/actas"
                  element={<ActsPage initialSectionId={preselectedSectionId} />}
                />
                <Route path="/docente/reportes" element={<ReportsPage />} />
                <Route path="/docente/ayuda" element={<HelpPage />} />
              </>
            )}

            {role === 'director' &&
              (Object.entries(PAGE_TO_PATH.director) as [DirectorNavPage, string][]).map(([page, path]) => (
                <Route key={path} path={path} element={<DirectorPage activePage={page} />} />
              ))}

            {role === 'admin' &&
              (Object.entries(PAGE_TO_PATH.admin) as [AdminNavPage, string][]).map(([page, path]) => (
                <Route key={path} path={path} element={<AdminPage activePage={page} />} />
              ))}

            {role === 'estudiante' &&
              (Object.entries(PAGE_TO_PATH.estudiante) as [StudentNavPage, string][]).map(([page, path]) => (
                <Route
                  key={path}
                  path={path}
                  element={<StudentPage activePage={page} onNavigate={handleNavigate} />}
                />
              ))}

            <Route path="*" element={<Navigate to={defaultPath} replace />} />
          </Routes>
        </Suspense>
      </AppShell>
      <ToastContainer />
    </>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AcademicProvider>
          <SigadRouter />
        </AcademicProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
