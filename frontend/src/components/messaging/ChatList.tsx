import React, { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { MessageCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemTitle,
} from '@/components/ui/item'
import type { Chat } from '@/api/generated/model'
import { formatRelativeTime } from '@/utils/date'
import { getInitials } from '@/utils/initials'
import { useAuth } from '@/hooks/use-auth'
import { isPremiumUser } from '@/lib/premium-user'
import { PremiumAvatarBadge } from '@/components/user/PremiumAvatarBadge'

interface ChatListProps {
  chats: Chat[]
  loading: boolean
  failed?: boolean
  onRetry?: () => void
  selectedChatId: number | null
  onSelectChat: (chatId: number) => void
}

export const ChatList: React.FC<ChatListProps> = ({
  chats,
  loading,
  failed = false,
  onRetry,
  selectedChatId,
  onSelectChat,
}) => {
  const { t } = useTranslation('common')
  const { user } = useAuth()

  const sortedChats = useMemo(() => {
    return [...chats].sort((a, b) => {
      const aUnread = (a.unread_count ?? 0) > 0 ? 1 : 0
      const bUnread = (b.unread_count ?? 0) > 0 ? 1 : 0
      if (aUnread !== bUnread) return bUnread - aUnread

      const aTime = a.latest_message?.created_at ?? a.created_at ?? ''
      const bTime = b.latest_message?.created_at ?? b.created_at ?? ''
      return bTime.localeCompare(aTime)
    })
  }, [chats])

  const Heading = selectedChatId ? 'h2' : 'h1'

  if (loading) {
    return (
      <div className="h-full flex flex-col">
        <div className="p-4 border-b">
          <Heading className="text-lg font-semibold">{t('messaging.title')}</Heading>
        </div>
        <div className="flex-1 p-4 space-y-4">
          {Array.from({ length: 5 }, (_, i) => (
            <ChatListItemSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col">
      <div className="p-4 border-b">
        <Heading className="text-lg font-semibold">{t('messaging.title')}</Heading>
      </div>

      {sortedChats.length === 0 ? (
        <Empty className="flex-1 border-0">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MessageCircle />
            </EmptyMedia>
            <EmptyTitle>
              {t(failed ? 'messaging.listUnavailable' : 'messaging.noConversations')}
            </EmptyTitle>
            {!failed && <EmptyDescription>{t('messaging.noConversationsHint')}</EmptyDescription>}
          </EmptyHeader>
          {failed && onRetry && (
            <EmptyContent>
              <Button variant="outline" onClick={onRetry}>
                {t('actions.tryAgain')}
              </Button>
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <ScrollArea className="flex-1">
          <ItemGroup className="gap-0 p-2">
            {sortedChats.map((chat) => (
              <ChatListItem
                key={chat.id}
                chat={chat}
                isSelected={chat.id === selectedChatId}
                currentUserId={user?.id}
                onClick={() => {
                  onSelectChat(chat.id)
                }}
              />
            ))}
          </ItemGroup>
        </ScrollArea>
      )}
    </div>
  )
}

interface ChatListItemProps {
  chat: Chat
  isSelected: boolean
  currentUserId?: number
  onClick: () => void
}

const ChatListItem: React.FC<ChatListItemProps> = ({
  chat,
  isSelected,
  currentUserId,
  onClick,
}) => {
  const { t, i18n } = useTranslation('common')
  const otherParticipant = chat.participants?.find((p) => p.id !== currentUserId)
  const displayName = otherParticipant?.name ?? t('messaging.unknownUser')
  const avatarUrl = otherParticipant?.avatar_url ?? undefined
  const premiumAwareParticipant = otherParticipant
  const initials = getInitials(displayName)

  const lastMessage = chat.latest_message
  const hasUnread = (chat.unread_count ?? 0) > 0

  return (
    <Item
      asChild
      variant={isSelected || hasUnread ? 'muted' : 'default'}
      size="sm"
      className={cn('cursor-pointer', isSelected && 'bg-accent')}
    >
      <button type="button" onClick={onClick}>
        <ItemMedia>
          <Avatar className="h-12 w-12 shrink-0">
            <AvatarImage src={avatarUrl} alt={displayName} />
            <AvatarFallback className="bg-primary/10 text-primary font-medium">
              {initials}
            </AvatarFallback>
            {isPremiumUser(premiumAwareParticipant) && <PremiumAvatarBadge />}
          </Avatar>
        </ItemMedia>

        <ItemContent className="min-w-0">
          <ItemHeader>
            <ItemTitle className={cn(hasUnread && 'font-semibold')}>{displayName}</ItemTitle>
            {lastMessage && (
              <span className="text-xs text-muted-foreground shrink-0">
                {formatRelativeTime(lastMessage.created_at ?? '', i18n.language)}
              </span>
            )}
          </ItemHeader>

          <div className="flex items-center justify-between gap-2">
            {lastMessage ? (
              <ItemDescription
                className={cn(
                  'line-clamp-1 flex-1 min-w-0',
                  hasUnread && 'text-foreground font-medium'
                )}
              >
                {lastMessage.type === 'image' ? t('messaging.imageMessage') : lastMessage.content}
              </ItemDescription>
            ) : (
              <ItemDescription className="italic">{t('messaging.noMessages')}</ItemDescription>
            )}

            {hasUnread && (
              <ItemActions>
                <Badge variant="default" className="h-5 min-w-5 px-1.5 text-xs shrink-0">
                  {(chat.unread_count ?? 0) > 99 ? '99+' : chat.unread_count}
                </Badge>
              </ItemActions>
            )}
          </div>

          {chat.contextable_type && (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">
              {t('messaging.via')}{' '}
              {chat.contextable_type === 'PlacementRequest'
                ? t('messaging.viaPlacementRequest')
                : t('messaging.viaPet')}
            </p>
          )}
        </ItemContent>
      </button>
    </Item>
  )
}

const ChatListItemSkeleton: React.FC = () => (
  <div className="flex items-start gap-3">
    <Skeleton className="h-12 w-12 rounded-full shrink-0" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3 w-2/3" />
    </div>
  </div>
)
