const STORAGE_KEY = 'finance-last-ledger'

/** The ledger last opened on this device. It may no longer exist or be accessible. */
export const getLastLedgerId = (): number | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored === null ? null : Number(stored)
  } catch {
    return null
  }
}

export const setLastLedgerId = (ledgerId: number) => {
  try {
    localStorage.setItem(STORAGE_KEY, String(ledgerId))
  } catch {
    // Storage can be unavailable; Finances then opens the first ledger.
  }
}

export const clearLastLedgerId = () => {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing was stored if storage is unavailable.
  }
}
