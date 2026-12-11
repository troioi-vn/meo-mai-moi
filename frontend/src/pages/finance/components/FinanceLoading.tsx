import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { financeAreas, type FinanceArea } from '../finance-route'

export function FinanceOverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card key={index}>
            <CardContent className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-6 w-32" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Skeleton className="h-4 w-3/4 max-w-sm" />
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
