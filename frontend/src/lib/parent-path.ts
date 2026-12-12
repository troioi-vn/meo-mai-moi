import { matchPath } from 'react-router-dom'

type Params = Record<string, string | undefined>
type Parent = string | ((params: Params, isSignedIn: boolean) => string)

/** First match wins. Main screens, sign-in pages and invitations have no parent. */
const parents: [route: string, parent: Parent][] = [
  ['/pets/create', '/'],
  ['/pets/:id/*', (_, isSignedIn) => (isSignedIn ? '/' : '/requests')],
  ['/litters/:id', '/'],
  ['/groups/:id/settings', ({ id }) => `/groups/${id ?? ''}`],
  ['/groups/:id', '/groups'],
  ['/groups', '/'],
  ['/habits/:id/edit', ({ id }) => `/habits/${id ?? ''}`],
  ['/habits/:id', '/habits'],
  ['/requests/*', '/requests'],
  ['/helpers/:id', '/helpers'],
  ['/helpers', '/requests'],
  ['/helper/create', '/helper'],
  ['/helper/:id/edit', ({ id }) => `/helper/${id ?? ''}`],
  ['/helper/:id', (_, isSignedIn) => (isSignedIn ? '/helper' : '/helpers')],
  ['/helper', '/'],
  ['/settings/sync', '/settings/account'],
  ['/settings/tare-weight', '/settings/account'],
  ['/settings/*', '/'],
  ['/account/password', '/settings/account'],
  ['/messages/:chatId', '/messages'],
  ['/messages', '/'],
  ['/notifications', '/'],
  ['/invitations', '/'],
  ['/developer', '/'],
]

/** Where "back" leads when there is no previous screen. Undefined on screens without a parent. */
export function getParentPath(pathname: string, isSignedIn: boolean): string | undefined {
  for (const [route, parent] of parents) {
    const match = matchPath(route, pathname)
    if (!match) continue
    const path = typeof parent === 'string' ? parent : parent(match.params, isSignedIn)
    return path === pathname ? undefined : path
  }
  return undefined
}
