import ReactUmamiAnalytics from '@danielgtmn/umami-react'
import { useLayoutEffect, useRef } from 'react'
import { matchRoutes, useLocation, type RouteObject } from 'react-router-dom'
import { startAnalytics, trackPage, type Hit } from '@/lib/adoption-analytics'

function parseBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined) {
    return undefined
  }

  return value === 'true'
}

function parseDomains(value: string | undefined): string[] | undefined {
  const domains = value
    ?.split(',')
    .map((domain) => domain.trim())
    .filter(Boolean)

  return domains && domains.length > 0 ? domains : undefined
}

export function UmamiAnalytics({ routes }: { routes: RouteObject[] }) {
  const url = import.meta.env.VITE_UMAMI_URL?.trim()
  const websiteId = import.meta.env.VITE_UMAMI_WEBSITE_ID?.trim()

  const domains = parseDomains(import.meta.env.VITE_UMAMI_DOMAINS)
  const enabled =
    import.meta.env.PROD && url && websiteId && (!domains || domains.includes(location.hostname))
  const { pathname, search } = useLocation()
  const pending = useRef<Hit[]>([])
  const previous = useRef<string | null>(null)

  useLayoutEffect(() => {
    if (enabled && websiteId) return startAnalytics(websiteId, pending.current)
  }, [enabled, websiteId])

  useLayoutEffect(() => {
    if (!enabled || previous.current === pathname) return
    const path = matchRoutes(routes, pathname)?.at(-1)?.route.path
    trackPage(
      path && path !== '*' ? path.replaceAll('?', '') : '/404',
      previous.current === null,
      search
    )
    previous.current = pathname
  }, [enabled, pathname, routes, search])

  if (!enabled || !url || !websiteId) {
    return null
  }

  return (
    <ReactUmamiAnalytics
      url={url}
      websiteId={websiteId}
      debug={parseBoolean(import.meta.env.VITE_UMAMI_DEBUG)}
      lazyLoad={parseBoolean(import.meta.env.VITE_UMAMI_LAZY_LOAD)}
      domains={domains}
      scriptAttributes={{ 'data-auto-track': 'false', referrerpolicy: 'origin' }}
    />
  )
}
