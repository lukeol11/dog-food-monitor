import {
  healthControllerDependencies,
  healthControllerLive,
  type TerminusHealthCheckResult,
} from '@/client'

export type HealthCheckName = 'live' | 'dependencies'

export async function fetchHealth(check: HealthCheckName): Promise<TerminusHealthCheckResult> {
  const request = check === 'live' ? healthControllerLive : healthControllerDependencies
  const { data, error, response } = await request()

  if (error instanceof Error) throw error
  const result = data ?? error
  if (typeof result === 'object' && result !== null && 'status' in result) return result
  throw new Error(`Server returned ${response?.status} ${response?.statusText}`)
}
