export interface StoredResendState {
  attempts?: number
  cooldownRemaining?: number
}

/**
 * Reads the resend counter and cooldown saved for `storageKey`. A field is absent when
 * nothing usable is stored for it, so callers can leave their current value alone.
 * Throws when storage is unavailable or holds invalid JSON.
 */
export function readStoredResendState(storageKey: string): StoredResendState {
  const raw = localStorage.getItem(storageKey)
  if (!raw) return {}

  const parsed = JSON.parse(raw) as { attempts?: number; cooldownUntil?: number }
  const state: StoredResendState = {}
  if (typeof parsed.attempts === 'number') state.attempts = parsed.attempts
  if (typeof parsed.cooldownUntil === 'number') {
    state.cooldownRemaining = Math.max(0, Math.ceil((parsed.cooldownUntil - Date.now()) / 1000))
  }
  return state
}
