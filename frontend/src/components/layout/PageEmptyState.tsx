import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'

interface PageEmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action: ReactNode
  heading?: 'h1' | 'h2'
}

export function PageEmptyState({
  icon: Icon,
  title,
  description,
  action,
  heading: Heading = 'h1',
}: PageEmptyStateProps) {
  return (
    <Empty className="px-2 pt-16">
      <EmptyHeader className="max-w-64 sm:max-w-sm">
        <EmptyMedia variant="icon">
          <Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <Heading>{title}</Heading>
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {action}
    </Empty>
  )
}
