import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { SkeletonRegion } from '@/components/ui/skeleton-layout'
import { cn } from '@/lib/utils'

function ProfileHeading({ publicView }: { publicView: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <Skeleton
        className={cn('shrink-0 rounded-full', publicView ? 'size-24' : 'size-20 sm:size-24')}
      />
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
            <ProfileHeading publicView />
          ) : (
            <>
              <Card>
                <CardContent>
                  <ProfileHeading publicView={false} />
                </CardContent>
              </Card>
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
