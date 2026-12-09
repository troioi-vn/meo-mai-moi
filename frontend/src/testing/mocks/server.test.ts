import { expect, it } from 'vite-plus/test'
import { http, HttpResponse } from 'msw'
import { resetMockServer, server } from './server'

const groupsUrl = 'http://localhost:3000/api/groups'
const notificationsUrl = 'http://localhost:3000/api/notifications'

it('resets group and notification data as well as runtime handlers', async () => {
  const deleted = await fetch(`${groupsUrl}/1`, { method: 'DELETE' })
  const markedRead = await fetch(`${notificationsUrl}/mark-all-read`, { method: 'POST' })
  expect(deleted.status).toBe(204)
  expect(markedRead.status).toBe(204)

  const changedGroups = await fetch(groupsUrl)
  expect(await changedGroups.json()).toMatchObject({ data: [] })
  const changedNotifications = await fetch(`${notificationsUrl}/unified`)
  expect(await changedNotifications.json()).toMatchObject({ unread_bell_count: 0 })

  server.use(http.get(groupsUrl, () => new HttpResponse(null, { status: 503 })))
  expect((await fetch(groupsUrl)).status).toBe(503)

  resetMockServer()

  const groups = await fetch(groupsUrl)
  expect(groups.ok).toBe(true)
  expect(await groups.json()).toMatchObject({ data: [{ id: 1, name: 'Catarchy Rescue' }] })
  const notifications = await fetch(`${notificationsUrl}/unified`)
  expect(await notifications.json()).toMatchObject({ unread_bell_count: 2 })
})
