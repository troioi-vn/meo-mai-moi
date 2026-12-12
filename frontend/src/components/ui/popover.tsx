import * as React from 'react'
import { Popover as PopoverPrimitive, Slot } from 'radix-ui'

import { cn } from '@/lib/utils'

const PopoverTriggerRefContext =
  React.createContext<React.RefObject<HTMLButtonElement | null> | null>(null)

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

/**
 * Radix returns focus to the trigger once the close animation has ended. If the
 * user has opened another popover by then, that popover sees focus leave and
 * closes. Focus left on the page body, or on a dialog around the trigger, means
 * the user has not moved on.
 */
function hasFocusMovedOn(trigger: HTMLElement | null | undefined) {
  const active = trigger?.ownerDocument.activeElement
  return Boolean(trigger && active && !active.contains(trigger))
}

function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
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
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          if (hasFocusMovedOn(triggerRef?.current)) event.preventDefault()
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
