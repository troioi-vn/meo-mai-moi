import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { financeAreas, type FinanceArea } from '../finance-route'

export function FinanceOverviewSkeleton() {
  return (
    <div className="space-y-6">
      <Card size="sm" className="data-[size=sm]:py-3">
        <CardContent className="space-y-2 max-[359px]:group-data-[size=sm]/card:px-3 lg:grid lg:grid-cols-[2fr_1fr] lg:items-center lg:gap-6 lg:space-y-0">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:items-end">
            <div className="col-span-2 space-y-2 py-1 sm:col-span-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-32" />
            </div>
            {Array.from({ length: 2 }, (_, index) => (
              <div key={index} className="space-y-1 py-1">
                <Skeleton className="h-2.5 w-24 max-w-full" />
                <Skeleton className="h-2.5 w-20 max-w-full min-[360px]:h-3.5" />
              </div>
            ))}
          </div>
          <div className="space-y-1 border-t pt-2 pb-1 sm:pb-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pb-1 lg:pl-4">
            <Skeleton className="h-3 w-24 sm:hidden lg:block" />
            <Skeleton className="h-3 w-3/4 max-w-sm sm:h-4 lg:h-3" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    </div>
  )
}

export function FinanceWorkspaceSkeleton({ area }: { area: FinanceArea }) {
  return (
    <SkeletonRegion>
      <div className="mb-6 flex items-center gap-2">
        <Skeleton className="h-8 w-44 max-w-1/2" />
        <div className="ml-auto flex gap-2">
          <Skeleton className="size-9" />
          <Skeleton className="size-9" />
        </div>
      </div>
      <div className="mb-4 flex h-10 items-center gap-5 overflow-hidden border-b px-3">
        {financeAreas.map((item) => (
          <Skeleton key={item} className="h-4 w-14 shrink-0" />
        ))}
      </div>
      {area === 'overview' ? (
        <FinanceOverviewSkeleton />
      ) : (
        <Card>
          <CardContent className="space-y-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-36 w-full" />
          </CardContent>
        </Card>
      )}
    </SkeletonRegion>
  )
}
