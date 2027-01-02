import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vite-plus/test'
import { userErrorMessage } from './user-error-message'

function httpError(status: number, data: unknown): AxiosError {
  const config = { headers: new AxiosHeaders() }
  return new AxiosError(
    `Request failed with status code ${String(status)}`,
    'ERR_BAD_RESPONSE',
    config,
    {},
    { status, data, statusText: '', headers: {}, config }
  )
}

describe('userErrorMessage', () => {
  it.each([
    ['a server error', httpError(500, { message: 'SQLSTATE[08006]' })],
    ['a rejection without a message', httpError(403, {})],
    ['an HTML error page', httpError(404, '<html></html>')],
    ['a lost connection', new AxiosError('Network Error', 'ERR_NETWORK')],
    ['a bug in our code', new TypeError("Cannot read properties of undefined (reading 'x')")],
  ])('uses the fallback for %s', (_label, error) => {
    expect(userErrorMessage(error, 'Could not save')).toBe('Could not save')
  })

  it('keeps the explanation the server gives for a rejected request', () => {
    expect(userErrorMessage(httpError(422, { message: 'Name is taken' }), 'x')).toBe(
      'Name is taken'
    )
  })

  it('asks the user to wait when they are rate limited', () => {
    expect(userErrorMessage(httpError(429, { message: 'Too Many Attempts.' }), 'x')).toBe(
      'Too many requests. Wait a minute and try again.'
    )
  })
})
