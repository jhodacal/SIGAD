import { useEffect, useState } from 'react'
import { AnyNavPage, AppShell } from './components/AppShell'
import { LoadingState } from './components/EmptyState'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ToastContainer } from './components/ToastContainer'
import { AcademicProvider, useAcademic } from './context/AcademicContext'
import { LoginPage } from './pages/LoginPage'
import { ActsPage } from './pages/docente/ActsPage'
import { AttendancePage } from './pages/docente/AttendancePage'
import { CoursesPage } from './pages/docente/CoursesPage'
import { DashboardPage } from './pages/docente/DashboardPage'
import { GradesPage } from './pages/docente/GradesPage'
import { HelpPage } from './pages/docente/HelpPage'
import { ProfilePage } from './pages/docente/ProfilePage'
import { ReportsPage } from './pages/docente/ReportsPage'
import { SchedulePage } from './pages/docente/SchedulePage'
import { SessionsPage } from './pages/docente/SessionsPage'
import { SyllabiPage } from './pages/docente/SyllabiPage'
import { AdminPage } from './pages/roles/AdminPage'
import { DirectorPage } from './pages/roles/DirectorPage'
import { StudentPage } from './pages/roles/StudentPage'
import {
  AdminNavPage,
  DirectorNavPage,
  DocenteNavPage,
  StudentNavPage,
  UserRole,
} from './types/academic'

const DEFAULT_PAGE_BY_ROLE: Record<UserRole, AnyNavPage> = {
  docente: 'Inicio',
  director: 'Panel directivo',
  admin: 'Resumen institucional',
  estudiante: 'Mi resumen',
}

function SigadRouter() {
  const { loading, signedIn, role } = useAcademic()
  const [activePage, setActivePage] = useState<AnyNavPage>(DEFAULT_PAGE_BY_ROLE[role])
  const [preselectedSectionId, setPreselectedSectionId] = useState<string | undefined>(undefined)

  useEffect(() => {
    setActivePage(DEFAULT_PAGE_BY_ROLE[role])
    setPreselectedSectionId(undefined)
  }, [role, signedIn])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f4f7fb]">
        <LoadingState label="Iniciando SIGAD Docente UNAJ..." />
      </div>
    )
  }

  if (!signedIn) {
    return (
      <>
        <LoginPage />
        <ToastContainer />
      </>
    )
  }

  const handleSelectCourseAndNavigate = (sectionId: string, target: DocenteNavPage = 'Mis cursos') => {
    setPreselectedSectionId(sectionId)
    setActivePage(target)
  }

  return (
    <>
      <AppShell activePage={activePage} onNavigate={setActivePage}>
        {role === 'docente' && (
          <>
            {activePage === 'Inicio' && (
              <DashboardPage
                onNavigate={setActivePage}
                onSelectCourse={handleSelectCourseAndNavigate}
              />
            )}
            {activePage === 'Mi perfil' && <ProfilePage />}
            {activePage === 'Mis cursos' && (
              <CoursesPage
                initialSectionId={preselectedSectionId}
                onManageNavigate={handleSelectCourseAndNavigate}
              />
            )}
            {activePage === 'Mi horario' && <SchedulePage />}
            {activePage === 'Sílabos' && <SyllabiPage initialSectionId={preselectedSectionId} />}
            {activePage === 'Sesiones de clase' && (
              <SessionsPage initialSectionId={preselectedSectionId} />
            )}
            {activePage === 'Asistencia' && (
              <AttendancePage initialSectionId={preselectedSectionId} />
            )}
            {activePage === 'Evaluaciones y notas' && (
              <GradesPage initialSectionId={preselectedSectionId} />
            )}
            {activePage === 'Actas' && <ActsPage initialSectionId={preselectedSectionId} />}
            {activePage === 'Reportes' && <ReportsPage />}
            {activePage === 'Ayuda' && <HelpPage />}
          </>
        )}

        {role === 'director' && <DirectorPage activePage={activePage as DirectorNavPage} />}
        {role === 'admin' && <AdminPage activePage={activePage as AdminNavPage} />}
        {role === 'estudiante' && (
          <StudentPage
            activePage={activePage as StudentNavPage}
            onNavigate={setActivePage}
          />
        )}
      </AppShell>
      <ToastContainer />
    </>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AcademicProvider>
        <SigadRouter />
      </AcademicProvider>
    </ErrorBoundary>
  )
}
