import React from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChatList } from '@/components/messaging/ChatList'
import { ChatWindow } from '@/components/messaging/ChatWindow'
import { useChatList, useChat } from '@/hooks/useMessaging'
import { cn } from '@/lib/utils'
import { useGoBack } from '@/hooks/use-go-back'
import { MessageCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'

interface ConversationProps {
  chatId: number
  onBack: () => void
  onSent: () => void
}

/**
 * One open conversation. Render it with the chat ID as its `key`: each chat then owns
 * its state, so a slow answer for the previous chat cannot land above this composer.
 */
function Conversation({ chatId, onBack, onSent }: ConversationProps) {
  const { t } = useTranslation('common')
  const {
    chat,
    messages,
    loading: chatLoading,
    error: chatError,
    refresh: refreshChat,
    sending,
    imageUploadProgress,
    hasMore,
    loadMore,
    send,
    sendImage,
    deleteMessage,
    counterpartyReadAt,
    refreshImageLinks,
  } = useChat(chatId)

  const handleSend = async (content: string) => {
    await send(content)
    onSent()
  }

  const handleSendImage = async (file: File) => {
    await sendImage(file)
    onSent()
  }

  if (chatError && !chat && !chatLoading) {
    return (
      <Empty role="alert" className="h-full flex-1 border-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MessageCircle />
          </EmptyMedia>
          <EmptyTitle>{t('messaging.conversationUnavailable')}</EmptyTitle>
          <EmptyDescription>{t('messaging.conversationUnavailableHint')}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button variant="outline" onClick={() => void refreshChat()}>
            {t('actions.tryAgain')}
          </Button>
          <Button variant="ghost" className="md:hidden" asChild>
            <Link to="/messages">{t('messaging.allConversations')}</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  return (
    <ChatWindow
      chat={chat}
      messages={messages}
      loading={chatLoading}
      sending={sending}
      imageUploadProgress={imageUploadProgress}
      hasMore={hasMore}
      counterpartyReadAt={counterpartyReadAt}
      onLoadMore={() => void loadMore()}
      onSend={handleSend}
      onSendImage={handleSendImage}
      onDeleteMessage={(id) => void deleteMessage(id)}
      onImageError={() => void refreshImageLinks()}
      onBack={onBack}
    />
  )
}

const MessagesPage: React.FC = () => {
  const { t } = useTranslation('common')
  const { chatId } = useParams<{ chatId?: string }>()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const { chats, loading: chatsLoading, error: chatsError, refresh: refreshChats } = useChatList()
  const selectedChatId = chatId ? parseInt(chatId, 10) : null

  const handleSelectChat = (id: number) => {
    void navigate(`/messages/${String(id)}`)
    // Refresh chat list to update unread counts
    void refreshChats()
  }

  const handleBack = () => {
    goBack('/messages')
    void refreshChats()
  }

  // Mobile: Show chat list or chat window based on selection
  // Desktop: Show both side by side
  return (
    <div className="container mx-auto h-[calc(100dvh-var(--app-header-height)-var(--app-bottom-nav-clearance))]">
      <div className="flex h-full">
        {/* Chat list - hidden on mobile when a chat is selected */}
        <div
          className={cn(
            'w-full md:w-80 lg:w-96 border-r shrink-0',
            selectedChatId ? 'hidden md:block' : 'block'
          )}
        >
          <ChatList
            chats={chats}
            loading={chatsLoading}
            failed={chatsError !== null}
            onRetry={() => void refreshChats()}
            selectedChatId={selectedChatId}
            onSelectChat={handleSelectChat}
          />
        </div>

        {/* Chat window - full width on mobile when selected */}
        <div className={cn('flex-1 flex flex-col', selectedChatId ? 'block' : 'hidden md:flex')}>
          {selectedChatId ? (
            <Conversation
              key={selectedChatId}
              chatId={selectedChatId}
              onBack={handleBack}
              onSent={() => void refreshChats()}
            />
          ) : (
            <Empty className="flex-1 border-0">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <MessageCircle />
                </EmptyMedia>
                <EmptyTitle>{t('messaging.selectConversation')}</EmptyTitle>
                <EmptyDescription>{t('messaging.selectConversationHint')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </div>
    </div>
  )
}

export default MessagesPage
