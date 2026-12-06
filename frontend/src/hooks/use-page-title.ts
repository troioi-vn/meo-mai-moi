import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'

export const BRAND_TITLE = 'Meo Mai Moi'

export function usePageTitle(title: string | undefined) {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    if (title !== undefined) document.title = title
  }, [pathname, title])
}
