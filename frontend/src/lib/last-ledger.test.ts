import { expect, it } from 'vite-plus/test'
import { clearAuthenticatedOfflineData } from './authenticated-offline-cleanup'
import { getLastLedgerId, setLastLedgerId } from './last-ledger'

it('clears the last ledger with the other private data', async () => {
  setLastLedgerId(7)
  expect(getLastLedgerId()).toBe(7)

  await clearAuthenticatedOfflineData()

  expect(getLastLedgerId()).toBeNull()
})
