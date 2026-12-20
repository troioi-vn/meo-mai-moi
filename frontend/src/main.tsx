import { loadTelegramSdk } from './lib/telegram-sdk'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { routerBasename } from '@/lib/locale-url'
import App from './App'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './components/shared/theme-provider'
import { i18nReady } from './i18n'
import './lib/pwa-install-prompt' // Must listen before Chrome fires beforeinstallprompt
import './index.css'
// Note: Echo is lazy-loaded in useMessaging hook to avoid WebSocket errors when Reverb isn't running
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { queryClient, persistOptions } from '@/lib/query-cache'
import { setupOnlineManager } from '@/lib/online-manager'
import { setupHtmlLangSync } from '@/lib/html-lang-sync'
import { setupLocaleQueryInvalidation } from '@/lib/locale-query-invalidation'
import { processQueue, setupMediaUploadQueue } from '@/lib/media-upload-queue'
import { NotificationsProvider } from './contexts/NotificationProvider'
import { initPwaServiceWorker, stripFreshLoadMarker } from './pwa'
import { initializeGooglePlayTwaContext } from '@/lib/google-play-twa'
import { installGlobalErrorHandlers } from '@/lib/error-reporter'
import { installBrowserHistoryGuard } from '@/lib/browser-history-guard'

installGlobalErrorHandlers()
// Before the router reads the URL.
stripFreshLoadMarker()
initializeGooglePlayTwaContext()
// Register PWA service worker (kept out of tests by design).
initPwaServiceWorker()
setupOnlineManager()
setupMediaUploadQueue()
setupLocaleQueryInvalidation(queryClient)
setupHtmlLangSync()

const rootElement = document.getElementById('root')
if (rootElement) {
  void Promise.all([i18nReady, loadTelegramSdk()]).then(() => {
    installBrowserHistoryGuard()
    // A locale prefix is absorbed as the router basename, so every route path and
    // every <Link to="/..."> stays written unprefixed while the browser URL keeps
    // its /vi.
    ReactDOM.createRoot(rootElement).render(
      <BrowserRouter basename={routerBasename(window.location.pathname)}>
        <ThemeProvider defaultTheme="system" storageKey="vite-ui-theme">
          <PersistQueryClientProvider
            client={queryClient}
            persistOptions={persistOptions}
            onSuccess={() => {
              void processQueue()
            }}
          >
            <AuthProvider>
              <NotificationsProvider>
                <App />
              </NotificationsProvider>
            </AuthProvider>
          </PersistQueryClientProvider>
        </ThemeProvider>
      </BrowserRouter>
    )
  })
}
