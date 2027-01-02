import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { MessageCircle, Printer, Share2 } from 'lucide-react'
import type { PlacementRequestDetail } from '@/types/placement'
import { formatStatus } from '@/types/placement'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AppBreadcrumbs } from '@/components/layout/PageLayout'
import { toast } from '@/lib/i18n-toast'
import { RequestQrDialog } from './RequestQrDialog'
import { getStatusBadgeVariant } from './utils'

interface RequestDetailHeaderProps {
  request: PlacementRequestDetail
  petCity?: string | null
  /**
   * Owner-layout QR tools. Poster visibility uses its own server-derived
   * capability, including for Group members who retain the helper layout.
   */
  showOwnerTools?: boolean
  variant?: 'standard' | 'discovery'
}

/**
 * Sharing this page is the whole point of it existing — owners spread the link
 * and adopters arrive through it — but until now there was no way to do it from
 * inside the app. navigator.share is the native sheet on the phones that QR
 * scans land on; everything else falls back to the clipboard.
 */
export function RequestDetailHeader({
  request,
  petCity,
  showOwnerTools = false,
  variant = 'standard',
}: RequestDetailHeaderProps) {
  const { t } = useTranslation(['common', 'placement'])

  const handleShare = () => {
    const url = window.location.href
    const title = t('placement:requestTypes.' + request.request_type, {
      defaultValue: request.request_type,
    })

    if (typeof navigator.share === 'function') {
      // Rejects when the user dismisses the sheet, which is not an error.
      void navigator.share({ title: `${request.pet.name} — ${title}`, url }).catch(() => undefined)
      return
    }

    void navigator.clipboard
      .writeText(url)
      .then(() => {
        toast.success('common:sharing.linkCopied')
      })
      .catch(() => {
        toast.error('common:errors.generic')
      })
  }

  const breadcrumbs = (
    <AppBreadcrumbs
      className="mb-0"
      items={[
        { label: t('requestDetail.breadcrumb.requests'), to: '/requests' },
        { label: request.pet.name, to: `/pets/${String(request.pet.id)}/view` },
        { label: t('requestDetail.breadcrumb.request', { id: request.id }) },
      ]}
    />
  )

  // Same audience as the QR: whoever is spreading the listing, not the adopter
  // already reading it.
  const posterButton = (
    <Button variant="outline" size="sm" asChild>
      <Link to={`/requests/${String(request.id)}/poster`}>
        <Printer className="mr-1 h-4 w-4" />
        {t('placement:poster.action')}
      </Link>
    </Button>
  )

  const shareButton = (
    <Button variant="outline" size="sm" onClick={handleShare}>
      <Share2 className="mr-1 h-4 w-4" />
      {t('sharing.shareRequest')}
    </Button>
  )

  if (variant === 'discovery') {
    return (
      <div className="mb-4 flex flex-wrap items-center justify-end gap-3 md:justify-between">
        {breadcrumbs}
        {shareButton}
        {request.available_actions.can_print_poster && request.status === 'open' && posterButton}
      </div>
    )
  }

  // Flatten the wrappers on phones so the action row sticks within the page.
  return (
    <div className="contents md:sticky md:top-(--app-header-height) md:z-10 md:-mx-4 md:mb-6 md:block md:border-b md:bg-background/95 md:px-4 md:pb-4 md:backdrop-blur md:supports-backdrop-filter:bg-background/60">
      <div className="hidden md:mb-3 md:block">{breadcrumbs}</div>

      <div className="contents md:flex md:items-center md:justify-between md:gap-4">
        <div className="flex items-center gap-4">
          {request.pet.photo_url && (
            <img
              src={request.pet.photo_url}
              alt={request.pet.name}
              className="h-12 w-12 rounded-full object-cover"
            />
          )}
          <div>
            <h1 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xl font-bold">
              <span data-screen-title-text>{request.pet.name}</span>{' '}
              <span className="text-base font-normal text-muted-foreground">
                {t(`placement:requestTypes.${request.request_type}`, {
                  defaultValue: request.request_type,
                })}
              </span>{' '}
              <Badge variant={getStatusBadgeVariant(request.status)}>
                {t(`placement:status.${request.status}`, {
                  defaultValue: formatStatus(request.status),
                })}
              </Badge>
            </h1>
            <p className="text-sm text-muted-foreground">
              {[petCity, request.pet.country].filter(Boolean).join(', ')}
            </p>
          </div>
        </div>

        <div className="sticky top-(--app-header-height) z-10 -mx-4 mb-6 flex flex-wrap items-center justify-end gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur supports-backdrop-filter:bg-background/60 md:static md:mx-0 md:mb-0 md:flex-nowrap md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none md:supports-backdrop-filter:bg-transparent">
          {shareButton}
          {/* A closed listing is unreadable to whoever scans the sheet, so there
              is nothing worth printing. */}
          {request.available_actions.can_print_poster && request.status === 'open' && posterButton}
          {showOwnerTools && (
            <RequestQrDialog url={window.location.href} petName={request.pet.name} />
          )}
          {request.chat_id && (
            <Button variant="outline" size="sm" asChild>
              <Link to={`/messages/${String(request.chat_id)}`}>
                <MessageCircle className="h-4 w-4 mr-1" />
                {t('requestDetail.chat')}
              </Link>
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
