import { useMemo, useSyncExternalStore } from 'react'

const shallowEqual = (left: object, right: object): boolean => {
  const leftKeys = Object.keys(left)
  if (leftKeys.length !== Object.keys(right).length) return false
  return leftKeys.every(
    (key) =>
      Object.hasOwn(right, key) &&
      Object.is((left as Record<string, unknown>)[key], (right as Record<string, unknown>)[key])
  )
}

// Returns the previous array while every item still matches it field for field.
function cacheListReader<T extends object>(read: () => T[]): () => T[] {
  let cached: T[] | null = null
  return () => {
    const next = read()
    if (
      cached?.length === next.length &&
      cached.every((item, index) => {
        const other = next[index]
        return other !== undefined && (item === other || shallowEqual(item, other))
      })
    ) {
      return cached
    }
    cached = next
    return next
  }
}

/**
 * Subscribes to an external store whose list reader builds a fresh array on every call,
 * which useSyncExternalStore would otherwise treat as a change on every render.
 */
export function useListSnapshot<T extends object>(
  subscribe: (listener: () => void) => () => void,
  read: () => T[]
): T[] {
  const getSnapshot = useMemo(() => cacheListReader(read), [read])

  return useSyncExternalStore(subscribe, getSnapshot)
}
