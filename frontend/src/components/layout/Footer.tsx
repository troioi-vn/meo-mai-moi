import { useTranslation } from 'react-i18next'
import { Heart } from 'lucide-react'
import { isGooglePlayTwa } from '@/lib/google-play-twa'
import { cn } from '@/lib/utils'

export function ProjectLinks() {
  return (
    <div className="flex items-center gap-4">
      <a
        href="https://github.com/troioi-vn/meo-mai-moi"
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        GitHub
      </a>
      {!isGooglePlayTwa() && (
        <a
          href="https://www.patreon.com/catarchy"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors inline-flex items-center gap-1"
        >
          <Heart className="size-3.5" />
          Patreon
        </a>
      )}
    </div>
  )
}

export function Footer({ className }: { className?: string }) {
  const { t } = useTranslation('common')

  return (
    <footer className={cn('w-full border-t py-6 px-4', className)}>
      <div className="container mx-auto flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
        <p className="text-sm font-medium text-muted-foreground">{t('app.name')}</p>
        <ProjectLinks />
      </div>
    </footer>
  )
}
