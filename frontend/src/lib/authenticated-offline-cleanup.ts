import { clearCachedAuthIdentity } from '@/lib/auth-identity-cache'
import { clearLastLedgerId } from '@/lib/last-ledger'
import { clearMediaUploadQueue } from '@/lib/media-upload-queue'
import { clearPrivateMediaCache } from '@/lib/private-media-cache'
import { clearOfflineCache } from '@/lib/query-cache'
import { clearScrollPositions } from '@/lib/scroll-positions'
import { clearOperations } from '@/offline/operations'

/**
 * Clears all private offline stores for the signed-in user.
 * Called on logout, account deletion, 401 cleanup, and authenticated user switch.
 */
export async function clearAuthenticatedOfflineData(): Promise<void> {
  await clearOfflineCache()
  await clearMediaUploadQueue()
  await clearOperations()
  await clearPrivateMediaCache()
  clearLastLedgerId()
  clearScrollPositions()
  clearCachedAuthIdentity()
}
