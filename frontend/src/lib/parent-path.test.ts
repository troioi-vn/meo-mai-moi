import { describe, expect, it } from 'vite-plus/test'
import { getParentPath } from './parent-path'

describe('getParentPath', () => {
  it.each([
    ['/pets/3', '/'],
    ['/pets/3/view', '/'],
    ['/pets/create', '/'],
    ['/groups/2/settings', '/groups/2'],
    ['/groups/2', '/groups'],
    ['/habits/5/edit', '/habits/5'],
    ['/requests/9', '/requests'],
    ['/requests/in/vn/hanoi', '/requests'],
    ['/settings/sync', '/settings/account'],
    ['/settings/account', '/'],
    ['/helper/4', '/helper'],
  ])('%s leads to %s', (pathname, parent) => {
    expect(getParentPath(pathname, true)).toBe(parent)
  })

  it.each(['/', '/habits', '/finance/7/overview', '/requests', '/login', '/invite/abc'])(
    '%s has no parent',
    (pathname) => {
      expect(getParentPath(pathname, true)).toBeUndefined()
    }
  )

  it('keeps guests on public pages', () => {
    expect(getParentPath('/pets/3/view', false)).toBe('/requests')
    expect(getParentPath('/helper/4', false)).toBe('/helpers')
  })
})
