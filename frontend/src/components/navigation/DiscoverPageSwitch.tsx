import { ArrowLeftRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'

export function DiscoverPageSwitch({
  target,
  label,
}: {
  target: 'requests' | 'helpers'
  label: string
}) {
  return (
    <Button variant="ghost" size="sm" asChild className="gap-2 px-2 text-muted-foreground">
      <Link to={`/${target}`} aria-label={label} title={label}>
        <ArrowLeftRight className="h-4 w-4" />
        <span className="hidden sm:inline">{label}</span>
      </Link>
    </Button>
  )
}
