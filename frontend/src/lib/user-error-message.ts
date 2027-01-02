import { isAxiosError } from 'axios'
import i18n from '@/i18n'

/** Names the wait the server asked for in `Retry-After`, which Laravel sends in seconds. */
function tooManyRequestsMessage(retryAfter: unknown): string {
  const seconds = Math.ceil(Number(retryAfter))
  if (!Number.isFinite(seconds) || seconds <= 0) return i18n.t('common:errors.tooManyRequests')
  return seconds < 60
    ? i18n.t('common:errors.tooManyRequestsSeconds', { count: seconds })
    : i18n.t('common:errors.tooManyRequestsMinutes', { count: Math.ceil(seconds / 60) })
}

/**
 * Text that is safe to show for a failed action. The server explains a rejected
 * request (4xx) better than we can. Axios and JavaScript messages such as "Request
 * failed with status code 500" are for logs, so those fall back to translated copy.
 */
export function userErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: unknown; error?: unknown } | undefined>(error)) return fallback
  const status = error.response?.status
  if (status === 429) return tooManyRequestsMessage(error.response?.headers['retry-after'])
  if (status === undefined || status >= 500) return fallback

  const data = error.response?.data
  const message = [data?.message, data?.error].find(
    (value): value is string => typeof value === 'string' && value.trim() !== ''
  )
  return message ?? fallback
}
