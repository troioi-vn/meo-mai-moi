import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vite-plus/test'
import * as notificationsApi from '@/api/generated/notifications/notifications'
import type { UnifiedNotificationsResponse } from '@/api/generated/model'
import type { User } from '@/types/user'
import { toast } from '@/lib/i18n-toast'
import { TestAuthProvider } from './TestAuthProvider'
import { NotificationsProvider, useNotifications } from './NotificationProvider'

const noNotifications: UnifiedNotificationsResponse = {
  bell_notifications: [],
  unread_bell_count: 0,
  unread_message_count: 0,
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve
    reject = onReject
  })
  return { promise, resolve, reject }
}

function verifiedUser(id: number): User {
  return {
    id,
    name: `Test user ${String(id)}`,
    email: `user${String(id)}@example.com`,
    email_verified_at: new Date().toISOString(),
  }
}

function Probe({ onRequest }: { onRequest: (request: Promise<void>) => void }) {
  const {
    refresh,
    bellNotifications,
    unreadBellCount,
    unreadMessageCount,
    initialBellLoading,
    initialBellError,
  } = useNotifications()
  return (
    <>
      <button
        onClick={() => {
          onRequest(refresh({ includeBellNotifications: true }))
        }}
      >
        Refresh
      </button>
      <output aria-label="Read state">
        {initialBellLoading ? 'Loading' : initialBellError ? 'Error' : 'Ready'}
      </output>
      <output aria-label="Unread totals">
        {unreadBellCount} / {unreadMessageCount}
      </output>
      {bellNotifications.map((notification) => (
        <p key={notification.id}>{notification.title}</p>
      ))}
    </>
  )
}

function view(user: User | null, onRequest: (request: Promise<void>) => void) {
  return (
    <TestAuthProvider mockValues={{ user }}>
      <NotificationsProvider>
        <Probe onRequest={onRequest} />
      </NotificationsProvider>
    </TestAuthProvider>
  )
}

describe('NotificationsProvider', () => {
  it.each([1, 2])(
    'discards a response from before the session changed to user %i',
    async (nextId) => {
      const oldResponse = deferred<UnifiedNotificationsResponse>()
      vi.spyOn(notificationsApi, 'getNotificationsUnified').mockImplementation((params) =>
        params?.include_bell_notifications ? oldResponse.promise : Promise.resolve(noNotifications)
      )
      const notificationToast = vi.spyOn(toast.raw, 'info')
      const requests: Promise<void>[] = []
      const trackRequest = (request: Promise<void>) => {
        requests.push(request)
      }
      const { rerender } = render(view(verifiedUser(1), trackRequest))
      fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))

      rerender(view(null, trackRequest))
      rerender(view(verifiedUser(nextId), trackRequest))
      await act(async () => {
        oldResponse.resolve({
          bell_notifications: [
            {
              id: 'old-notification',
              title: 'Previous session notification',
              level: 'info',
              created_at: new Date().toISOString(),
              read_at: null,
            },
          ],
          unread_bell_count: 2,
          unread_message_count: 3,
        })
        await requests[0]
      })

      expect(screen.queryByText('Previous session notification')).not.toBeInTheDocument()
      expect(screen.getByLabelText('Unread totals')).toHaveTextContent('0 / 0')
      expect(notificationToast).not.toHaveBeenCalled()
    }
  )

  it('dismisses the previous viewer’s displayed notification toast at sign-out', async () => {
    const response: UnifiedNotificationsResponse = {
      ...noNotifications,
      bell_notifications: [
        {
          id: 'notice-2',
          title: 'Private notification',
          body: 'Private details',
          level: 'info',
          created_at: new Date().toISOString(),
          read_at: null,
        },
      ],
    }
    vi.spyOn(notificationsApi, 'getNotificationsUnified').mockImplementation((params) =>
      Promise.resolve(params?.include_bell_notifications ? response : noNotifications)
    )
    const notificationToast = vi.spyOn(toast.raw, 'info').mockReturnValue(41)
    const dismiss = vi.spyOn(toast.raw, 'dismiss')
    const trackRequest = vi.fn()
    const { rerender } = render(view(verifiedUser(1), trackRequest))

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByText('Private notification')).toBeInTheDocument()
    expect(notificationToast).toHaveBeenCalledWith(
      'Private notification',
      expect.objectContaining({ description: 'Private details' })
    )

    rerender(view(null, trackRequest))
    expect(dismiss).toHaveBeenCalledExactlyOnceWith(41)
    expect(screen.queryByText('Private notification')).not.toBeInTheDocument()
  })

  it('keeps the newer list request pending when an older one fails', async () => {
    const oldResponse = deferred<UnifiedNotificationsResponse>()
    const newResponse = deferred<UnifiedNotificationsResponse>()
    const listResponses = [oldResponse.promise, newResponse.promise]
    vi.spyOn(notificationsApi, 'getNotificationsUnified').mockImplementation((params) =>
      Promise.resolve(
        (params?.include_bell_notifications ? listResponses.shift() : undefined) ?? noNotifications
      )
    )
    const requests: Promise<void>[] = []
    render(
      view(verifiedUser(1), (request) => {
        requests.push(request)
      })
    )
    const refresh = screen.getByRole('button', { name: 'Refresh' })
    fireEvent.click(refresh)
    fireEvent.click(refresh)

    await act(async () => {
      oldResponse.reject(new Error('Superseded request failed'))
      await requests[0]
    })
    expect(screen.getByLabelText('Read state')).toHaveTextContent('Loading')
    await act(async () => {
      newResponse.resolve(noNotifications)
      await requests[1]
    })
    expect(screen.getByLabelText('Read state')).toHaveTextContent('Ready')
  })
})
