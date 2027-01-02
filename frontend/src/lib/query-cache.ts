import { isAxiosError } from 'axios'
import { QueryClient } from '@tanstack/react-query'
import { get, set, del } from 'idb-keyval'
import {
  persistQueryClientSave,
  type PersistedClient,
  type Persister,
} from '@tanstack/query-persist-client-core'
import type { PersistQueryClientProviderProps } from '@tanstack/react-query-persist-client'
import type { Mutation, Query } from '@tanstack/query-core'
import { isRetryableHttpError } from '@/offline/queue-core/retryable'
import { retryAfterSeconds } from '@/lib/retry-after'
import { getGetCategoriesQueryKey } from '@/api/generated/categories/categories'
import { getGetPetTypesQueryKey } from '@/api/generated/pet-types/pet-types'
import {
  getGetMyPetsQueryKey,
  getGetMyPetsSectionsQueryKey,
  getGetPetsFeaturedQueryKey,
} from '@/api/generated/pets/pets'

// --- IndexedDB persister (async, no size limit, durable) ---

const IDB_KEY = 'meo-query-cache'

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'then' in value &&
    typeof value.then === 'function'
  )
}

function sanitizePersistedClient(client: PersistedClient): PersistedClient {
  const seen = new WeakSet()

  const json = JSON.stringify(client, (_key, value: unknown) => {
    if (isPromiseLike(value) || typeof value === 'function') {
      return undefined
    }

    if (value && typeof value === 'object') {
      if (seen.has(value)) {
        return undefined
      }

      seen.add(value)
    }

    return value
  })

  return JSON.parse(json) as PersistedClient
}

export const persister: Persister = {
  persistClient: async (client: PersistedClient) => {
    await set(IDB_KEY, sanitizePersistedClient(client))
  },
  restoreClient: async () => await get<PersistedClient>(IDB_KEY),
  removeClient: async () => {
    await del(IDB_KEY)
  },
}

// --- QueryClient with offline-first defaults ---

const MAX_SILENT_WAIT_SECONDS = 10

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'offlineFirst',
      gcTime: 1000 * 60 * 60 * 24, // 24 hours
      staleTime: 1000 * 60 * 5, // 5 minutes
      // A 404 or 403 will not change on a retry, and waiting for three of them
      // leaves the page on its loading state for seven seconds. Neither will a bug in
      // our own code, which is why only HTTP and network failures count.
      // A server that asks for a long wait gets no retries: an error that says how long
      // beats a loading state.
      retry: (failureCount, error) =>
        failureCount < 3 &&
        isAxiosError(error) &&
        isRetryableHttpError(error) &&
        (retryAfterSeconds(error) ?? 0) <= MAX_SILENT_WAIT_SECONDS,
      retryDelay: (failureCount, error) =>
        Math.max(1000 * 2 ** failureCount, (retryAfterSeconds(error) ?? 0) * 1000),
    },
    mutations: {
      // Pause any remaining network-only writes while offline; durable offline
      // writes are stored by the operation/media queues, not mutation persistence.
      networkMode: 'online',
      gcTime: 1000 * 60 * 60 * 24, // 24 hours
    },
  },
})

// --- Persist options (used by PersistQueryClientProvider in main.tsx) ---

const PERSIST_MAX_AGE_MS = 1000 * 60 * 60 * 24

const AUTH_SCOPED_QUERY_PREFIXES = [
  getGetMyPetsSectionsQueryKey()[0],
  getGetMyPetsQueryKey()[0],
] as const

const ALLOWED_PREFIXES = [
  ...AUTH_SCOPED_QUERY_PREFIXES,
  getGetPetsFeaturedQueryKey()[0],
  getGetPetTypesQueryKey()[0],
  getGetCategoriesQueryKey()[0],
] as const

export function shouldPersistQueryKey(queryKey: readonly unknown[]): boolean {
  const key = queryKey[0]
  if (typeof key !== 'string') {
    return false
  }

  return (
    key === '/pets' ||
    key.startsWith('/pets/') ||
    key === '/habits' ||
    key.startsWith('/habits/') ||
    ALLOWED_PREFIXES.some((allowed) => key === allowed)
  )
}

export const persistOptions: PersistQueryClientProviderProps['persistOptions'] = {
  persister,
  maxAge: PERSIST_MAX_AGE_MS, // discard cache older than 24h
  dehydrateOptions: {
    shouldDehydrateQuery: (query: Query<unknown, Error, unknown>) =>
      shouldPersistQueryKey(query.queryKey),
    // Durable offline writes live in the operation and media upload queues.
    shouldDehydrateMutation: (_mutation: Mutation) => false,
  },
}

/**
 * Write the current cache to IndexedDB now instead of waiting for the
 * provider's throttled write.
 *
 * Offline replay uses this to make refreshed server data durable before it
 * drops the optimistic copy from the operation queue.
 */
export async function flushPersistedQueryCache(client: QueryClient): Promise<void> {
  try {
    await persistQueryClientSave({
      queryClient: client,
      persister,
      dehydrateOptions: persistOptions.dehydrateOptions,
    })
  } catch {
    // Best effort: a browser that refuses to persist must not fail the replay.
  }
}

export async function hasPersistedAuthenticatedQueryCache(): Promise<boolean> {
  if (typeof window === 'undefined') {
    return false
  }

  const client = await get<unknown>(IDB_KEY)
  if (!client || typeof client !== 'object') {
    return false
  }

  const persistedClient = client as Partial<PersistedClient>
  if (
    typeof persistedClient.timestamp !== 'number' ||
    Date.now() - persistedClient.timestamp > PERSIST_MAX_AGE_MS
  ) {
    return false
  }

  const clientState =
    persistedClient.clientState && typeof persistedClient.clientState === 'object'
      ? persistedClient.clientState
      : null
  const queriesValue = clientState && 'queries' in clientState ? clientState.queries : null
  if (!Array.isArray(queriesValue)) {
    return false
  }

  const queries: unknown[] = queriesValue

  return queries.some((query) => {
    if (!query || typeof query !== 'object' || !('queryKey' in query)) {
      return false
    }

    const queryKey = (query as Record<string, unknown>).queryKey
    if (!Array.isArray(queryKey)) {
      return false
    }

    const key = (queryKey as unknown[])[0]
    return typeof key === 'string' && AUTH_SCOPED_QUERY_PREFIXES.some((prefix) => key === prefix)
  })
}

// --- Logout cleanup ---

export async function clearOfflineCache() {
  queryClient.clear()
  await persister.removeClient()
}
