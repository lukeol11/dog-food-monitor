export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

export function unwrap<T>(result: { data?: T; error?: unknown; response?: Response }): T {
  if (result.data !== undefined) return result.data
  const { error, response } = result
  if (error instanceof Error) throw new ApiError(error.message)
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : `Server returned ${response?.status} ${response?.statusText}`
  throw new ApiError(message, response?.status)
}
