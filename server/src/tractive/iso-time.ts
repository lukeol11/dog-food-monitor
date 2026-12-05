import dayjs, { type Dayjs } from 'dayjs'
import utc from 'dayjs/plugin/utc.js'

dayjs.extend(utc)

// 2026-12-05, 2026-12-05T09:30, 2026-12-05T09:30:00.5Z, 2026-12-05T09:30:00+01:00
const ISO_8601 = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

export function parseIsoTimestamp(value: string | undefined): Dayjs | undefined {
  if (!value || !ISO_8601.test(value)) return undefined
  const date = dayjs.utc(value)
  return date.isValid() ? date : undefined
}

export function unixToIso(seconds: number): string {
  return dayjs.unix(seconds).toISOString()
}
