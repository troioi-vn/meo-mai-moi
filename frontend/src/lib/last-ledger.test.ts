import { expect, it } from 'vite-plus/test'
import { clearAuthenticatedOfflineData } from './authenticated-offline-cleanup'
import { getLastLedgerId, setLastLedgerId } from './last-ledger'

it('forgets the last ledger when the signed-in user changes', async () => {
  setLastLedgerId(7)
  expect(getLastLedgerId()).toBe(7)

  await clearAuthenticatedOfflineData()

  expect(getLastLedgerId()).toBeNull()
})
