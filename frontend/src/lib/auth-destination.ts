export function safeDestination(path: string | null | undefined): string {
  if (!path?.startsWith('/') || path.length > 2048 || /[\p{Cc}]/u.test(path)) return '/'
  let route = path.split(/[?#]/, 1)[0] ?? ''
  // Match the server's check after decoding, including nested slash escapes.
  for (;;) {
    if (
      /^\/(?:auth|api|demo|sanctum)(?:\/|$)/i.test(route) ||
      route.startsWith('//') ||
      route.includes('\\') ||
      Array.from(route).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
      /(?:^|\/)\.{1,2}(?:\/|$)/.test(route)
    )
      return '/'
    const decoded = route.replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16))
    )
    if (decoded === route) return path
    route = decoded
  }
}

export function authDestination(search: string) {
  return safeDestination(new URLSearchParams(search).get('redirect'))
}

export function withDestination(route: string, path: string) {
  return path === '/' ? route : route + '?redirect=' + encodeURIComponent(path)
}

export function currentDestination({
  pathname,
  search,
  hash,
}: Pick<Location, 'pathname' | 'search' | 'hash'>) {
  if (/^\/(?:[a-z]{2}\/)?(?:login|register)$/.test(pathname)) return authDestination(search)
  // Telegram SDK launch data must never become part of a return URL.
  return safeDestination(pathname + search + (hash.includes('tgWebApp') ? '' : hash))
}
