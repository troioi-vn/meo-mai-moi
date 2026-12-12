import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import EmailVerificationPrompt from '@/components/auth/EmailVerificationPrompt'
import { PageContainer } from '@/components/layout/PageLayout'
import { useAuth } from '@/hooks/use-auth'

/** Asks for email verification instead of showing a page whose API would answer 403. */
export function VerifiedEmailGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation('auth')
  const { user, loadUser } = useAuth()

  // Only an explicit null means unverified: a profile cached by an older version may lack the field.
  if (user?.email_verified_at !== null) return children

  return (
    <PageContainer width="compact">
      <EmailVerificationPrompt
        email={user.email}
        message={t('verifyEmail.subtitle')}
        emailSent={false}
        onVerificationComplete={() => void loadUser()}
      />
    </PageContainer>
  )
}
