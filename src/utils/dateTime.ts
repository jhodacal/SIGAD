export const APP_TIME_ZONE = 'America/Lima'

export function greetingForDate(date: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: APP_TIME_ZONE,
  }).format(date))

  if (hour >= 5 && hour < 12) return 'Buenos días'
  if (hour >= 12 && hour < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export function formatLimaDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: APP_TIME_ZONE,
  }).format(date)
}

export function currentPeriodCode<T extends { code: string; startDate: string; endDate: string; status: string }>(
  periods: T[],
  fallback: string,
  date: Date = new Date(),
): string {
  const explicit = periods.find((item) => item.status === 'Activo')
  if (explicit) return explicit.code
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((item) => item.type === type)?.value || ''
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const period = periods.find((item) => item.startDate <= today && today <= item.endDate)
  return period?.code || fallback
}
