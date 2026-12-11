import type { ReactNode } from 'react'
import { Card, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { cn } from '@/lib/utils'

export function PetCardGrid({
  children,
  compact = false,
  className,
}: {
  children: ReactNode
  compact?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'grid',
        compact
          ? 'grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8'
          : 'grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
        className
      )}
    >
      {children}
    </div>
  )
}

export function PetCardGridSkeleton({
  compact = false,
  className,
  label,
  labelTestId,
}: {
  compact?: boolean
  className?: string
  label: string
  labelTestId?: string
}) {
  return (
    <SkeletonRegion label={label} labelTestId={labelTestId}>
      <PetCardGrid compact={compact} className={className}>
        {Array.from({ length: compact ? 8 : 4 }, (_, index) =>
          compact ? (
            <div key={index} className="overflow-hidden rounded-lg border bg-card shadow-sm">
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="space-y-1.5 p-2">
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-2.5 w-1/2" />
              </div>
            </div>
          ) : (
            <Card key={index} className="gap-0 rounded-lg pt-0 shadow-sm">
              <Skeleton className="aspect-square w-full rounded-none" />
              <CardHeader className="space-y-2 pt-4">
                <Skeleton className="h-6 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-5 w-1/3 rounded-full" />
              </CardHeader>
            </Card>
          )
        )}
      </PetCardGrid>
    </SkeletonRegion>
  )
}
