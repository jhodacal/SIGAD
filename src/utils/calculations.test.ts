import { describe, expect, it } from 'vitest'
import {
  calculateStudentAttendanceSummary,
  calculateStudentAverage,
  calculateSyllabusProgress,
  calculateTeacherWeeklyHours,
  formatShortDate,
} from './calculations'
import { AttendanceRecord, CourseSection, EvaluationItem, SectionGradeState, Subject, SyllabusRecord } from '../types/academic'

describe('calculations', () => {
  it('divides syllabus progress by all 9 institutional sections even with partial keys', () => {
    const partialSyllabus: SyllabusRecord = {
      id: 'syl-1',
      sectionId: 'sec-1',
      periodCode: '2026-II',
      status: 'Borrador',
      updatedAt: '2026-09-01',
      lastModifiedLabel: 'Hoy',
      sections: {
        generalData: 'Programación I · Ingeniería de Sistemas UNAJ',
      } as SyllabusRecord['sections'],
    }
    expect(calculateSyllabusProgress(partialSyllabus)).toBe(11)
    expect(calculateSyllabusProgress(undefined)).toBe(0)
  })

  it('returns null average and Pendiente when all scores are cleared to empty string', () => {
    const evals: EvaluationItem[] = [
      { id: 'e1', sectionId: 'sec-1', name: 'PC1', type: 'Práctica', unit: 'U1', scheduledDate: '2026-09-10', weight: 50, status: 'Calificada' },
      { id: 'e2', sectionId: 'sec-1', name: 'EP', type: 'Examen', unit: 'U2', scheduledDate: '2026-10-10', weight: 50, status: 'Calificada' },
    ]
    const gradeState: SectionGradeState = {
      sectionId: 'sec-1',
      published: false,
      scores: { 'est-1': { e1: '', e2: '' } },
    }
    const res = calculateStudentAverage('est-1', evals, gradeState)
    expect(res.average).toBeNull()
    expect(res.status).toBe('Pendiente')
    expect(res.hasMissing).toBe(true)
  })

  it('computes weighted average accurately and keeps Pendiente when an evaluation is missing', () => {
    const evals: EvaluationItem[] = [
      { id: 'e1', sectionId: 'sec-1', name: 'PC1', type: 'Práctica', unit: 'U1', scheduledDate: '2026-09-10', weight: 40, status: 'Calificada' },
      { id: 'e2', sectionId: 'sec-1', name: 'EP', type: 'Examen', unit: 'U2', scheduledDate: '2026-10-10', weight: 60, status: 'Calificada' },
    ]
    const partialState: SectionGradeState = {
      sectionId: 'sec-1',
      published: true,
      scores: { 'est-1': { e1: 15 } },
    }
    const partialRes = calculateStudentAverage('est-1', evals, partialState)
    expect(partialRes.average).toBe(6.0)
    expect(partialRes.status).toBe('Pendiente')

    const fullState: SectionGradeState = {
      sectionId: 'sec-1',
      published: true,
      scores: { 'est-1': { e1: 15, e2: 14 } },
    }
    const fullRes = calculateStudentAverage('est-1', evals, fullState)
    expect(fullRes.average).toBe(14.4)
    expect(fullRes.status).toBe('Aprobado')

    const failState: SectionGradeState = {
      sectionId: 'sec-1',
      published: true,
      scores: { 'est-1': { e1: 8, e2: 9 } },
    }
    const failRes = calculateStudentAverage('est-1', evals, failState)
    expect(failRes.average).toBe(8.6)
    expect(failRes.status).toBe('Desaprobado')
  })

  it('calculates teacher weekly hours for the active period only', () => {
    const subjects: Subject[] = [
      { id: 's1', code: 'IS-101', name: 'Algoritmos', school: 'Sistemas', faculty: 'Ing', semester: 'I', credits: 4, weeklyHours: 6, theoryHours: 2, practiceHours: 4, status: 'Activo' },
      { id: 's2', code: 'IS-102', name: 'Cálculo', school: 'Sistemas', faculty: 'Ing', semester: 'I', credits: 4, weeklyHours: 5, theoryHours: 3, practiceHours: 2, status: 'Activo' },
    ]
    const sections: CourseSection[] = [
      { id: 'sec1', subjectId: 's1', teacherId: 'doc-1', periodCode: '2026-II', section: 'A', room: '101', scheduleText: '', scheduleBlocks: [], enrolledStudentIds: [], maxCapacity: 35, status: 'En curso', color: 'blue', totalPlannedSessions: 16 },
      { id: 'sec2', subjectId: 's2', teacherId: 'doc-1', periodCode: '2026-I', section: 'A', room: '102', scheduleText: '', scheduleBlocks: [], enrolledStudentIds: [], maxCapacity: 35, status: 'Finalizado', color: 'sky', totalPlannedSessions: 16 },
    ]
    expect(calculateTeacherWeeklyHours('doc-1', '2026-II', sections, subjects)).toBe(6)
  })

  it('flags attendance risk when student accumulates 2 or more absences', () => {
    const records: AttendanceRecord[] = [
      { id: 'a1', sectionId: 'sec-1', date: '2026-09-01', savedAt: '', isConfirmed: true, entries: { 'est-1': { status: 'Presente', entryTime: '08:00', observation: '' } } },
      { id: 'a2', sectionId: 'sec-1', date: '2026-09-03', savedAt: '', isConfirmed: true, entries: { 'est-1': { status: 'Falta', entryTime: '—', observation: '' } } },
      { id: 'a3', sectionId: 'sec-1', date: '2026-09-08', savedAt: '', isConfirmed: true, entries: { 'est-1': { status: 'Falta', entryTime: '—', observation: '' } } },
    ]
    const summary = calculateStudentAttendanceSummary('est-1', 'sec-1', records)
    expect(summary.totalSessions).toBe(3)
    expect(summary.absent).toBe(2)
    expect(summary.atRisk).toBe(true)
  })

  it('formats ISO dates in Spanish short format', () => {
    expect(formatShortDate('2026-12-11')).toMatch(/11\s+dic\.?\s+2026/i)
    expect(formatShortDate('')).toBe('—')
  })
})
