import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { cn } from '@/lib/utils'

function ProfileHeading() {
  return (
    <div className="flex items-center gap-4">
      <Skeleton className="size-24 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-2">
        <Skeleton className="h-7 w-3/4 max-w-40" />
        <Skeleton className="h-4 w-1/2 max-w-24" />
        <Skeleton className="h-4 w-1/3 max-w-16" />
      </div>
    </div>
  )
}

export function PetProfileSkeleton({
  label,
  publicView = false,
}: {
  label: string
  publicView?: boolean
}) {
  return (
    <SkeletonRegion label={label} className="min-h-[calc(100vh-4rem)] px-4 pb-8">
      <div className={cn('mx-auto', publicView ? 'max-w-lg' : 'max-w-5xl')}>
        <div className="h-11 pt-4">
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="space-y-6">
          {publicView ? (
            <ProfileHeading />
          ) : (
            <>
              <div className="grid items-start gap-4 md:grid-cols-[minmax(0,4fr)_minmax(0,3fr)] md:gap-6">
                <Skeleton className="aspect-[4/3] rounded-xl md:aspect-[5/4]" />
                <div className="space-y-3 md:px-2 md:py-4">
                  <Skeleton className="h-5 w-28" />
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
              <div className="flex h-11 items-center gap-4 border-b px-2">
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-4 w-14" />
              </div>
            </>
          )}
          <Card>
            <CardContent className="space-y-4">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-3/4 max-w-64" />
              <Skeleton className="h-4 w-1/2 max-w-40" />
            </CardContent>
          </Card>
        </div>
      </div>
    </SkeletonRegion>
  )
}
