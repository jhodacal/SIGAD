export type UserRole = 'docente' | 'admin' | 'director' | 'estudiante'

export type DocenteNavPage =
  | 'Inicio'
  | 'Mi perfil'
  | 'Mis cursos'
  | 'Mi horario'
  | 'Sílabos'
  | 'Sesiones de clase'
  | 'Asistencia'
  | 'Evaluaciones y notas'
  | 'Actas'
  | 'Reportes'
  | 'Ayuda'

export type AdminNavPage =
  | 'Resumen institucional'
  | 'Periodos académicos'
  | 'Carreras profesionales'
  | 'Asignaturas'
  | 'Docentes'
  | 'Estudiantes'
  | 'Matrícula por sección'
  | 'Reportes'

export type DirectorNavPage =
  | 'Panel directivo'
  | 'Carga académica'
  | 'Revisión de sílabos'
  | 'Control de actas'
  | 'Rendimiento y reportes'

export type StudentNavPage =
  | 'Mi resumen'
  | 'Mis cursos'
  | 'Mi horario'
  | 'Sílabos'
  | 'Mis calificaciones'
  | 'Mi asistencia'
  | 'Actividades académicas'

export type CourseColor = 'blue' | 'sky' | 'indigo' | 'teal'

export interface AcademicPeriod {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  status: 'Activo' | 'Cerrado' | 'Planificado'
}

export interface Subject {
  id: string
  code: string
  name: string
  school: string
  faculty: string
  semester: string
  credits: number
  weeklyHours: number
  theoryHours: number
  practiceHours: number
  status: 'Activo' | 'Inactivo'
}

export interface TeacherProfile {
  id: string
  code: string
  fullName: string
  shortName: string
  email: string
  phone: string
  school: string
  faculty: string
  category: 'Principal' | 'Asociado' | 'Auxiliar' | 'Contratado'
  laborCondition: 'Nombrado' | 'Contratado'
  academicDegree: string
  specialty: string
  maxWeeklyHours: number
  accountStatus: 'Activa' | 'Suspendida'
}

export interface Student {
  id: string
  code: string
  fullName: string
  email: string
  school: string
  semester: string
  status: 'Activo' | 'Retirado'
}

export interface ScheduleBlock {
  dayIndex: number // 0 = Lunes .. 5 = Sábado
  dayName: string
  startHour: number // decimal hour; 8.5 = 08:30
  durationHours: number
  room: string
  type: 'Teoría' | 'Práctica' | 'Laboratorio'
}

export interface CourseSection {
  id: string
  periodCode: string
  subjectId: string
  teacherId: string
  section: string
  room: string
  scheduleText: string
  scheduleBlocks: ScheduleBlock[]
  maxCapacity: number
  enrolledStudentIds: string[]
  status: 'En curso' | 'Finalizado'
  color: CourseColor
  totalPlannedSessions: number
  reprogrammedNote?: string
}

export interface SyllabusSectionsData {
  generalData: string
  summary: string
  competencies: string
  learningOutcomes: string
  didacticUnits: string
  contents: string
  teachingStrategies: string
  evaluationSystem: string
  bibliography: string
}

export type SyllabusStatus = 'Borrador' | 'Pendiente de revisión' | 'Observado' | 'Aprobado'

export interface SyllabusRecord {
  id: string
  sectionId: string
  periodCode: string
  status: SyllabusStatus
  updatedAt: string
  lastModifiedLabel: string
  uploadedFileName?: string
  hasUploadedFile?: boolean
  observations?: string
  sections: SyllabusSectionsData
}

export interface ClassSession {
  id: string
  sectionId: string
  sessionNumber: number
  date: string
  unit: string
  topic: string
  activities: string
  strategy: string
  evidence: string
  progressPercent: number
  observations: string
  status: 'Completada' | 'Pendiente'
}

export type AttendanceStatus = 'Presente' | 'Tardanza' | 'Falta' | 'Justificado'

export interface AttendanceEntry {
  status: AttendanceStatus
  entryTime: string
  observation: string
}

export interface AttendanceRecord {
  id: string
  sectionId: string
  date: string
  savedAt: string
  isConfirmed: boolean
  entries: Record<string, AttendanceEntry>
}

export type AcademicActivityType = 'Práctica' | 'Trabajo' | 'Examen'

export interface EvaluationItem {
  id: string
  sectionId: string
  name: string
  type: AcademicActivityType
  unit: string
  scheduledDate: string
  weight: number
  status: 'Programada' | 'En evaluación' | 'Calificada'
}

export interface SectionGradeState {
  sectionId: string
  published: boolean
  publishedAt?: string
  scores: Record<string, Record<string, number | ''>> // studentId -> evalId -> grade (0-20)
}

export type ActStatus = 'Pendiente de revisión' | 'Observada' | 'Lista para cierre' | 'Cerrada'

export interface ActRecord {
  id: string
  sectionId: string
  periodCode: string
  generatedDate: string
  status: ActStatus
  observationNote?: string
  signedBy?: string
  signedAt?: string
  verificationCode?: string
}

export interface AppNotification {
  id: string
  text: string
  detail: string
  time: string
  kind: 'warning' | 'info' | 'error' | 'success'
  read: boolean
  targetPage?: DocenteNavPage
}

export interface SupportTicket {
  id: string
  subject: string
  category: string
  description: string
  createdAt: string
}

export interface AuditLogItem {
  id: string
  actorName: string
  actorRole: string
  action: string
  entityType: string
  entityId: string
  detail: string
  createdAt: string
}

export interface CurrentUser {
  id: string
  username: string
  email: string
  role: UserRole
  fullName: string
}

export interface ToastMessage {
  id: string
  message: string
  type: 'success' | 'error' | 'warning' | 'info'
}

export interface AcademicDatabase {
  activePeriodCode: string
  periods: AcademicPeriod[]
  careers: string[]
  subjects: Subject[]
  teachers: TeacherProfile[]
  students: Student[]
  sections: CourseSection[]
  syllabi: SyllabusRecord[]
  sessions: ClassSession[]
  attendanceRecords: AttendanceRecord[]
  evaluations: EvaluationItem[]
  gradeStates: Record<string, SectionGradeState>
  acts: ActRecord[]
  notifications: AppNotification[]
  supportTickets: SupportTicket[]
  auditLogs?: AuditLogItem[]
  currentUser?: CurrentUser | null
}
