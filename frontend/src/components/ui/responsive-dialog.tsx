import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { XIcon } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDirtyFormState } from '@/hooks/use-app-update'
import { useDraftHistoryGuard } from '@/hooks/use-draft-history-guard'
import { cn } from '@/lib/utils'

interface ResponsiveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  className?: string
  routeDriven?: boolean
  dirty?: boolean
  busy?: boolean
  children: ReactNode
  footer?: ReactNode
}

export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  className,
  routeDriven = false,
  dirty = false,
  busy = false,
  children,
  footer,
}: ResponsiveDialogProps) {
  const { t } = useTranslation('common')
  const content = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLElement>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  if (!open && confirmDiscard) setConfirmDiscard(false)
  useDirtyFormState(open && dirty)
  const historyGuard = useDraftHistoryGuard({
    open,
    busy,
    dirty,
    onBackRequested: () => {
      setConfirmDiscard(true)
    },
  })

  useEffect(() => {
    const viewport = window.visualViewport
    if (!open || !viewport) return

    const update = () => {
      if (viewport.scale !== 1) return
      // Mobile keyboards can shrink the visual viewport while fixed elements use the layout viewport.
      const bottom = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      content.current?.style.setProperty('--sheet-viewport-height', `${String(viewport.height)}px`)
      content.current?.style.setProperty('--sheet-viewport-bottom', `${String(bottom)}px`)

      const scrollArea = body.current
      const focused = document.activeElement
      if (
        viewport.height < window.innerHeight &&
        scrollArea &&
        focused &&
        scrollArea.contains(focused)
      ) {
        const fieldBounds = focused.getBoundingClientRect()
        const bodyBounds = scrollArea.getBoundingClientRect()
        if (fieldBounds.bottom > bodyBounds.bottom) {
          scrollArea.scrollTop += fieldBounds.bottom - bodyBounds.bottom + 8
        } else if (fieldBounds.top < bodyBounds.top) {
          scrollArea.scrollTop += fieldBounds.top - bodyBounds.top - 8
        }
      }
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [open])

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen || busy) return
          if (dirty) {
            setConfirmDiscard(true)
          } else {
            onOpenChange(false)
          }
        }}
      >
        <DialogContent
          ref={content}
          data-hides-bottom-nav
          {...(!description && { 'aria-describedby': undefined })}
          showCloseButton={false}
          overlayClassName="motion-reduce:animate-none!"
          onOpenAutoFocus={(event) => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null
            if (window.matchMedia('(width < 768px)').matches) {
              event.preventDefault()
              heading.current?.focus()
            }
          }}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault()
              opener.current.focus({ preventScroll: true })
            }
          }}
          className={cn(
            'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 motion-reduce:animate-none!',
            'max-md:inset-x-0 max-md:top-auto max-md:bottom-[var(--sheet-viewport-bottom,0px)] max-md:max-h-[calc(var(--sheet-viewport-height,100dvh)-max(0.75rem,env(safe-area-inset-top,0px)))] max-md:max-w-none max-md:translate-none max-md:rounded-b-none max-md:rounded-t-xl max-md:transition-none',
            'max-md:data-open:zoom-in-100 max-md:data-open:slide-in-from-bottom-full max-md:data-closed:zoom-out-100 max-md:data-closed:slide-out-to-bottom-full',
            className
          )}
        >
          <DialogHeader className="shrink-0 px-4 pt-4 pr-14 pb-3 md:px-6 md:pt-6 md:pr-16 md:pb-4">
            <DialogTitle ref={heading} tabIndex={-1} className="text-base outline-none">
              {title}
            </DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          <div
            ref={body}
            inert={busy}
            className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-1 pb-4 md:px-6 md:pb-6"
          >
            {children}
          </div>
          {footer && (
            <div className="shrink-0 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] max-md:[&_button]:min-h-11 md:px-6 md:pb-4">
              {footer}
            </div>
          )}
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="absolute top-2 right-2 size-11 md:top-3 md:right-3 md:size-10"
              aria-label={t('actions.close')}
              disabled={busy}
            >
              <XIcon />
            </Button>
          </DialogClose>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={open && confirmDiscard}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) historyGuard.cancelBack()
          setConfirmDiscard(nextOpen)
        }}
      >
        <AlertDialogContent className="motion-reduce:animate-none!">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('discardChanges.title')}</AlertDialogTitle>
            <AlertDialogDescription>{t('discardChanges.description')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('actions.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                setConfirmDiscard(false)
                // A routed editor already closes when the browser changes entries.
                if (!historyGuard.continueBack() || !routeDriven) onOpenChange(false)
              }}
            >
              {t('discardChanges.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
