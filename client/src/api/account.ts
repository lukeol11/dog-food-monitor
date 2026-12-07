import {
  tractiveAccountControllerConnect,
  tractiveAccountControllerGet,
  usersControllerCreate,
  usersControllerGet,
  type TractiveAccountDto,
  type UserDto,
} from '@/client'
import { auth } from '@/firebase'
import { ApiError, unwrap } from './request'

export { ApiError }

function signedInEmail() {
  const email = auth.currentUser?.email
  if (!email) throw new ApiError('Not signed in', 401)
  return { email }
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
