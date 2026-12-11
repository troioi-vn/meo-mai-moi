import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { Skeleton } from './skeleton'

export function SkeletonRegion({
  children,
  className,
  label,
  labelTestId,
}: {
  children: ReactNode
  className?: string
  label?: string
  labelTestId?: string
}) {
  const { t } = useTranslation('common')

  const statusId = useId()

  return (
    <>
      <span id={statusId} className="sr-only" role="status" data-testid={labelTestId}>
        {label ?? t('messages.loading')}
      </span>
      <div role="group" aria-labelledby={statusId} aria-busy="true" className={className}>
        {children}
      </div>
    </>
  )
}

export function SkeletonRows({
  className,
  rowClassName,
  label,
  count = 3,
  leading = false,
}: {
  className?: string
  rowClassName?: string
  label?: string
  count?: number
  leading?: boolean
}) {
  return (
    <SkeletonRegion
      label={label}
      className={cn('divide-y overflow-hidden rounded-lg border bg-card', className)}
    >
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cn('flex items-center gap-3 px-4 py-3', rowClassName)}>
          {leading && <Skeleton className="size-8 shrink-0 rounded-full" />}
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5 max-w-48" />
            <Skeleton className="h-3 w-4/5 max-w-64" />
          </div>
          <Skeleton className="h-4 w-12 shrink-0 sm:w-18" />
        </div>
      ))}
    </SkeletonRegion>
  )
}
