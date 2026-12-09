import { http, HttpResponse } from 'msw'
import type { AppNotification } from '@/types/notification'

const defaultNotifications: AppNotification[] = [
  {
    id: 'n1',
    level: 'info',
    title: 'Welcome to Meo!',
    body: 'Thanks for joining the community.',
    url: '/account',
    created_at: new Date(Date.now() - 60_000).toISOString(),
    read_at: null,
  },
  {
    id: 'n2',
    level: 'success',
    title: 'Profile updated',
    body: 'Your profile changes were saved.',
    url: null,
    created_at: new Date(Date.now() - 120_000).toISOString(),
    read_at: null,
  },
]

const copyNotifications = () => defaultNotifications.map((notification) => ({ ...notification }))

let notifications = copyNotifications()

export function resetMockNotifications() {
  notifications = copyNotifications()
}

export const notificationHandlers = [
  http.get('http://localhost:3000/api/notifications/unified', ({ request }) => {
    const url = new URL(request.url)
    const limit = Number(url.searchParams.get('limit') ?? '20')
    const includeBell = (url.searchParams.get('include_bell_notifications') ?? '1') !== '0'

    const bell = includeBell ? notifications.slice(0, Number.isFinite(limit) ? limit : 20) : []
    const unreadBell = notifications.filter((n) => !n.read_at).length

    return HttpResponse.json({
      success: true,
      data: {
        bell_notifications: bell,
        unread_bell_count: unreadBell,
        unread_message_count: 0,
      },
    })
  }),
  http.post('http://localhost:3000/api/notifications/mark-all-read', async () => {
    const now = new Date().toISOString()
    // Use nullish assignment to only set read_at when missing
    notifications.forEach((n) => {
      n.read_at ??= now
    })
    // small await to satisfy require-await rule in some linters
    await Promise.resolve()
    return new HttpResponse(null, { status: 204 })
  }),
  http.patch('http://localhost:3000/api/notifications/:id/read', ({ params }) => {
    const id = params.id as string
    const item = notifications.find((n) => n.id === id)
    if (item && !item.read_at) item.read_at = new Date().toISOString()
    return new HttpResponse(null, { status: 204 })
  }),
]
