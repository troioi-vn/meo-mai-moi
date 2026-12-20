import { describe, expect, it } from 'vite-plus/test'
import {
  safeDestination,
  currentDestination,
  authDestination,
  withDestination,
} from './auth-destination'

describe('sign-in destinations', () => {
  it.each([
    'https://other.test/',
    '//host',
    '/\\host',
    '/%255chost',
    '/%2fhost',
    '/\thost',
    '/path/..//host',
  ])('rejects %s', (path) => {
    expect(safeDestination(path)).toBe('/')
  })
  it.each([
    '/invite/token?mode=join#accept',
    '/requests/4?lang=vi',
    '/pets/%C4%90en',
    '/pets/3?next=https%3A%2F%2Fmeo.test#photos',
  ])('round trips %s', (path) => {
    expect(
      authDestination(new URL(withDestination('/login', path), 'https://meo.test').search)
    ).toBe(path)
  })
  it('strips Telegram launch data from a private route', () => {
    expect(
      currentDestination({ pathname: '/pets/1', search: '?lang=es', hash: '#tgWebAppData=signed' })
    ).toBe('/pets/1?lang=es')
  })
})
