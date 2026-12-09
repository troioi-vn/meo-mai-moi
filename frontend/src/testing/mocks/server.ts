import '../msw-polyfills'
import { setupServer } from 'msw/node'
import { handlers } from './handlers'
import { resetMockGroupsStore } from './handlers/groups'
import { resetMockNotifications } from './handlers/notifications'

export const server = setupServer(...handlers)

export function resetMockServer() {
  server.resetHandlers()
  resetMockGroupsStore()
  resetMockNotifications()
}
