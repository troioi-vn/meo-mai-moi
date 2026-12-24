import {
  Routes,
  createRoutesFromChildren,
  Route,
  Navigate,
  useLocation,
  useMatch,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { useEffect, useLayoutEffect, useRef, lazy, Suspense, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/hooks/use-auth'
import { useOfflinePetSession } from '@/hooks/use-offline-pet-session'
import { BRAND_TITLE, usePageTitle } from '@/hooks/use-page-title'
import { toast } from '@/lib/i18n-toast'
import { Toaster } from '@/components/ui/sonner'
import MainNav from '@/components/layout/MainNav'
import { BottomNav } from '@/components/layout/BottomNav'
import { VerifiedEmailGate } from '@/components/auth/VerifiedEmailGate'
import { Footer } from '@/components/layout/Footer'
import { RouteErrorBoundary } from '@/components/layout/RouteErrorBoundary'
import { OfflineAwareRoute } from '@/components/layout/OfflineAwareRoute'
import { BannedReadOnlyBanner } from '@/components/layout/BannedReadOnlyBanner'
import { InAppBrowserPrompt } from '@/components/layout/InAppBrowserPrompt'
import { usePwaUpdate } from '@/hooks/use-pwa-update'
import { useScrollMemory } from '@/hooks/use-scroll-memory'
import { useVersionCheck } from '@/hooks/use-version-check'
import { currentDestination } from '@/lib/auth-destination'
import { useTelegramMiniAppAuth } from '@/hooks/use-telegram-miniapp-auth'
import { PageLoadingSpinner } from '@/components/ui/page-loading-spinner'
import { StorageUpgradeDialog } from '@/components/storage/StorageUpgradeDialog'
import { UmamiAnalytics } from '@/components/analytics/UmamiAnalytics'
import { isPremiumUser } from '@/lib/premium-user'
import { STORAGE_LIMIT_EXCEEDED_EVENT } from '@/lib/storage-limit'
import { useSyncStatus } from '@/hooks/use-sync-status'
import { AppUpdateProvider } from '@/contexts/app-update-context'
import {
  invitePath,
  readPendingResourceInvitationToken,
} from '@/lib/resource-invitation-continuation'

// Eager-loaded offline-critical pet routes (must work without lazy chunk fetch)
import MyPetsPage from './pages/pets/MyPetsPage'
import CreatePetPage from './pages/pets/CreatePetPage'
import PetProfilePage from './pages/pets/PetProfilePage'
import PetPublicProfilePage from './pages/pets/PetPublicProfilePage'

// Lazy loaded components
const LoginPage = lazy(() => import('./pages/auth/LoginPage'))
const RegisterPage = lazy(() => import('./pages/auth/RegisterPage'))
const McpConnectPage = lazy(() => import('./pages/auth/McpConnectPage'))
const EmailVerificationPage = lazy(() => import('./pages/auth/EmailVerificationPage'))
const ForgotPasswordPage = lazy(() => import('./pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazy(() => import('./pages/auth/ResetPasswordPage'))
const AccountPasswordPage = lazy(() => import('./pages/settings/AccountPasswordPage'))
const TareWeightPage = lazy(() => import('./pages/settings/TareWeightPage'))
const SyncSettingsPage = lazy(() => import('./pages/settings/SyncSettingsPage'))
const PlacementPosterPage = lazy(
  () => import('./pages/placement/request-poster/PlacementPosterPage')
)
/** Declared once: the <Route> below and the chrome check both read it. */
const POSTER_ROUTE_PATH = '/requests/:id/poster'
const ResourceInvitationPage = lazy(() => import('./pages/invitations/ResourceInvitationPage'))
const GroupsListPage = lazy(() => import('./pages/groups/GroupsListPage'))
const GroupDetailPage = lazy(() => import('./pages/groups/GroupDetailPage'))
const GroupSettingsPage = lazy(() => import('./pages/groups/GroupSettingsPage'))
const FinancePage = lazy(() => import('./pages/finance/FinancePage'))
const SettingsPage = lazy(() => import('./pages/settings/SettingsPage'))
const DeveloperPage = lazy(() => import('./pages/developer/DeveloperPage'))
const HelperProfilePage = lazy(() => import('./pages/helper/HelperProfilePage'))
const HelperProfileEditPage = lazy(() => import('./pages/helper/HelperProfileEditPage'))
const CreateHelperProfilePage = lazy(() => import('./pages/helper/CreateHelperProfilePage'))
const HelperProfileViewPage = lazy(() => import('./pages/helper/HelperProfileViewPage'))
const PublicHelperProfilesPage = lazy(() => import('./pages/helper/PublicHelperProfilesPage'))
const PublicHelperProfileViewPage = lazy(() => import('./pages/helper/PublicHelperProfileViewPage'))
const LandingPage = lazy(() => import('./pages/LandingPage'))
const NotFoundPage = lazy(() => import('./pages/errors/NotFoundPage'))
const RequestsPage = lazy(() => import('./pages/placement/RequestsPage'))
const RequestDetailPage = lazy(() => import('./pages/placement/RequestDetailPage'))
const MessagesPage = lazy(() => import('./pages/messages/MessagesPage'))
const NotificationsPage = lazy(() => import('./pages/notifications/NotificationsPage'))
const HabitsPage = lazy(() => import('./pages/habits/HabitsPage'))
const HabitDetailPage = lazy(() => import('./pages/habits/HabitDetailPage'))
const LitterDetailPage = lazy(() => import('./pages/litters/LitterDetailPage'))

import './App.css'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isLoading, isAuthenticated } = useAuth()
  const { hasOfflinePetSession } = useOfflinePetSession()
  const location = useLocation()
  if (isLoading) {
    return <PageLoadingSpinner />
  }
  if (isAuthenticated || hasOfflinePetSession) {
    return <>{children}</>
  }

  const redirect = encodeURIComponent(currentDestination(location))
  return <Navigate to={`/login?redirect=${redirect}`} replace />
}

export { PrivateRoute }

function LegacyPetInvitationRedirect() {
  const { token } = useParams<{ token: string }>()

  return <Navigate to={token ? invitePath(token) : '/'} replace />
}

function OfflinePrivateRoute({ children }: { children: React.ReactNode }) {
  return (
    <PrivateRoute>
      <OfflineAwareRoute>{children}</OfflineAwareRoute>
    </PrivateRoute>
  )
}

// Home page: shows MyPetsPage for authenticated users, MainPage for guests
function HomePage() {
  const { isLoading, isAuthenticated } = useAuth()
  const { hasOfflinePetSession } = useOfflinePetSession()
  const { t } = useTranslation('common')
  const showMyPets = isAuthenticated || hasOfflinePetSession
  usePageTitle(isLoading ? undefined : showMyPets ? BRAND_TITLE : t('seo.landing'))

  if (isLoading) {
    return <PageLoadingSpinner />
  }

  return showMyPets ? (
    <VerifiedEmailGate>
      <MyPetsPage />
    </VerifiedEmailGate>
  ) : (
    <LandingPage />
  )
}

function ResetRouteTitle() {
  const { pathname } = useLocation()
  const previousPathname = useRef(pathname)

  useLayoutEffect(() => {
    if (previousPathname.current !== pathname) {
      document.title = BRAND_TITLE
      previousPathname.current = pathname
    }
  }, [pathname])

  return null
}

function routeElements() {
  return (
    <>
      <Route path="/" element={<HomePage />} />
      <Route
        path="/requests"
        element={
          <OfflineAwareRoute>
            <RequestsPage />
          </OfflineAwareRoute>
        }
      />
      {/* One city's listings: the page a search for a pet nearby lands on. */}
      <Route
        path="/requests/in/:country/:city"
        element={
          <OfflineAwareRoute>
            <RequestsPage />
          </OfflineAwareRoute>
        }
      />
      <Route
        path="/requests/:id"
        element={
          <OfflineAwareRoute>
            <RequestDetailPage />
          </OfflineAwareRoute>
        }
      />
      {/* Print view of the listing above. Public, because spreading a listing
          is the point and the data it shows is already on the public page. */}
      <Route path={POSTER_ROUTE_PATH} element={<PlacementPosterPage />} />

      {/* Pet routes */}
      <Route path="/invite/:token" element={<ResourceInvitationPage />} />
      <Route path="/pets/invite/:token" element={<LegacyPetInvitationRedirect />} />
      <Route path="/pets/:id" element={<PetProfilePage />} />
      <Route path="/pets/:id/view" element={<PetPublicProfilePage />} />

      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/mcp-connect" element={<McpConnectPage />} />
      <Route path="/email/verify/:id/:hash" element={<EmailVerificationPage />} />
      <Route path="/email/verify" element={<EmailVerificationPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/password/reset/:token" element={<ResetPasswordPage />} />
      <Route
        path="/settings/sync"
        element={
          <OfflinePrivateRoute>
            <SyncSettingsPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/settings/tare-weight"
        element={
          <OfflinePrivateRoute>
            <TareWeightPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/settings/*"
        element={
          <PrivateRoute>
            <SettingsPage />
          </PrivateRoute>
        }
      />
      <Route
        path="/developer"
        element={
          <OfflinePrivateRoute>
            <DeveloperPage />
          </OfflinePrivateRoute>
        }
      />

      {/* Pet routes */}
      <Route
        path="/pets/create"
        element={
          <PrivateRoute>
            <CreatePetPage />
          </PrivateRoute>
        }
      />
      {/* Redirect old /account/pets routes */}
      <Route path="/account/pets" element={<Navigate to="/" replace />} />
      <Route path="/account/pets/create" element={<Navigate to="/pets/create" replace />} />
      <Route
        path="/account/password"
        element={
          <OfflinePrivateRoute>
            <AccountPasswordPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/groups"
        element={
          <OfflinePrivateRoute>
            <GroupsListPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/finance/:ledgerId?/:area?"
        element={
          <PrivateRoute>
            <VerifiedEmailGate>
              <FinancePage />
            </VerifiedEmailGate>
          </PrivateRoute>
        }
      />
      <Route
        path="/groups/:groupId/settings"
        element={
          <OfflinePrivateRoute>
            <GroupSettingsPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/groups/:groupId"
        element={
          <OfflinePrivateRoute>
            <GroupDetailPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <OfflinePrivateRoute>
            <NotificationsPage />
          </OfflinePrivateRoute>
        }
      />
      {/* Habit routes are reachable offline (like pets) so cached habit data and
          queued day check-ins/edits keep working; they are not wrapped in
          OfflineAwareRoute. */}
      <Route
        path="/habits"
        element={
          <PrivateRoute>
            <VerifiedEmailGate>
              <HabitsPage />
            </VerifiedEmailGate>
          </PrivateRoute>
        }
      />
      <Route
        path="/habits/:id"
        element={
          <PrivateRoute>
            <VerifiedEmailGate>
              <HabitDetailPage />
            </VerifiedEmailGate>
          </PrivateRoute>
        }
      />
      <Route
        path="/habits/:id/edit"
        element={
          <PrivateRoute>
            <VerifiedEmailGate>
              <HabitDetailPage />
            </VerifiedEmailGate>
          </PrivateRoute>
        }
      />
      <Route
        path="/helper"
        element={
          <OfflinePrivateRoute>
            <HelperProfilePage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/helper/create"
        element={
          <OfflinePrivateRoute>
            <CreateHelperProfilePage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/helper/:id/edit"
        element={
          <OfflinePrivateRoute>
            <HelperProfileEditPage />
          </OfflinePrivateRoute>
        }
      />
      <Route path="/helper/:id" element={<HelperProfileViewPage />} />
      <Route path="/helpers" element={<PublicHelperProfilesPage />} />
      <Route path="/helpers/:id" element={<PublicHelperProfileViewPage />} />

      <Route
        path="/litters/:id"
        element={
          <PrivateRoute>
            <LitterDetailPage />
          </PrivateRoute>
        }
      />

      {/* Messages routes */}
      <Route
        path="/messages"
        element={
          <OfflinePrivateRoute>
            <MessagesPage />
          </OfflinePrivateRoute>
        }
      />
      <Route
        path="/messages/:chatId"
        element={
          <OfflinePrivateRoute>
            <MessagesPage />
          </OfflinePrivateRoute>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </>
  )
}

const routes = routeElements()
const analyticsRoutes = createRoutesFromChildren(routes)

export function AppRoutes() {
  return <Routes>{routes}</Routes>
}

function AppContent() {
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated, user } = useAuth()
  const { hasOfflinePetSession } = useOfflinePetSession()
  const [main, setMain] = useState<HTMLElement | null>(null)
  const { t } = useTranslation()
  const isMessagesRoute = location.pathname.startsWith('/messages')
  const isConnectorRoute = location.pathname.startsWith('/mcp-connect')
  // The poster is meant to leave the browser on paper, so it gets no chrome.
  // Matched with the same literal the <Route> uses, so renaming the route cannot
  // leave chrome switched back on.
  const isPosterRoute = useMatch(POSTER_ROUTE_PATH) !== null
  const loginParams = new URLSearchParams(location.search)
  const onboarding =
    location.pathname === '/login' &&
    (loginParams.has('onboarding') || loginParams.has('telegram_restart'))
  const botChoice =
    location.pathname === '/login' ? (loginParams.get('telegram_choice') ?? undefined) : undefined
  const wasAuthenticated = useRef(isAuthenticated)
  const [isStorageUpgradeDialogOpen, setIsStorageUpgradeDialogOpen] = useState(false)

  // When user becomes authenticated, resume a pending resource invitation from storage
  useEffect(() => {
    if (!wasAuthenticated.current && isAuthenticated) {
      const pendingToken = readPendingResourceInvitationToken()
      const hasDestination = new URLSearchParams(location.search).has('redirect')
      if (
        !onboarding &&
        !hasDestination &&
        pendingToken &&
        !location.pathname.startsWith('/invite/')
      ) {
        void navigate(invitePath(pendingToken), { replace: true })
      }
    }
    wasAuthenticated.current = isAuthenticated
  }, [isAuthenticated, location.pathname, location.search, navigate, onboarding])

  useScrollMemory()

  // PWA update notification handler
  usePwaUpdate()

  // API version mismatch detection — prompts reload when backend deploys a new version
  useVersionCheck()

  // Offline mutation sync notifications and deferred photo uploads
  useSyncStatus()

  // Auto-authenticate when running inside Telegram Mini App
  const { isAuthenticating } = useTelegramMiniAppAuth({
    botChoice,
    autoAuthenticate: !onboarding,
    destination: currentDestination(location),
    onAuthenticated: (path) => {
      if (botChoice || location.pathname === '/register') void navigate(path, { replace: true })
    },
    onOnboarding: (token, path) => {
      const params = new URLSearchParams({ onboarding: token, redirect: path })
      void navigate('/login?' + params.toString(), { replace: true })
    },
  })

  const hideChrome =
    isConnectorRoute || isPosterRoute || onboarding || !!botChoice || isAuthenticating

  // Show a toast if redirected with verified=1 (run after mount so Toaster is present)
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(location.search)
    if (params.get('verified') === '1') {
      toast.success(t('common:messages.emailVerified'))
      params.delete('verified')
      const hash = location.hash || ''
      const newUrl = `${location.pathname}${params.toString() ? `?${params.toString()}` : ''}${hash}`
      // Keep the state: the router stores its position in the history there.
      window.history.replaceState(window.history.state, '', newUrl)
    }
  }, [location.pathname, location.search, location.hash, t])

  useEffect(() => {
    const onStorageLimitExceeded = () => {
      if (isPremiumUser(user)) {
        return
      }
      setIsStorageUpgradeDialogOpen(true)
    }

    window.addEventListener(STORAGE_LIMIT_EXCEEDED_EVENT, onStorageLimitExceeded)

    return () => {
      window.removeEventListener(STORAGE_LIMIT_EXCEEDED_EVENT, onStorageLimitExceeded)
    }
  }, [user])

  return (
    <div className="flex min-h-screen flex-col pb-(--app-bottom-nav-clearance)">
      <UmamiAnalytics routes={analyticsRoutes} />
      {!hideChrome && <MainNav main={main} showAuthenticatedChrome={hasOfflinePetSession} />}
      {!hideChrome && <BannedReadOnlyBanner />}
      {!hideChrome && <InAppBrowserPrompt />}
      <main ref={setMain} className={`flex-1 ${hideChrome ? '' : 'pt-(--app-header-height)'}`}>
        <ResetRouteTitle />
        <RouteErrorBoundary>
          <Suspense fallback={<PageLoadingSpinner />}>
            {isAuthenticating ? <PageLoadingSpinner /> : <AppRoutes />}
          </Suspense>
        </RouteErrorBoundary>
      </main>
      {!isMessagesRoute && !hideChrome && (
        <Footer className={hasOfflinePetSession ? 'hidden md:block' : undefined} />
      )}
      {!hideChrome && <BottomNav showAuthenticatedChrome={hasOfflinePetSession} />}
      <StorageUpgradeDialog
        open={isStorageUpgradeDialogOpen}
        onOpenChange={setIsStorageUpgradeDialogOpen}
      />
      <Toaster
        offset={{ bottom: 'calc(var(--app-bottom-nav-clearance) + 1.5rem)' }}
        mobileOffset={{ bottom: 'calc(var(--app-bottom-nav-clearance) + 1rem)' }}
      />
    </div>
  )
}

export default function App() {
  return (
    <AppUpdateProvider>
      <AppContent />
    </AppUpdateProvider>
  )
}
