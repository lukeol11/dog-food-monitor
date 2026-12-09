import dayjs, { type Dayjs } from 'dayjs'
import timezone from 'dayjs/plugin/timezone.js'
import utc from 'dayjs/plugin/utc.js'

dayjs.extend(utc)
dayjs.extend(timezone)

const DATE_FORMAT = 'YYYY-MM-DD'

export function localDate(tz: string, at: Dayjs = dayjs()): string {
  return at.tz(tz).format(DATE_FORMAT)
}

export function addDays(date: string, days: number): string {
  return dayjs.utc(date).add(days, 'day').format(DATE_FORMAT)
}

export function toDbDate(date: string): Date {
  return dayjs.utc(date).toDate()
}

export function fromDbDate(date: Date): string {
  return dayjs.utc(date).format(DATE_FORMAT)
}
