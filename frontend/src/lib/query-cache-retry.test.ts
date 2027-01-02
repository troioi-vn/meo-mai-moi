import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vite-plus/test'
import { queryClient } from './query-cache'

function httpError(status: number, headers: Record<string, string> = {}): AxiosError {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError(
    'failed',
    'ERR',
    config,
    {},
    {
      status,
      data: {},
      statusText: '',
      headers,
      config,
    }
  )
}

describe('query retries', () => {
  const retry = queryClient.getDefaultOptions().queries?.retry as (
    failureCount: number,
    error: Error
  ) => boolean

  it.each([403, 404, 422])('shows a %s straight away', (status) => {
    expect(retry(0, httpError(status))).toBe(false)
  })

  it('retries a server error up to three times', () => {
    expect(retry(0, httpError(503))).toBe(true)
    expect(retry(2, httpError(503))).toBe(true)
    expect(retry(3, httpError(503))).toBe(false)
  })

  it('leaves a rate-limited server alone for as long as it asks', () => {
    const delay = queryClient.getDefaultOptions().queries?.retryDelay as (
      failureCount: number,
      error: Error
    ) => number
    const short = httpError(429, { 'retry-after': '5' })
    expect(retry(0, short)).toBe(true)
    expect(delay(0, short)).toBe(5000)
    expect(delay(3, short)).toBe(8000)
    // Thirty seconds of loading is worse than an error that names the wait.
    expect(retry(0, httpError(429, { 'retry-after': '30' }))).toBe(false)
  })

  it('does not repeat a bug in our own code', () => {
    expect(retry(0, new TypeError('x is undefined'))).toBe(false)
  })

  it('retries a lost connection', () => {
    expect(retry(0, new AxiosError('Network Error', 'ERR_NETWORK'))).toBe(true)
  })
})
