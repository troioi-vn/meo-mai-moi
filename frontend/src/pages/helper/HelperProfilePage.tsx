import { useTranslation } from 'react-i18next'
import { useGetHelperProfiles } from '@/api/generated/helper-profiles/helper-profiles'
import { useNavigate } from 'react-router-dom'
import { Home } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { LoadingState } from '@/components/ui/LoadingState'
import { ErrorState } from '@/components/ui/ErrorState'
import { HelperProfilesHeader } from '@/components/helper/profile-list/HelperProfilesHeader'
import { HelperProfileListItem } from '@/components/helper/profile-list/HelperProfileListItem'
import { PageContainer } from '@/components/layout/PageLayout'
import { PageEmptyState } from '@/components/layout/PageEmptyState'
import { isHelperProfileActiveStatus, type HelperProfile } from '@/types/helper-profile'

export default function HelperProfilePage() {
  const { t } = useTranslation('common')
  const navigate = useNavigate()
  const { data, isPending, isError, refetch } = useGetHelperProfiles()

  if (isPending) {
    return <LoadingState message={t('helperProfiles.loading')} />
  }

  if (isError) {
    return (
      <ErrorState
        error={t('helperProfiles.loadError')}
        onRetry={() => {
          void refetch()
        }}
      />
    )
  }

  // Cast to local HelperProfile type which has all needed fields
  const profiles = data as unknown as HelperProfile[]
  const openCreate = () => {
    void navigate('/helper/create')
  }

  if (profiles.length === 0) {
    return (
      <PageContainer>
        <PageEmptyState
          icon={Home}
          title={t('helperProfiles.noProfiles')}
          description={t('helperProfiles.noProfilesHint')}
          action={<Button onClick={openCreate}>{t('helperProfiles.createFirst')}</Button>}
        />
      </PageContainer>
    )
  }

  const activeProfiles = profiles.filter((p) => isHelperProfileActiveStatus(p.status))
  const archivedProfiles = profiles.filter((p) => p.status === 'archived')

  return (
    <div className="min-h-[calc(100vh-4rem)]">
      <main className="px-4 py-8">
        <div className="max-w-lg mx-auto space-y-6">
          <HelperProfilesHeader onCreate={openCreate} />
          <div className="space-y-6">
            {activeProfiles.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg font-semibold">
                    {t('helperProfiles.activeProfiles')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {activeProfiles.map((profile) => (
                    <HelperProfileListItem key={profile.id} profile={profile} />
                  ))}
                </CardContent>
              </Card>
            )}

            {archivedProfiles.length > 0 && (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg font-semibold">
                    {t('helperProfiles.archivedProfiles')}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {archivedProfiles.map((profile) => (
                    <HelperProfileListItem key={profile.id} profile={profile} />
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
