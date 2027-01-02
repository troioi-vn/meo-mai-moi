import { render, screen, userEvent, waitFor } from '@/testing'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { AllTheProviders } from '@/testing/providers'
import { describe, it, expect, vi, beforeEach } from 'vite-plus/test'
import MessagesPage from './MessagesPage'
import { server } from '@/testing/mocks/server'
import { HttpResponse, http } from 'msw'
import { mockChat, mockChatMessage } from '@/testing/mocks/data/messaging'
import type { Chat, ChatMessage } from '@/api/generated/model'

// Mock useAuth
vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    isAuthenticated: true,
    user: { id: 1, name: 'User One' },
  }),
}))

describe('MessagesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders chat list and empty state when no chat is selected', async () => {
    server.use(
      http.get('http://localhost:3000/api/msg/chats', () => {
        return HttpResponse.json({ data: [mockChat] })
      }),
      http.get('http://localhost:3000/api/msg/unread-count', () => {
        return HttpResponse.json({ data: { unread_message_count: 1 } })
      })
    )

    render(
      <MemoryRouter initialEntries={['/messages']}>
        <AllTheProviders>
          <Routes>
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:chatId" element={<MessagesPage />} />
          </Routes>
        </AllTheProviders>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Messages' })).toBeInTheDocument()
      expect(screen.getByRole('list')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /User Two/i })).toBeInTheDocument()
    })
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('Select a conversation')).toBeInTheDocument()
  })

  it('renders chat window when a chat is selected', async () => {
    let sentContent: string | null = null
    const sentMessage = {
      ...mockChatMessage,
      id: 101,
      sender: { ...mockChatMessage.sender, id: 1, name: 'User One' },
      content: 'I can help with that.',
      is_mine: true,
    }

    server.use(
      http.get('http://localhost:3000/api/msg/chats', () => {
        return HttpResponse.json({ data: [mockChat] })
      }),
      http.get('http://localhost:3000/api/msg/chats/1', () => {
        return HttpResponse.json({ data: mockChat })
      }),
      http.get('http://localhost:3000/api/msg/chats/1/messages', () => {
        return HttpResponse.json({
          data: {
            data: [mockChatMessage],
            meta: { has_more: false, next_cursor: null },
          },
        })
      }),
      http.post('http://localhost:3000/api/msg/chats/1/read', () => {
        return HttpResponse.json({ success: true })
      }),
      http.post('http://localhost:3000/api/msg/chats/1/messages', async ({ request }) => {
        const body = (await request.json()) as { content?: string }
        sentContent = body.content ?? null
        return HttpResponse.json({ data: sentMessage }, { status: 201 })
      }),
      http.get('http://localhost:3000/api/msg/unread-count', () => {
        return HttpResponse.json({ data: { unread_message_count: 1 } })
      })
    )

    render(
      <MemoryRouter initialEntries={['/messages/1']}>
        <AllTheProviders>
          <Routes>
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:chatId" element={<MessagesPage />} />
          </Routes>
        </AllTheProviders>
      </MemoryRouter>
    )

    const composer = await screen.findByRole('textbox')

    expect(document.querySelector('a[href="/requests/10"]')).toBeInTheDocument()

    const user = userEvent.setup()
    await user.type(composer, 'I can help with that.')
    await user.click(screen.getByRole('button', { name: /send message/i }))

    await waitFor(() => {
      expect(sentContent).toBe('I can help with that.')
      expect(screen.getByText('I can help with that.')).toBeInTheDocument()
    })
  })

  const renderMessages = (route: string) =>
    render(
      <MemoryRouter initialEntries={[route]}>
        <AllTheProviders>
          <Routes>
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/messages/:chatId" element={<MessagesPage />} />
          </Routes>
        </AllTheProviders>
      </MemoryRouter>
    )

  const ok = (data: unknown) => HttpResponse.json({ success: true, data, message: '' })
  const notFound = () =>
    HttpResponse.json({ success: false, data: null, message: 'Not found' }, { status: 404 })
  const page = (messages: ChatMessage[]) =>
    ok({ data: messages, meta: { has_more: false, next_cursor: null } })
  const markedRead = (chatId: number) =>
    ok({ chat_id: chatId, last_read_at: '2025-12-31T10:00:00Z' })

  it('says a conversation cannot be opened and offers no composer', async () => {
    let found = false
    server.use(
      http.get('http://localhost:3000/api/msg/chats', () => ok([])),
      http.get('http://localhost:3000/api/msg/chats/999', () =>
        found ? ok({ ...mockChat, id: 999 }) : notFound()
      ),
      http.get('http://localhost:3000/api/msg/chats/999/messages', () =>
        found ? page([]) : notFound()
      ),
      http.post('http://localhost:3000/api/msg/chats/999/read', () => markedRead(999))
    )

    renderMessages('/messages/999')

    expect(await screen.findByText('This conversation could not be opened')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    found = true
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('textbox')).toBeInTheDocument()
  })

  describe('when the previous conversation answers last', () => {
    const otherChat: Chat = {
      ...mockChat,
      id: 2,
      participants: mockChat.participants?.map((person) =>
        person.id === 2 ? { ...person, id: 3, name: 'User Three' } : person
      ),
    }

    const openFirstThenSecond = async (secondOpens: boolean) => {
      let releaseFirst = () => {}
      const firstHeld = new Promise<void>((resolve) => {
        releaseFirst = resolve
      })
      let firstMarkedRead = false
      server.use(
        http.get('http://localhost:3000/api/msg/chats', () => ok([mockChat, otherChat])),
        http.get('http://localhost:3000/api/msg/chats/1', async () => {
          await firstHeld
          return ok(mockChat)
        }),
        http.get('http://localhost:3000/api/msg/chats/1/messages', async () => {
          await firstHeld
          return page([{ ...mockChatMessage, content: 'From the first chat' }])
        }),
        // The hook marks a chat read right after it stores the chat, so this call
        // tells the test that the late answer has been handled.
        http.post('http://localhost:3000/api/msg/chats/1/read', () => {
          firstMarkedRead = true
          return markedRead(1)
        }),
        http.get('http://localhost:3000/api/msg/chats/2', () =>
          secondOpens ? ok(otherChat) : notFound()
        ),
        http.get('http://localhost:3000/api/msg/chats/2/messages', () =>
          secondOpens
            ? page([{ ...mockChatMessage, id: 200, chat_id: 2, content: 'From the second chat' }])
            : notFound()
        ),
        http.post('http://localhost:3000/api/msg/chats/2/read', () => markedRead(2))
      )

      renderMessages('/messages/1')
      await userEvent.setup().click(await screen.findByRole('button', { name: /User Three/ }))
      await screen.findByText(
        secondOpens ? 'From the second chat' : 'This conversation could not be opened'
      )

      releaseFirst()
      await waitFor(() => {
        expect(firstMarkedRead).toBe(true)
      })
    }

    it('keeps the second conversation above its composer', async () => {
      await openFirstThenSecond(true)

      expect(screen.getByText('From the second chat')).toBeInTheDocument()
      expect(screen.queryByText('From the first chat')).not.toBeInTheDocument()
      expect(screen.getByRole('textbox')).toBeInTheDocument()
    })

    it('still offers no composer when the second one failed to open', async () => {
      await openFirstThenSecond(false)

      expect(screen.getByText('This conversation could not be opened')).toBeInTheDocument()
      expect(screen.queryByText('From the first chat')).not.toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })
  })

  it('does not call a failed conversation list empty', async () => {
    server.use(
      http.get('http://localhost:3000/api/msg/chats', () => new HttpResponse(null, { status: 500 }))
    )

    renderMessages('/messages')

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByText('No conversations yet')).not.toBeInTheDocument()
  })
})
