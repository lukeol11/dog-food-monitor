import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import { parseIsoTimestamp } from '../api-clients/tractive/iso-time.js'

dayjs.extend(utc)

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

interface IsBeforeDateOptions extends ValidationOptions {
  orEqual?: boolean
}

export function IsBeforeDate(
  property: string,
  { orEqual = false, ...options }: IsBeforeDateOptions = {},
) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isBeforeDate',
      target: object.constructor,
      propertyName,
      constraints: [property],
      options,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const other = (args.object as Record<string, unknown>)[property]
          if (typeof value !== 'string' || typeof other !== 'string') return true
          const start = dayjs.utc(value)
          const end = dayjs.utc(other)
          if (!start.isValid() || !end.isValid()) return true
          return start.isBefore(end) || (orEqual && start.isSame(end))
        },
        defaultMessage(args: ValidationArguments) {
          return orEqual
            ? `"${args.property}" must not be after "${property}"`
            : `"${args.property}" must be before "${property}"`
        },
      },
    })
  }
}

export function IsIsoTimestamp(options: ValidationOptions = {}) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isIsoTimestamp',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && parseIsoTimestamp(value) !== undefined,
        defaultMessage: (args: ValidationArguments) =>
          `"${args.property}" must be an ISO 8601 timestamp, e.g. 2026-12-05T09:00:00Z`,
      },
    })
  }
}

export function IsDateOnly(options: ValidationOptions = {}) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isDateOnly',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          DATE_ONLY.test(value) &&
          dayjs.utc(value).format('YYYY-MM-DD') === value,
        defaultMessage: (args: ValidationArguments) =>
          `"${args.property}" must be a date in the form YYYY-MM-DD`,
      },
    })
  }
}
