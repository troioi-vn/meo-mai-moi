import { expect, it } from 'vite-plus/test'
import { clearAuthenticatedOfflineData } from './authenticated-offline-cleanup'
import { getLastLedgerId, setLastLedgerId } from './last-ledger'
import { getScrollPosition, persistScrollPositions, setScrollPosition } from './scroll-positions'

it('clears the last ledger with the other private data', async () => {
  setLastLedgerId(7)
  expect(getLastLedgerId()).toBe(7)

  await clearAuthenticatedOfflineData()

  expect(getLastLedgerId()).toBeNull()
})

it('clears scroll positions, in memory and in storage', async () => {
  setScrollPosition('key:/finance/7/accounts', 300)
  persistScrollPositions()
  expect(sessionStorage.getItem('scroll-positions')).toContain('/finance/7')

  await clearAuthenticatedOfflineData()

  expect(getScrollPosition('key:/finance/7/accounts')).toBeUndefined()
  expect(sessionStorage.getItem('scroll-positions')).toBeNull()
})
