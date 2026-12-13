import { describe, expect, it } from 'vite-plus/test'
import { getActiveSection, isFocusedRoute } from './main-sections'

describe('main sections', () => {
  it.each([
    ['/', 'pets'],
    ['/pets/3/view', 'pets'],
    ['/groups/2/settings', 'pets'],
    ['/litters/4', 'pets'],
    ['/habits/5/edit', 'habits'],
    ['/finance/7/accounts', 'finances'],
    ['/requests/in/vn/hanoi', 'requests'],
    ['/helpers/6', 'requests'],
    ['/helper/6', undefined],
    ['/messages', undefined],
    ['/settings/account', undefined],
  ])('%s belongs to %s', (pathname, section) => {
    expect(getActiveSection(pathname)?.id).toBe(section)
  })

  it.each([
    ['/messages/1', true],
    ['/messages', false],
    ['/pets/create', true],
    ['/pets/1', false],
    ['/helper/1/edit', true],
    ['/helper/1', false],
    ['/login', true],
  ])('%s hides the bar: %s', (pathname, hidden) => {
    expect(isFocusedRoute(pathname)).toBe(hidden)
  })
})
