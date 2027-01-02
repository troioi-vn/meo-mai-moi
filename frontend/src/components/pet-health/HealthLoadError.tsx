import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'

/** Says the records are unavailable, so a failed request never reads as an empty history. */
export function HealthLoadError({ onRetry }: { onRetry: () => Promise<void> }) {
  const { t } = useTranslation('common')
  return (
    <div role="alert" className="text-sm text-muted-foreground">
      {t('errors.recordsNotLoaded')}
      <Button variant="link" size="sm" onClick={() => void onRetry()}>
        {t('actions.tryAgain')}
      </Button>
    </div>
  )
}
