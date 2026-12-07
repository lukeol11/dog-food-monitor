import type { Mock } from 'vitest'
import { connectWithRetry } from '../../src/prisma/connect-with-retry.js'

const options = { attempts: 4, initialDelayMs: 1000, maxDelayMs: 3000 }

describe('connectWithRetry', () => {
  let logger: { log: Mock<(message: string) => void>; warn: Mock<(message: string) => void> }

  beforeEach(() => {
    vi.useFakeTimers()
    logger = { log: vi.fn<(message: string) => void>(), warn: vi.fn<(message: string) => void>() }
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('connects straight away without waiting', async () => {
    const connect = vi.fn().mockResolvedValue(undefined)

    await connectWithRetry(connect, options, logger)

    expect(connect).toHaveBeenCalledTimes(1)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it('retries with a doubling delay, capped, until the database answers', async () => {
    const refused = new Error('connect ECONNREFUSED 127.0.0.1:5432')
    const connect = vi
      .fn()
      .mockRejectedValueOnce(refused)
      .mockRejectedValueOnce(refused)
      .mockRejectedValueOnce(refused)
      .mockResolvedValue(undefined)

    const done = connectWithRetry(connect, options, logger)
    await vi.advanceTimersByTimeAsync(999)
    expect(connect).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(connect).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(2000)
    expect(connect).toHaveBeenCalledTimes(3)
    await vi.advanceTimersByTimeAsync(3000)
    await done

    expect(connect).toHaveBeenCalledTimes(4)
    expect(logger.warn).toHaveBeenCalledTimes(3)
    expect(logger.warn.mock.calls[2]![0]).toMatch(/attempt 3\/4 failed .* retrying in 3000 ms/)
    expect(logger.log).toHaveBeenCalledWith('Connected to the database on attempt 4')
  })

  it('gives up after the last attempt with the last error as the cause', async () => {
    const refused = new Error('connect ECONNREFUSED 127.0.0.1:5432')
    const connect = vi.fn().mockRejectedValue(refused)

    const failure = connectWithRetry(connect, options, logger).catch((err: unknown) => err)
    await vi.runAllTimersAsync()

    expect(await failure).toMatchObject({
      message: 'Could not connect to the database after 4 attempts',
      cause: refused,
    })

    expect(connect).toHaveBeenCalledTimes(4)
  })
})
