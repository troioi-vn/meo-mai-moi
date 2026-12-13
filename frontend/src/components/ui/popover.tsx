import * as React from 'react'
import { Popover as PopoverPrimitive, Slot } from 'radix-ui'

import { cn } from '@/lib/utils'

const PopoverTriggerRefContext =
  React.createContext<React.RefObject<HTMLButtonElement | null> | null>(null)
const finishFocusTracking = new WeakMap<EventTarget, () => boolean>()

function Popover({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  return (
    <PopoverTriggerRefContext value={triggerRef}>
      <PopoverPrimitive.Root data-slot="popover" {...props} />
    </PopoverTriggerRefContext>
  )
}

function PopoverTrigger(props: React.ComponentProps<typeof PopoverPrimitive.Trigger>) {
  const triggerRef = React.use(PopoverTriggerRefContext)
  return (
    <Slot.Root ref={triggerRef}>
      <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
    </Slot.Root>
  )
}

function trackFocus(content: HTMLElement, trigger: HTMLElement) {
  const { ownerDocument } = content
  let movedOn = false
  const handleFocus = (event: FocusEvent) => {
    const target = event.target
    if (!(target instanceof Node)) return
    if (content.contains(target) || target === trigger) {
      movedOn = false
    } else if (!target.contains(trigger)) {
      // The body or a dialog containing the trigger can receive fallback focus.
      movedOn = true
    }
  }

  // Keep listening until Radix's deferred close callback, even after the
  // content unmounts. Focus can move to a control that also closes in that gap.
  ownerDocument.addEventListener('focusin', handleFocus, true)
  finishFocusTracking.set(content, () => {
    ownerDocument.removeEventListener('focusin', handleFocus, true)
    finishFocusTracking.delete(content)
    return movedOn
  })
}

function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  const triggerRef = React.use(PopoverTriggerRefContext)
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 flex w-72 origin-(--radix-popover-content-transform-origin) flex-col gap-4 rounded-md bg-popover p-4 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95',
          className
        )}
        onOpenAutoFocus={(event) => {
          const content = event.currentTarget
          const trigger = triggerRef?.current
          if (content instanceof HTMLElement && trigger) {
            finishFocusTracking.get(content)?.()
            trackFocus(content, trigger)
          }
          onOpenAutoFocus?.(event)
        }}
        onCloseAutoFocus={(event) => {
          const content = event.currentTarget
          const movedOn = content && finishFocusTracking.get(content)?.()
          onCloseAutoFocus?.(event)
          const trigger = triggerRef?.current
          const active = trigger?.ownerDocument.activeElement
          if (movedOn || (trigger && active && !active.contains(trigger))) event.preventDefault()
        }}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

function PopoverAnchor({ ...props }: React.ComponentProps<typeof PopoverPrimitive.Anchor>) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

function PopoverHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="popover-header"
      className={cn('flex flex-col gap-1 text-sm', className)}
      {...props}
    />
  )
}

function PopoverTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return <div data-slot="popover-title" className={cn('font-medium', className)} {...props} />
}

function PopoverDescription({ className, ...props }: React.ComponentProps<'p'>) {
  return (
    <p
      data-slot="popover-description"
      className={cn('text-muted-foreground', className)}
      {...props}
    />
  )
}

export {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
}
