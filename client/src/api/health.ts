import { healthControllerDependencies, type TerminusHealthCheckResult } from '@/client'

export async function fetchHealth(): Promise<TerminusHealthCheckResult> {
  const { data, error, response } = await healthControllerDependencies()

  if (error instanceof Error) throw error
  const result = data ?? error
  if (typeof result === 'object' && result !== null && 'status' in result) return result
  throw new Error(`Server returned ${response?.status} ${response?.statusText}`)
}
