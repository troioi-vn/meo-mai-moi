import { isAxiosError } from 'axios'

/** The wait a busy server asks for in `Retry-After`, which Laravel sends in seconds. */
export function retryAfterSeconds(error: unknown): number | undefined {
  if (!isAxiosError(error)) return undefined
  const seconds = Math.ceil(Number(error.response?.headers['retry-after']))
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}
