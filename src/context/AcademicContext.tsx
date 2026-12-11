import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { initialDatabase } from '../data/seedData'
import { academicService } from '../services/academicService'
import { ApiBusinessError, ApiUnavailableError, apiClient } from '../services/apiClient'
import { currentPeriodCode } from '../utils/dateTime'
import {
  AcademicDatabase,
  AcademicPeriod,
  AttendanceEntry,
  EvaluationItem,
  Student,
  ScheduleBlock,
  Subject,
  SyllabusSectionsData,
  TeacherProfile,
  ToastMessage,
  UserRole,
} from '../types/academic'

export const IS_DEMO_MODE = Boolean(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true')

export const DEMO_ACCOUNTS: Record<
  UserRole,
  { label: string; username: string; email: string; password: string; name: string }
> = {
  docente: {
    label: 'Docente',
    username: 'DOC-00125',
    email: 'carlos.quispe@unaj.edu.pe',
    password: 'Docente2026!',
    name: 'Dr. Carlos Quispe Mamani',
  },
  director: {
    label: 'Director / Jefe Dpto.',
    username: 'DIR-00041',
    email: 'director.sistemas@unaj.edu.pe',
    password: 'Director2026!',
    name: 'Dr. Héctor Mamani Vilca',
  },
  admin: {
    label: 'Administrador',
    username: 'ADM-00012',
    email: 'admin.sigad@unaj.edu.pe',
    password: 'Admin2026!',
    name: 'Ing. Sofía Condori Apaza',
  },
  estudiante: {
    label: 'Estudiante (consulta)',
    username: 'EST-23014',
    email: 'ana.flores@est.unaj.edu.pe',
    password: 'Estudiante2026!',
    name: 'Flores Condori, Ana Lucía',
  },
}

interface AcademicContextValue {
  db: AcademicDatabase
  loading: boolean
  backendConnected: boolean
  signedIn: boolean
  role: UserRole
  currentTeacher: TeacherProfile
  currentStudent: Student
  toasts: ToastMessage[]
  notify: (message: string, type?: ToastMessage['type']) => void
  dismissToast: (id: string) => void
  refreshDatabase: (expectedRole?: UserRole) => Promise<boolean>
  login: (username: string, password: string, remember?: boolean) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>
  requestPasswordRecovery: (email: string) => Promise<{ ok: boolean; message?: string; error?: string }>
  switchDemoRole: (role: UserRole) => Promise<void>
  updateTeacherContact: (email: string, phone: string) => Promise<boolean>
  createPeriod: (payload: Omit<AcademicPeriod, 'id'>) => Promise<boolean>
  createCareer: (payload: { name: string; faculty: string }) => Promise<boolean>
  activatePeriod: (id: string) => Promise<boolean>
  deletePeriod: (id: string) => Promise<boolean>
  createSubject: (payload: {
    code: string
    name: string
    school: string
    semester: string
    credits: number
    weeklyHours: number
  }) => Promise<boolean>
  deleteSubject: (id: string) => Promise<boolean>
  createTeacher: (payload: {
    code: string
    fullName: string
    email: string
    school: string
    category: TeacherProfile['category']
    laborCondition: TeacherProfile['laborCondition']
    academicDegree: string
    specialty: string
    maxWeeklyHours: number
    password?: string
  }) => Promise<boolean>
  deleteTeacher: (id: string) => Promise<boolean>
  createStudent: (payload: {
    code: string
    fullName: string
    email: string
    school: string
    semester: string
    password?: string
  }) => Promise<boolean>
  deleteStudent: (id: string) => Promise<boolean>
  createSection: (payload: {
    periodCode: string
    subjectId: string
    teacherId: string
    section: string
    room: string
    scheduleText: string
    scheduleBlocks?: ScheduleBlock[]
    maxCapacity: number
  }) => Promise<{ ok: boolean; error?: string }>
  assignTeacher: (sectionId: string, teacherId: string) => Promise<{ ok: boolean; error?: string }>
  updateSectionSchedule: (sectionId: string, room: string, scheduleBlocks: ScheduleBlock[]) => Promise<{ ok: boolean; error?: string }>
  toggleEnrollment: (sectionId: string, studentId: string) => Promise<boolean>
  saveSyllabus: (
    sectionId: string,
    sections: SyllabusSectionsData,
    uploadedFileName?: string,
    submitForReview?: boolean
  ) => Promise<boolean>
  uploadSyllabusFile: (sectionId: string, file: File) => Promise<boolean>
  reviewSyllabus: (syllabusId: string, status: 'Aprobado' | 'Observado', observations?: string) => Promise<boolean>
  createSession: (payload: {
    sectionId: string
    date: string
    unit: string
    topic: string
    activities: string
    strategy: string
    evidence: string
    progressPercent: number
    observations: string
  }) => Promise<boolean>
  updateSession: (
    sessionId: string,
    payload: {
      date?: string
      unit?: string
      topic?: string
      activities?: string
      strategy?: string
      evidence?: string
      progressPercent?: number
      observations?: string
    }
  ) => Promise<boolean>
  deleteSession: (sessionId: string) => Promise<boolean>
  saveAttendance: (
    sectionId: string,
    date: string,
    entries: Record<string, AttendanceEntry>,
    isConfirmed: boolean
  ) => Promise<boolean>
  createEvaluation: (payload: {
    sectionId: string
    name: string
    type: EvaluationItem['type']
    unit: string
    scheduledDate: string
    weight: number
  }) => Promise<boolean>
  updateEvaluation: (
    evalId: string,
    payload: {
      name?: string
      type?: EvaluationItem['type']
      unit?: string
      scheduledDate?: string
      weight?: number
    }
  ) => Promise<boolean>
  deleteEvaluation: (evalId: string) => Promise<boolean>
  updateSubject: (
    subjectId: string,
    payload: { name?: string; school?: string; semester?: string; credits?: number; weeklyHours?: number }
  ) => Promise<boolean>
  updateTeacher: (
    teacherId: string,
    payload: {
      fullName?: string
      email?: string
      school?: string
      category?: string
      laborCondition?: string
      academicDegree?: string
      specialty?: string
      maxWeeklyHours?: number
    }
  ) => Promise<boolean>
  updateStudent: (
    studentId: string,
    payload: { fullName?: string; email?: string; school?: string; semester?: string }
  ) => Promise<boolean>
  deleteCareer: (careerName: string) => Promise<boolean>
  updateEvaluationWeights: (sectionId: string, weights: Record<string, number>) => Promise<boolean>
  saveGrades: (sectionId: string, scores: Record<string, Record<string, number | ''>>) => Promise<boolean>
  publishGrades: (sectionId: string) => Promise<boolean>
  confirmAct: (actId: string) => Promise<boolean>
  requestActCorrection: (actId: string, note: string) => Promise<boolean>
  closeAct: (actId: string) => Promise<boolean>
  reviewActByDirector: (actId: string, status: 'Lista para cierre' | 'Observada', note?: string) => Promise<boolean>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: () => Promise<void>
  submitSupportTicket: (subject: string, category: string, description: string) => Promise<boolean>
}

const AcademicContext = createContext<AcademicContextValue | null>(null)

export function AcademicProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<AcademicDatabase>(initialDatabase)
  const [loading, setLoading] = useState(true)
  const [backendConnected, setBackendConnected] = useState(true)
  const [signedIn, setSignedIn] = useState(false)
  const [role, setRole] = useState<UserRole>('docente')
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const notify = useCallback((message: string, type: ToastMessage['type'] = 'success') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setToasts((prev) => [...prev, { id, message, type }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 3800)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  useEffect(() => {
    let active = true
    async function init() {
      try {
        const res = await apiClient.checkSession()
        if (!active) return
        setBackendConnected(true)
        if (res.authenticated && res.db) {
          setDb(res.db)
          setRole(res.db.currentUser?.role || 'docente')
          setSignedIn(true)
        }
      } catch (err) {
        if (!active) return
        if (err instanceof ApiUnavailableError) {
          setBackendConnected(false)
          if (IS_DEMO_MODE) {
            const localDb = await academicService.loadDatabase()
            const localSession = academicService.loadSession()
            setDb(localDb)
            if (localSession?.signedIn) {
              setRole(localSession.role)
              setSignedIn(true)
            }
          }
        }
      } finally {
        if (active) setLoading(false)
      }
    }
    init()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const refreshPeriodByDate = () => {
      setDb((prev) => {
        const periodCode = currentPeriodCode(prev.periods, prev.activePeriodCode)
        return periodCode === prev.activePeriodCode ? prev : { ...prev, activePeriodCode: periodCode }
      })
    }
    const timer = window.setInterval(refreshPeriodByDate, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  const syncLocal = useCallback((nextDb: AcademicDatabase) => {
    setDb(nextDb)
    academicService.saveDatabase(nextDb)
  }, [])

  const refreshAuthenticatedRole = useCallback(async () => {
    try {
      const session = await apiClient.checkSession()
      const currentRole = session.db?.currentUser?.role
      if (session.authenticated && session.db && currentRole) {
        setDb(session.db)
        setRole(currentRole)
        setBackendConnected(true)
        return currentRole
      }
    } catch {
      // Leave the current state unchanged if the server cannot inspect the session.
    }
    return null
  }, [])

  const refreshDatabase = useCallback(async (expectedRole?: UserRole) => {
    try {
      const session = await apiClient.checkSession()
      const currentRole = session.db?.currentUser?.role
      if (!session.authenticated || !session.db || !currentRole) return false
      if (expectedRole && currentRole !== expectedRole) return false

      setDb(session.db)
      setRole(currentRole)
      setBackendConnected(true)
      return true
    } catch (err) {
      if (err instanceof ApiUnavailableError) setBackendConnected(false)
      return false
    }
  }, [])

  const runMutation = useCallback(
    async (
      apiCall: () => Promise<AcademicDatabase>,
      localFallback?: (prev: AcademicDatabase) => AcademicDatabase,
      successMsg?: string
    ): Promise<boolean> => {
      try {
        const nextDb = await apiCall()
        setBackendConnected(true)
        setDb(nextDb)
        if (successMsg) notify(successMsg, 'success')
        return true
      } catch (err) {
        if (err instanceof ApiBusinessError) {
          if (err.status === 403) {
            const actualRole = await refreshAuthenticatedRole()
            notify(actualRole
              ? `El servidor reconoce esta sesión como “${actualRole}”. Se sincronizó el perfil activo. ${err.message}`
              : err.message, 'error')
          } else {
            notify(err.message, 'error')
          }
          return false
        }
        if (err instanceof ApiUnavailableError && localFallback && IS_DEMO_MODE) {
          setBackendConnected(false)
          const next = localFallback(db)
          syncLocal(next)
          if (successMsg) notify(successMsg, 'success')
          return true
        }
        if (err instanceof ApiUnavailableError) {
          setBackendConnected(false)
          notify('No se pudo conectar con el servidor institucional. Intenta nuevamente.', 'error')
          return false
        }
        notify('No se pudo completar la operación.', 'error')
        return false
      }
    },
    [db, notify, refreshAuthenticatedRole, syncLocal]
  )

  const login = useCallback(
    async (username: string, password: string, remember = false) => {
      try {
        const res = await apiClient.login(username, password, remember)
        setBackendConnected(true)
        setDb(res.db)
        setRole(res.user?.role || 'docente')
        setSignedIn(true)
        notify(`Bienvenido(a), ${res.user?.fullName || 'Usuario SIGAD'}`, 'success')
        return { ok: true }
      } catch (err) {
        if (err instanceof ApiBusinessError) {
          return { ok: false, error: err.message }
        }
        if (err instanceof ApiUnavailableError) {
          setBackendConnected(false)
          if (!IS_DEMO_MODE) {
            return {
              ok: false,
              error: 'El servidor institucional no está disponible en este momento. Intenta nuevamente.',
            }
          }
          const lower = username.trim().toLowerCase()
          const matchedRole = (Object.keys(DEMO_ACCOUNTS) as UserRole[]).find(
            (r) =>
              DEMO_ACCOUNTS[r].email.toLowerCase() === lower ||
              DEMO_ACCOUNTS[r].username.toLowerCase() === lower
          )
          if (!matchedRole || DEMO_ACCOUNTS[matchedRole].password !== password) {
            return {
              ok: false,
              error: 'Credenciales incorrectas o servidor no disponible.',
            }
          }
          const localDb = await academicService.loadDatabase()
          setDb(localDb)
          setRole(matchedRole)
          setSignedIn(true)
          academicService.saveSession({ signedIn: true, role: matchedRole, username, remember })
          notify('Sesión iniciada en modo demostración local', 'info')
          return { ok: true }
        }
        return { ok: false, error: 'Error inesperado al iniciar sesión.' }
      }
    },
    [notify]
  )

  const logout = useCallback(async () => {
    try {
      await apiClient.logout()
    } catch {
      // Ignore network errors during logout
    }
    academicService.saveSession(null)
    setSignedIn(false)
    setRole('docente')
  }, [])

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      try {
        const res = await apiClient.changePassword(currentPassword, newPassword)
        notify(res.message || 'Contraseña actualizada correctamente.', 'success')
        return { ok: true }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.'
        return { ok: false, error: msg }
      }
    },
    [notify]
  )

  const requestPasswordRecovery = useCallback(async (email: string) => {
    try {
      const res = await apiClient.requestPasswordRecovery(email)
      return { ok: true, message: res.message }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo registrar la solicitud de recuperación.'
      return { ok: false, error: msg }
    }
  }, [])

  const switchDemoRole = useCallback(
    async (targetRole: UserRole) => {
      if (!IS_DEMO_MODE) return
      const account = DEMO_ACCOUNTS[targetRole]
      await login(account.email, account.password, false)
    },
    [login]
  )

  const currentTeacher = useMemo(() => {
    const email = db.currentUser?.email?.toLowerCase()
    return db.teachers.find((t) => t.email.toLowerCase() === email) || db.teachers[0] || initialDatabase.teachers[0]
  }, [db.currentUser, db.teachers])

  const currentStudent = useMemo(() => {
    const email = db.currentUser?.email?.toLowerCase()
    return db.students.find((s) => s.email.toLowerCase() === email) || db.students[0] || initialDatabase.students[0]
  }, [db.currentUser, db.students])

  const value: AcademicContextValue = {
    db,
    loading,
    backendConnected,
    signedIn,
    role,
    currentTeacher,
    currentStudent,
    toasts,
    notify,
    dismissToast,
    refreshDatabase,
    login,
    logout,
    changePassword,
    requestPasswordRecovery,
    switchDemoRole,
    updateTeacherContact: (email, phone) =>
      runMutation(
        () => apiClient.updateTeacherContact(currentTeacher.id, email, phone),
        (prev) => ({
          ...prev,
          teachers: prev.teachers.map((t) => (t.id === currentTeacher.id ? { ...t, email, phone } : t)),
        }),
        'Datos de contacto actualizados correctamente'
      ),
    createCareer: (payload) =>
      runMutation(() => apiClient.createCareer(payload), undefined, `Carrera ${payload.name} registrada`),
    createPeriod: (payload) =>
      runMutation(() => apiClient.createPeriod(payload), undefined, `Periodo ${payload.code} registrado`),
    activatePeriod: (id) =>
      runMutation(() => apiClient.activatePeriod(id), undefined, 'Periodo académico activado'),
    deletePeriod: (id) =>
      runMutation(() => apiClient.deletePeriod(id), undefined, 'Periodo dado de baja lógicamente'),
    createSubject: (payload) =>
      runMutation(() => apiClient.createSubject(payload), undefined, `Asignatura ${payload.name} registrada`),
    deleteSubject: (id) =>
      runMutation(() => apiClient.deleteSubject(id), undefined, 'Asignatura dada de baja lógicamente'),
    createTeacher: (payload) =>
      runMutation(() => apiClient.createTeacher(payload), undefined, `Docente ${payload.fullName} registrado`),
    deleteTeacher: (id) =>
      runMutation(() => apiClient.deleteTeacher(id), undefined, 'Docente dado de baja lógicamente'),
    createStudent: (payload) =>
      runMutation(() => apiClient.createStudent(payload), undefined, `Estudiante ${payload.fullName} registrado`),
    deleteStudent: (id) =>
      runMutation(() => apiClient.deleteStudent(id), undefined, 'Estudiante dado de baja lógicamente'),
    createSection: async (payload) => {
      try {
        const nextDb = await apiClient.createSection(payload)
        setDb(nextDb)
        notify('Sección creada y asignada correctamente', 'success')
        return { ok: true }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al crear sección.'
        const actualRole = err instanceof ApiBusinessError && err.status === 403 ? await refreshAuthenticatedRole() : null
        notify(actualRole ? `${msg} El servidor reconoce el perfil “${actualRole}”.` : msg, 'error')
        return { ok: false, error: msg }
      }
    },
    assignTeacher: async (sectionId, teacherId) => {
      try {
        const nextDb = await apiClient.assignTeacher(sectionId, teacherId)
        setDb(nextDb)
        notify('Carga académica asignada respetando horas máximas', 'success')
        return { ok: true }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al asignar carga.'
        const actualRole = err instanceof ApiBusinessError && err.status === 403 ? await refreshAuthenticatedRole() : null
        notify(actualRole ? `${msg} El servidor reconoce el perfil “${actualRole}”.` : msg, 'error')
        return { ok: false, error: msg }
      }
    },
    updateSectionSchedule: async (sectionId, room, scheduleBlocks) => {
      try {
        const formatTime = (hours: number) => {
          const minutes = Math.round(hours * 60)
          return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
        }
        const scheduleText = scheduleBlocks.map((block) => `${block.dayName} ${formatTime(block.startHour)}–${formatTime(block.startHour + block.durationHours)} · ${block.type}`).join(' / ')
        const nextDb = await apiClient.updateSectionSchedule(sectionId, room, scheduleBlocks, scheduleText)
        setDb(nextDb)
        notify('Horario actualizado correctamente', 'success')
        return { ok: true }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al actualizar el horario.'
        const actualRole = err instanceof ApiBusinessError && err.status === 403 ? await refreshAuthenticatedRole() : null
        notify(actualRole ? `${msg} El servidor reconoce el perfil “${actualRole}”.` : msg, 'error')
        return { ok: false, error: msg }
      }
    },
    toggleEnrollment: (sectionId, studentId) =>
      runMutation(() => apiClient.toggleEnrollment(sectionId, studentId), undefined, 'Matrícula de sección actualizada'),
    saveSyllabus: (sectionId, sections, uploadedFileName, submitForReview = false) =>
      runMutation(
        () => apiClient.saveSyllabus(sectionId, sections as unknown as Record<string, string>, uploadedFileName, submitForReview),
        undefined,
        submitForReview ? 'Sílabo enviado a revisión' : 'Sílabo guardado correctamente'
      ),
    reviewSyllabus: (syllabusId, status, observations) =>
      runMutation(
        () => apiClient.reviewSyllabus(syllabusId, status, observations),
        undefined,
        `Sílabo marcado como ${status}`
      ),
    createSession: (payload) =>
      runMutation(() => apiClient.createSession(payload), undefined, 'Sesión de clase registrada correctamente'),
    saveAttendance: (sectionId, date, entries, isConfirmed) =>
      runMutation(
        () => apiClient.saveAttendance(sectionId, date, entries, isConfirmed),
        undefined,
        isConfirmed ? 'Asistencia guardada correctamente' : 'Asistencia guardada como borrador'
      ),
    createEvaluation: (payload) =>
      runMutation(() => apiClient.createEvaluation(payload), undefined, 'Actividad de evaluación programada'),
    updateEvaluationWeights: (sectionId, weights) =>
      runMutation(() => apiClient.updateEvaluationWeights(sectionId, weights), undefined, 'Ponderaciones actualizadas'),
    saveGrades: (sectionId, scores) =>
      runMutation(() => apiClient.saveGrades(sectionId, scores), undefined, 'Calificaciones guardadas en borrador'),
    publishGrades: (sectionId) =>
      runMutation(() => apiClient.publishGrades(sectionId), undefined, 'Calificaciones publicadas correctamente'),
    confirmAct: (actId) =>
      runMutation(() => apiClient.confirmAct(actId), undefined, 'Acta validada y lista para cierre'),
    requestActCorrection: (actId, note) =>
      runMutation(() => apiClient.requestActCorrection(actId, note), undefined, 'Solicitud de corrección registrada'),
    closeAct: (actId) =>
      runMutation(() => apiClient.closeAct(actId), undefined, 'Acta cerrada correctamente'),
    reviewActByDirector: (actId, status, note) =>
      runMutation(() => apiClient.reviewActByDirector(actId, status, note), undefined, `Acta actualizada a: ${status}`),
    markNotificationRead: async (id) => {
      await runMutation(() => apiClient.markNotificationRead(id))
    },
    markAllNotificationsRead: async () => {
      await runMutation(() => apiClient.markAllNotificationsRead(), undefined, 'Notificaciones marcadas como leídas')
    },
    submitSupportTicket: (subject, category, description) =>
      runMutation(() => apiClient.submitSupportTicket({ subject, category, description }), undefined, 'Reporte enviado a soporte académico UNAJ'),
    uploadSyllabusFile: (sectionId, file) =>
      runMutation(() => apiClient.uploadSyllabusFile(sectionId, file), undefined, `Archivo "${file.name}" subido correctamente`),
    updateSession: (sessionId, payload) =>
      runMutation(() => apiClient.updateSession(sessionId, payload), undefined, 'Sesión de clase actualizada'),
    deleteSession: (sessionId) =>
      runMutation(() => apiClient.deleteSession(sessionId), undefined, 'Sesión de clase dada de baja'),
    updateEvaluation: (evalId, payload) =>
      runMutation(() => apiClient.updateEvaluation(evalId, payload), undefined, 'Evaluación actualizada'),
    deleteEvaluation: (evalId) =>
      runMutation(() => apiClient.deleteEvaluation(evalId), undefined, 'Evaluación eliminada'),
    updateSubject: (subjectId, payload) =>
      runMutation(() => apiClient.updateSubject(subjectId, payload), undefined, 'Asignatura actualizada'),
    updateTeacher: (teacherId, payload) =>
      runMutation(() => apiClient.updateTeacher(teacherId, payload), undefined, 'Docente actualizado'),
    updateStudent: (studentId, payload) =>
      runMutation(() => apiClient.updateStudent(studentId, payload), undefined, 'Estudiante actualizado'),
    deleteCareer: (careerName) =>
      runMutation(() => apiClient.deleteCareer(careerName), undefined, 'Carrera dada de baja'),
  }

  return <AcademicContext.Provider value={value}>{children}</AcademicContext.Provider>
}

export function useAcademic() {
  const ctx = useContext(AcademicContext)
  if (!ctx) throw new Error('useAcademic debe usarse dentro de AcademicProvider')
  return ctx
}
