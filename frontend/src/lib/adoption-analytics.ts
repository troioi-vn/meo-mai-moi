import { localeFromPath, localizedPath } from '@/lib/locale-url'

type AdoptionEvent =
  | 'adoption_listing_view'
  | 'adoption_contact_intent'
  | 'adoption_question_sent'
  | 'adoption_response_sent'
  | 'adoption_confirmed'

export interface Hit {
  url: string
  referrer?: string
  name?: AdoptionEvent
}

let send: ((hit: Hit) => void) | undefined

// Umami's default payload includes the current URL, referrer and document title.
// Supply a complete object instead, even for clicks that navigate away immediately.
export function startAnalytics(website: string, pending: Hit[]) {
  const deliver = async (hit: Hit) => {
    try {
      await window.umami?.track({
        website,
        hostname: window.location.hostname,
        language: navigator.language,
        screen: `${String(window.screen.width)}x${String(window.screen.height)}`,
        ...hit,
        url: localizedPath(hit.url, localeFromPath(window.location.pathname) ?? 'en'),
      })
    } catch {
      // Analytics failures must never affect the action being measured.
    }
  }

  const flush = () => {
    if (!window.umami) return
    document.removeEventListener('load', flush, true)
    for (const hit of pending.splice(0)) void deliver(hit)
  }
  // The React loader can defer script injection until the first interaction.
  document.addEventListener('load', flush, true)
  send = (hit) => {
    if (window.umami) {
      flush()
      void deliver(hit)
    } else if (pending.length < 50) {
      pending.push(hit)
    }
  }
  return () => {
    document.removeEventListener('load', flush, true)
    send = undefined
  }
}

// Reconstruct only the three published directory links. Never forward the
// search string, even when it also contains a recognized campaign.
const campaigns = [
  'utm_source=alternativeto&utm_medium=directory&utm_campaign=software-directories',
  'utm_source=hostly&utm_medium=directory&utm_campaign=software-directories',
  'utm_source=mcp-registry&utm_medium=directory&utm_campaign=a1-mcp-registries',
]

function directoryCampaign(search: string) {
  const params = new URLSearchParams(search)
  const campaign = campaigns.find((candidate) =>
    Array.from(new URLSearchParams(candidate)).every(
      ([key, value]) => params.getAll(key).length === 1 && params.get(key) === value
    )
  )
  return campaign ? `?${campaign}` : ''
}

function externalOrigin() {
  if (!document.referrer) return
  try {
    const { protocol, origin } = new URL(document.referrer)
    if ((protocol === 'https:' || protocol === 'http:') && origin !== window.location.origin) {
      return origin
    }
  } catch {
    // A malformed referrer should only cost us attribution.
  }
}

export function trackPage(routePattern: string, entry: boolean, search: string) {
  const campaign = entry && routePattern === '/' ? directoryCampaign(search) : ''
  const referrer = entry ? externalOrigin() : undefined
  send?.({ url: routePattern + campaign, ...(referrer ? { referrer } : {}) })
}

const listing = '/requests/:id'
const seen = new Set<string>()

export function trackListingAction(
  name: 'adoption_listing_view' | 'adoption_contact_intent',
  listingId: number
) {
  if (!send) return
  // Dedupe polling, repeated clicks and sign-in returns. The key stays in this tab.
  const key = `meo:${name}:${String(listingId)}`
  try {
    if (sessionStorage.getItem(key)) return
    sessionStorage.setItem(key, '1')
  } catch {
    // Memory alone still covers re-renders when storage is disabled.
    if (seen.has(key)) return
    seen.add(key)
  }
  send({ url: listing, name })
}

export function trackAdoptionResult(name: unknown) {
  if (
    name === 'adoption_question_sent' ||
    name === 'adoption_response_sent' ||
    name === 'adoption_confirmed'
  ) {
    send?.({ url: listing, name })
  }
}
