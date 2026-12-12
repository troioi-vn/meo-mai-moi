import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'

export function MobileScreenTitle({ mainRef }: { mainRef: RefObject<HTMLElement | null> }) {
  const { pathname } = useLocation()
  const titleRef = useRef<HTMLSpanElement>(null)
  const [visibleTitle, setVisibleTitle] = useState<{ pathname: string; text: string }>()

  useLayoutEffect(() => {
    const main = mainRef.current
    const titleSlot = titleRef.current
    const header = titleSlot?.closest('header')
    if (!main || !titleSlot || !header) return

    const phone = window.matchMedia('(width < 48rem)')
    let heading: HTMLHeadingElement | null = null
    let intersection: IntersectionObserver | undefined

    const updateTitle = () => {
      const text = (
        heading?.querySelector('[data-screen-title-text]') ?? heading
      )?.textContent.trim()
      if (!heading || !text) {
        setVisibleTitle(undefined)
        return
      }
      const aboveHeader =
        heading.getClientRects().length > 0 &&
        heading.getBoundingClientRect().bottom <= header.getBoundingClientRect().bottom
      const show =
        phone.matches && (heading.hasAttribute('data-screen-title-always') || aboveHeader)
      setVisibleTitle((previous) => {
        if (!show) return undefined
        return previous?.pathname === pathname && previous.text === text
          ? previous
          : { pathname, text }
      })
    }

    const followHeading = () => {
      const nextHeading = phone.matches ? main.querySelector('h1') : null
      if (nextHeading !== heading) {
        intersection?.disconnect()
        heading = nextHeading
        if (heading) intersection?.observe(heading)
      }
      updateTitle()
    }

    const updateHeaderHeight = () => {
      intersection?.disconnect()
      intersection = new IntersectionObserver(updateTitle, {
        rootMargin: `-${header.getBoundingClientRect().bottom}px 0px 0px`,
      })
      if (heading) intersection.observe(heading)
      followHeading()
    }

    // Route content can mount after Suspense or change after a fetch or locale switch.
    const content = new MutationObserver(followHeading)
    content.observe(main, { childList: true, subtree: true, characterData: true })
    const headerSize = new ResizeObserver(updateHeaderHeight)
    headerSize.observe(header)
    phone.addEventListener('change', followHeading)
    updateHeaderHeight()

    return () => {
      content.disconnect()
      headerSize.disconnect()
      intersection?.disconnect()
      phone.removeEventListener('change', followHeading)
    }
  }, [mainRef, pathname])

  const text = visibleTitle?.pathname === pathname ? visibleTitle.text : undefined
  return (
    <span
      ref={titleRef}
      data-slot="mobile-screen-title"
      aria-hidden="true"
      className="mr-auto min-w-0 flex-1 truncate text-base font-semibold md:hidden"
    >
      {text && (
        <span
          key={text}
          className="motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
        >
          {text}
        </span>
      )}
    </span>
  )
}
