const STORAGE_KEY = 'scroll-positions'
const MAX_ENTRIES = 50

const read = (): Map<string, number> => {
  try {
    const stored = sessionStorage.getItem(STORAGE_KEY)
    return new Map(stored ? (JSON.parse(stored) as [string, number][]) : [])
  } catch {
    return new Map()
  }
}

let positions: Map<string, number> | null = null

export const getScrollPosition = (entry: string) => (positions ??= read()).get(entry)

export const setScrollPosition = (entry: string, top: number) => {
  positions ??= read()
  // Re-adding moves the entry to the end, so the oldest are dropped first.
  positions.delete(entry)
  positions.set(entry, top)
}

/** Called when the page goes away, to survive a reload. */
export const persistScrollPositions = () => {
  if (!positions) return
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify([...positions].slice(-MAX_ENTRIES)))
  } catch {
    // Without storage, positions last until the page reloads.
  }
}

/** Entries name private pages, so they go when the signed-in user does. */
export const clearScrollPositions = () => {
  positions = new Map()
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing was stored if storage is unavailable.
  }
}
