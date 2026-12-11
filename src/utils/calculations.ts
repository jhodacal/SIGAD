import {
  AttendanceRecord,
  ClassSession,
  CourseSection,
  EvaluationItem,
  SectionGradeState,
  Subject,
  SyllabusRecord,
} from '../types/academic'

export const SYLLABUS_SECTION_KEYS: {
  key: keyof SyllabusRecord['sections']
  title: string
  placeholder: string
}[] = [
  {
    key: 'generalData',
    title: 'Datos generales',
    placeholder: 'Código, asignatura, escuela profesional, créditos, horas lectivas y docente...',
  },
  {
    key: 'summary',
    title: 'Sumilla',
    placeholder: 'Descripción sintética de la naturaleza, propósito y ejes temáticos de la asignatura...',
  },
  {
    key: 'competencies',
    title: 'Competencias',
    placeholder: 'Competencias generales y específicas del perfil de egreso a las que aporta...',
  },
  {
    key: 'learningOutcomes',
    title: 'Resultados de aprendizaje',
    placeholder: 'Logros observables que el estudiante demostrará al finalizar la asignatura...',
  },
  {
    key: 'didacticUnits',
    title: 'Unidades didácticas',
    placeholder: 'Organización de unidades didácticas, semanas y capacidades por unidad...',
  },
  {
    key: 'contents',
    title: 'Contenidos',
    placeholder: 'Contenidos conceptuales, procedimentales y actitudinales por cada unidad...',
  },
  {
    key: 'teachingStrategies',
    title: 'Estrategias de enseñanza',
    placeholder: 'Metodologías activas, recursos didácticos y estrategias de acompañamiento...',
  },
  {
    key: 'evaluationSystem',
    title: 'Sistema de evaluación',
    placeholder: 'Criterios, instrumentos, pesos porcentuales (suma 100%) y requisitos de aprobación...',
  },
  {
    key: 'bibliography',
    title: 'Bibliografía',
    placeholder: 'Referencias bibliográficas básicas, complementarias y recursos digitales (norma APA/IEEE)...',
  },
]

export function calculateSyllabusProgress(syllabus?: SyllabusRecord): number {
  if (!syllabus || !syllabus.sections) return 0
  const total = SYLLABUS_SECTION_KEYS.length
  const filled = SYLLABUS_SECTION_KEYS.filter(
    ({ key }) => (syllabus.sections[key] || '').trim().length >= 12
  ).length
  return Math.round((filled / total) * 100)
}

export function calculateTeacherWeeklyHours(
  teacherId: string,
  periodCode: string,
  sections: CourseSection[],
  subjects: Subject[]
): number {
  return sections
    .filter((s) => s.teacherId === teacherId && s.periodCode === periodCode)
    .reduce((acc, sec) => {
      const sub = subjects.find((item) => item.id === sec.subjectId)
      return acc + (sub ? sub.weeklyHours : 0)
    }, 0)
}

export function calculateSectionSessionProgress(
  section: CourseSection,
  sessions: ClassSession[]
): { recorded: number; planned: number; pending: number; percent: number } {
  const secSessions = sessions.filter((s) => s.sectionId === section.id && s.status === 'Completada')
  const recorded = secSessions.length
  const planned = section.totalPlannedSessions || 16
  const maxRecordedProgress = secSessions.reduce((max, s) => Math.max(max, s.progressPercent), 0)
  const ratioPercent = Math.min(100, Math.round((recorded / planned) * 100))
  const percent = Math.max(maxRecordedProgress, ratioPercent)
  const pending = Math.max(0, planned - recorded)
  return { recorded, planned, pending, percent }
}

export function calculateStudentAverage(
  studentId: string,
  evaluations: EvaluationItem[],
  gradeState?: SectionGradeState
): {
  average: number | null
  hasMissing: boolean
  isValidWeights: boolean
  totalWeight: number
  status: 'Aprobado' | 'Desaprobado' | 'Pendiente'
} {
  const totalWeight = evaluations.reduce((sum, ev) => sum + Number(ev.weight || 0), 0)
  const isValidWeights = totalWeight === 100
  if (evaluations.length === 0) {
    return { average: null, hasMissing: true, isValidWeights: false, totalWeight: 0, status: 'Pendiente' }
  }

  const studentScores = gradeState?.scores[studentId] || {}
  let hasMissing = false
  let hasAnyScore = false
  let weightedSum = 0

  for (const ev of evaluations) {
    const raw = studentScores[ev.id]
    if (raw === '' || raw === undefined || raw === null || !Number.isFinite(Number(raw))) {
      hasMissing = true
    } else {
      hasAnyScore = true
      const clamped = Math.min(20, Math.max(0, Number(raw)))
      weightedSum += clamped * (ev.weight / 100)
    }
  }

  if (!hasAnyScore) {
    return { average: null, hasMissing: true, isValidWeights, totalWeight, status: 'Pendiente' }
  }

  const average = Number(weightedSum.toFixed(1))
  const status: 'Aprobado' | 'Desaprobado' | 'Pendiente' =
    average >= 11 ? 'Aprobado' : hasMissing ? 'Pendiente' : 'Desaprobado'

  return {
    average,
    hasMissing,
    isValidWeights,
    totalWeight,
    status,
  }
}

export function calculateStudentAttendanceSummary(
  studentId: string,
  sectionId: string,
  records: AttendanceRecord[]
): {
  totalSessions: number
  present: number
  tardy: number
  absent: number
  justified: number
  rate: number
  atRisk: boolean
} {
  const secRecords = records.filter((r) => r.sectionId === sectionId)
  let present = 0
  let tardy = 0
  let absent = 0
  let justified = 0

  for (const rec of secRecords) {
    const entry = rec.entries[studentId]
    if (!entry) continue
    if (entry.status === 'Presente') present++
    else if (entry.status === 'Tardanza') tardy++
    else if (entry.status === 'Falta') absent++
    else if (entry.status === 'Justificado') justified++
  }

  const totalSessions = secRecords.length
  if (totalSessions === 0) {
    return { totalSessions: 0, present: 0, tardy: 0, absent: 0, justified: 0, rate: 100, atRisk: false }
  }

  const attended = present + tardy + justified
  const rate = Math.round((attended / totalSessions) * 100)
  const atRisk = absent >= 2 || rate < 80
  return { totalSessions, present, tardy, absent, justified, rate, atRisk }
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate || isoDate === '—') return '—'
  const date = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(date.getTime())) return isoDate
  return date.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}
