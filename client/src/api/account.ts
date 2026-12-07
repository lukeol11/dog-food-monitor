import {
  tractiveAccountControllerConnect,
  tractiveAccountControllerGet,
  usersControllerCreate,
  usersControllerGet,
  type TractiveAccountDto,
  type UserDto,
} from '@/client'
import { auth } from '@/firebase'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

function signedInEmail() {
  const email = auth.currentUser?.email
  if (!email) throw new ApiError('Not signed in', 401)
  return { email }
}

function unwrap<T>(result: { data?: T; error?: unknown; response?: Response }): T {
  if (result.data !== undefined) return result.data
  const { error, response } = result
  if (error instanceof Error) throw new ApiError(error.message)
  const message =
    typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message)
      : `Server returned ${response?.status} ${response?.statusText}`
  throw new ApiError(message, response?.status)
}

export async function fetchUser(): Promise<UserDto | null> {
  const result = await usersControllerGet({ query: signedInEmail() })
  if (result.response?.status === 404) return null
  return unwrap(result)
}

export async function registerUser(details: { name: string; timezone: string }) {
  return unwrap(await usersControllerCreate({ query: signedInEmail(), body: details }))
}

export async function fetchTractiveAccount(): Promise<TractiveAccountDto> {
  return unwrap(await tractiveAccountControllerGet({ query: signedInEmail() }))
}

export async function connectTractiveAccount(credentials: { email: string; password: string }) {
  return unwrap(
    await tractiveAccountControllerConnect({ query: signedInEmail(), body: credentials }),
  )
}
