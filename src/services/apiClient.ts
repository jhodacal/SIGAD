import { AcademicDatabase, EvaluationItem } from '../types/academic'

export class ApiUnavailableError extends Error {
  constructor(message = 'Servidor Flask no disponible') {
    super(message)
    this.name = 'ApiUnavailableError'
  }
}

export class ApiBusinessError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiBusinessError'
    this.status = status
  }
}

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'SIGAD-Client',
        ...(options?.headers || {}),
      },
      ...options,
    })
  } catch {
    throw new ApiUnavailableError()
  }

  // Proxy error when Vite runs without Flask backend
  if (response.status === 502 || response.status === 503 || response.status === 504) {
    throw new ApiUnavailableError()
  }

  const contentType = response.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    if (!response.ok) {
      throw new ApiBusinessError(`Error del servidor (${response.status})`, response.status)
    }
    throw new ApiUnavailableError()
  }

  const payload = await response.json()
  if (!response.ok) {
    throw new ApiBusinessError(payload?.error || 'Ocurrió un error al procesar la solicitud.', response.status)
  }
  return payload as T
}

export const apiClient = {
  checkSession: () => requestJson<{ authenticated: boolean; db?: AcademicDatabase }>('/api/auth/me', { cache: 'no-store' }),
  login: (username: string, password: string, remember: boolean) =>
    requestJson<{ user: AcademicDatabase['currentUser']; db: AcademicDatabase }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, remember }),
    }),
  logout: () => requestJson<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    requestJson<{ ok: boolean; message?: string }>('/api/auth/change-password', {
      method: 'PATCH',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),
  requestPasswordRecovery: (email: string) =>
    requestJson<{ ok: boolean; message: string }>('/api/auth/recovery-request', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  bootstrap: () => requestJson<AcademicDatabase>('/api/bootstrap'),

  updateTeacherContact: (teacherId: string, email: string, phone: string) =>
    requestJson<AcademicDatabase>('/api/teacher/contact', {
      method: 'PATCH',
      body: JSON.stringify({ teacherId, email, phone }),
    }),

  createPeriod: (payload: { code: string; name: string; startDate: string; endDate: string; status: string }) =>
    requestJson<AcademicDatabase>('/api/periods', { method: 'POST', body: JSON.stringify(payload) }),
  createCareer: (payload: { name: string; faculty: string }) =>
    requestJson<AcademicDatabase>('/api/careers', { method: 'POST', body: JSON.stringify(payload) }),
  activatePeriod: (id: string) =>
    requestJson<AcademicDatabase>(`/api/periods/${id}/activate`, { method: 'POST' }),
  deletePeriod: (id: string) =>
    requestJson<AcademicDatabase>(`/api/periods/${id}`, { method: 'DELETE' }),

  createSubject: (payload: {
    code: string
    name: string
    school: string
    semester: string
    credits: number
    weeklyHours: number
  }) => requestJson<AcademicDatabase>('/api/subjects', { method: 'POST', body: JSON.stringify(payload) }),
  deleteSubject: (id: string) =>
    requestJson<AcademicDatabase>(`/api/subjects/${id}`, { method: 'DELETE' }),

  createTeacher: (payload: {
    code: string
    fullName: string
    email: string
    school: string
    category: string
    laborCondition: string
    academicDegree: string
    specialty: string
    maxWeeklyHours: number
    password?: string
  }) => requestJson<AcademicDatabase>('/api/teachers', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTeacher: (id: string) =>
    requestJson<AcademicDatabase>(`/api/teachers/${id}`, { method: 'DELETE' }),

  createStudent: (payload: {
    code: string
    fullName: string
    email: string
    school: string
    semester: string
    password?: string
  }) => requestJson<AcademicDatabase>('/api/students', { method: 'POST', body: JSON.stringify(payload) }),
  deleteStudent: (id: string) =>
    requestJson<AcademicDatabase>(`/api/students/${id}`, { method: 'DELETE' }),

  createSection: (payload: {
    periodCode: string
    subjectId: string
    teacherId: string
    section: string
    room: string
    scheduleText: string
    scheduleBlocks?: import('../types/academic').ScheduleBlock[]
    maxCapacity: number
  }) => requestJson<AcademicDatabase>('/api/sections', { method: 'POST', body: JSON.stringify(payload) }),
  assignTeacher: (sectionId: string, teacherId: string) =>
    requestJson<AcademicDatabase>(`/api/sections/${sectionId}/assign-teacher`, {
      method: 'PATCH',
      body: JSON.stringify({ teacherId }),
    }),
  updateSectionSchedule: (sectionId: string, room: string, scheduleBlocks: import('../types/academic').ScheduleBlock[], scheduleText: string) =>
    requestJson<AcademicDatabase>(`/api/sections/${sectionId}/schedule`, {
      method: 'PATCH',
      body: JSON.stringify({ room, scheduleBlocks, scheduleText }),
    }),
  toggleEnrollment: (sectionId: string, studentId: string) =>
    requestJson<AcademicDatabase>(`/api/sections/${sectionId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ studentId }),
    }),

  saveSyllabus: (
    sectionId: string,
    sections: Record<string, string>,
    uploadedFileName?: string,
    submitForReview = false
  ) =>
    requestJson<AcademicDatabase>(`/api/syllabi/${sectionId}`, {
      method: 'PUT',
      body: JSON.stringify({ sections, uploadedFileName, submitForReview }),
    }),
  reviewSyllabus: (syllabusId: string, status: 'Aprobado' | 'Observado', observations?: string) =>
    requestJson<AcademicDatabase>(`/api/syllabi/${syllabusId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, observations }),
    }),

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
  }) => requestJson<AcademicDatabase>('/api/sessions', { method: 'POST', body: JSON.stringify(payload) }),

  saveAttendance: (
    sectionId: string,
    date: string,
    entries: Record<string, { status: string; entryTime: string; observation: string }>,
    isConfirmed: boolean
  ) =>
    requestJson<AcademicDatabase>('/api/attendance', {
      method: 'PUT',
      body: JSON.stringify({ sectionId, date, entries, isConfirmed }),
    }),

  createEvaluation: (payload: {
    sectionId: string
    name: string
    type: string
    unit: string
    scheduledDate: string
    weight: number
  }) => requestJson<AcademicDatabase>('/api/evaluations', { method: 'POST', body: JSON.stringify(payload) }),
  updateEvaluationWeights: (sectionId: string, weights: Record<string, number>) =>
    requestJson<AcademicDatabase>('/api/evaluations/weights', {
      method: 'PUT',
      body: JSON.stringify({ sectionId, weights }),
    }),

  saveGrades: (sectionId: string, scores: Record<string, Record<string, number | ''>>) =>
    requestJson<AcademicDatabase>(`/api/grades/${sectionId}`, {
      method: 'PUT',
      body: JSON.stringify({ scores }),
    }),
  publishGrades: (sectionId: string) =>
    requestJson<AcademicDatabase>(`/api/grades/${sectionId}/publish`, { method: 'POST' }),

  confirmAct: (actId: string) =>
    requestJson<AcademicDatabase>(`/api/acts/${actId}/confirm`, { method: 'POST' }),
  requestActCorrection: (actId: string, note: string) =>
    requestJson<AcademicDatabase>(`/api/acts/${actId}/request-correction`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),
  closeAct: (actId: string) =>
    requestJson<AcademicDatabase>(`/api/acts/${actId}/close`, { method: 'POST' }),
  reviewActByDirector: (actId: string, status: 'Lista para cierre' | 'Observada', note?: string) =>
    requestJson<AcademicDatabase>(`/api/acts/${actId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),

  markNotificationRead: (id: string) =>
    requestJson<AcademicDatabase>(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () =>
    requestJson<AcademicDatabase>('/api/notifications/read-all', { method: 'POST' }),

  submitSupportTicket: (payload: { subject: string; category: string; description: string }) =>
    requestJson<AcademicDatabase>('/api/support', { method: 'POST', body: JSON.stringify(payload) }),

  getSyncVersion: () =>
    requestJson<{ version: string; gradeUpdatedAt: string }>('/api/sync/version'),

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
  ) =>
    requestJson<AcademicDatabase>(`/api/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSession: (sessionId: string) =>
    requestJson<AcademicDatabase>(`/api/sessions/${sessionId}`, { method: 'DELETE' }),

  updateEvaluation: (
    evalId: string,
    payload: {
      name?: string
      type?: EvaluationItem['type']
      unit?: string
      scheduledDate?: string
      weight?: number
    }
  ) =>
    requestJson<AcademicDatabase>(`/api/evaluations/${evalId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteEvaluation: (evalId: string) =>
    requestJson<AcademicDatabase>(`/api/evaluations/${evalId}`, { method: 'DELETE' }),

  uploadSyllabusFile: async (sectionId: string, file: File): Promise<AcademicDatabase> => {
    const form = new FormData()
    form.append('file', file)
    const response = await fetch(`/api/syllabi/${encodeURIComponent(sectionId)}/upload`, {
      method: 'POST',
      credentials: 'include',
      body: form,
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      throw new ApiBusinessError(payload?.error || `Error HTTP ${response.status}`, response.status)
    }
    return payload as AcademicDatabase
  },

  updateSubject: (
    subjectId: string,
    payload: { name?: string; school?: string; semester?: string; credits?: number; weeklyHours?: number }
  ) =>
    requestJson<AcademicDatabase>(`/api/subjects/${subjectId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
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
  ) =>
    requestJson<AcademicDatabase>(`/api/teachers/${teacherId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateStudent: (
    studentId: string,
    payload: { fullName?: string; email?: string; school?: string; semester?: string }
  ) =>
    requestJson<AcademicDatabase>(`/api/students/${studentId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteCareer: (careerName: string) =>
    requestJson<AcademicDatabase>(`/api/careers/${encodeURIComponent(careerName)}`, { method: 'DELETE' }),

  getReportPreview: (params: {
    type: string
    period: string
    sectionId?: string
    school?: string
    dateFrom?: string
    dateTo?: string
    teacherId?: string
  }) => {
    const qs = new URLSearchParams()
    qs.set('type', params.type)
    qs.set('period', params.period)
    if (params.sectionId) qs.set('sectionId', params.sectionId)
    if (params.school) qs.set('school', params.school)
    if (params.dateFrom) qs.set('dateFrom', params.dateFrom)
    if (params.dateTo) qs.set('dateTo', params.dateTo)
    if (params.teacherId) qs.set('teacherId', params.teacherId)
    return requestJson<{ title: string; headers: string[]; rows: (string | number)[][] }>(
      `/api/reports/preview?${qs.toString()}`
    )
  },

  getStudentBoletaPdfUrl: (period: string) => {
    const qs = new URLSearchParams()
    if (period) qs.set('period', period)
    return `/api/student/boleta/pdf?${qs.toString()}`
  },
}
