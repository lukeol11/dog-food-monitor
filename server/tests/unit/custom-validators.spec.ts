import { validate } from 'class-validator'
import { IsBeforeDate, IsDateOnly, IsIsoTimestamp } from '../../src/validation/custom-validators.js'

class Range {
  @IsBeforeDate('to')
  from?: string

  to?: string
}

class InclusiveRange {
  @IsBeforeDate('to', { orEqual: true })
  from?: string

  to?: string
}

class Timestamp {
  @IsIsoTimestamp()
  at?: string
}

class Day {
  @IsDateOnly()
  on?: string
}

async function errorsFor<T extends object>(type: new () => T, values: Partial<T>) {
  const errors = await validate(Object.assign(new type(), values))
  return errors.flatMap((error) => Object.values(error.constraints ?? {}))
}

describe('IsBeforeDate', () => {
  it('accepts "from" before "to"', async () => {
    expect(
      await errorsFor(Range, { from: '2026-12-05T00:00:00Z', to: '2026-12-05T12:00:00Z' }),
    ).toEqual([])
  })

  it('rejects "from" after "to"', async () => {
    expect(
      await errorsFor(Range, { from: '2026-12-05T12:00:00Z', to: '2026-12-05T00:00:00Z' }),
    ).toEqual(['"from" must be before "to"'])
  })

  it('rejects equal values unless orEqual is set', async () => {
    const same = { from: '2026-12-05', to: '2026-12-05' }
    expect(await errorsFor(Range, same)).toEqual(['"from" must be before "to"'])
    expect(await errorsFor(InclusiveRange, same)).toEqual([])
  })

  it('uses "must not be after" wording with orEqual', async () => {
    expect(await errorsFor(InclusiveRange, { from: '2026-12-06', to: '2026-12-05' })).toEqual([
      '"from" must not be after "to"',
    ])
  })

  it('compares instants, not strings', async () => {
    expect(
      await errorsFor(Range, { from: '2026-12-05T10:00:00+02:00', to: '2026-12-05T09:00:00Z' }),
    ).toEqual([])
  })

  it('leaves missing or invalid values to other validators', async () => {
    expect(await errorsFor(Range, { from: '2026-12-05' })).toEqual([])
    expect(await errorsFor(Range, { from: 'yesterday', to: '2026-12-05' })).toEqual([])
  })
})

describe('IsIsoTimestamp', () => {
  it.each([
    '2026-12-05',
    '2026-12-05T09:30',
    '2026-12-05T09:30:00.5Z',
    '2026-12-05T09:30:00+01:00',
  ])('accepts %s', async (at) => {
    expect(await errorsFor(Timestamp, { at })).toEqual([])
  })

  it.each(['yesterday', '20261205', '2026-12-05 09:30', undefined])('rejects %s', async (at) => {
    expect(await errorsFor(Timestamp, { at })).toEqual([
      '"at" must be an ISO 8601 timestamp, e.g. 2026-12-05T09:00:00Z',
    ])
  })
})

describe('IsDateOnly', () => {
  it('accepts a calendar date', async () => {
    expect(await errorsFor(Day, { on: '2026-12-05' })).toEqual([])
  })

  it.each(['2026-02-31', '2026-12-05T00:00:00Z', '05/12/2026'])('rejects %s', async (on) => {
    expect(await errorsFor(Day, { on })).toEqual(['"on" must be a date in the form YYYY-MM-DD'])
  })
})
