import { describe, expect, it } from 'vitest'
import {
  currentPeriodCode,
  formatHourDecimal,
  formatLimaDate,
  getLimaDayIndex,
  getLimaIsoDate,
  greetingForDate,
} from './dateTime'

describe('dateTime (America/Lima)', () => {
  it('returns the right Spanish greeting according to America/Lima local hour', () => {
    // 14:00 UTC = 09:00 America/Lima -> Buenos días
    expect(greetingForDate(new Date('2026-12-11T14:00:00Z'))).toBe('Buenos días')
    // 20:00 UTC = 15:00 America/Lima -> Buenas tardes
    expect(greetingForDate(new Date('2026-12-11T20:00:00Z'))).toBe('Buenas tardes')
    // 02:00 UTC = 21:00 America/Lima -> Buenas noches
    expect(greetingForDate(new Date('2026-12-12T02:00:00Z'))).toBe('Buenas noches')
  })

  it('prioritizes explicit Activo period over date ranges', () => {
    const periods = [
      { code: '2026-I', startDate: '2026-03-15', endDate: '2026-07-16', status: 'Activo' },
      { code: '2026-II', startDate: '2026-08-17', endDate: '2026-12-18', status: 'Cerrado' },
    ]
    expect(currentPeriodCode(periods, '2026-II', new Date('2026-11-15T15:00:00Z'))).toBe('2026-I')
  })

  it('falls back to date range when no period has status Activo', () => {
    const periods = [
      { code: '2026-I', startDate: '2026-03-15', endDate: '2026-07-16', status: 'Cerrado' },
      { code: '2026-II', startDate: '2026-08-17', endDate: '2026-12-18', status: 'Planificado' },
    ]
    expect(currentPeriodCode(periods, '2026-I', new Date('2026-11-15T15:00:00Z'))).toBe('2026-II')
    expect(currentPeriodCode(periods, 'FALLBACK', new Date('2028-01-01T15:00:00Z'))).toBe('FALLBACK')
  })

  it('formats dates in es-PE locale', () => {
    const formatted = formatLimaDate(new Date('2026-12-11T15:00:00Z')).toLowerCase()
    expect(formatted).toContain('2026')
    expect(formatted).toContain('diciembre')
  })
})

describe('dateTime helpers', () => {
  it('formats decimal hours as HH:MM', () => {
    expect(formatHourDecimal(8.5)).toBe('08:30')
    expect(formatHourDecimal(19)).toBe('19:00')
    expect(formatHourDecimal(0)).toBe('00:00')
    expect(formatHourDecimal(Number.NaN)).toBe('00:00')
  })

  it('returns the ISO date in America/Lima, not in UTC', () => {
    // 02:00 UTC on the 12th is still 21:00 on the 11th in Lima (UTC-5)
    expect(getLimaIsoDate(new Date('2026-12-12T02:00:00Z'))).toBe('2026-12-11')
    expect(getLimaIsoDate(new Date('2026-12-11T15:00:00Z'))).toBe('2026-12-11')
  })

  it('maps weekdays to a Monday-based index and -1 for Sunday', () => {
    expect(getLimaDayIndex(new Date('2026-12-14T15:00:00Z'))).toBe(0) // Monday
    expect(getLimaDayIndex(new Date('2026-12-19T15:00:00Z'))).toBe(5) // Saturday
    expect(getLimaDayIndex(new Date('2026-12-20T15:00:00Z'))).toBe(-1) // Sunday
  })
})
