import { useEffect, useState } from 'react'

/** Taller than a collapsing browser toolbar, shorter than any phone keyboard. */
const MIN_KEYBOARD_HEIGHT = 150

const isTextEntry = (element: Element | null) =>
  element instanceof HTMLElement &&
  (element.isContentEditable ||
    element.matches(
      'textarea, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=file], [type=range])'
    ))

/**
 * Whether the on-screen keyboard is open. Browsers either shrink only the visual
 * viewport or resize the whole page, so this compares the visible height with
 * the tallest one seen at the current width.
 */
export function useOnscreenKeyboard() {
  const [isOpen, setIsOpen] = useState(false)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    let width = window.innerWidth
    let tallest = window.innerHeight

    const update = () => {
      if (window.innerWidth !== width) {
        width = window.innerWidth
        tallest = window.innerHeight
      }
      tallest = Math.max(tallest, window.innerHeight)
      const visible = viewport.height * viewport.scale
      setIsOpen(isTextEntry(document.activeElement) && tallest - visible > MIN_KEYBOARD_HEIGHT)
    }

    viewport.addEventListener('resize', update)
    document.addEventListener('focusin', update)
    document.addEventListener('focusout', update)
    return () => {
      viewport.removeEventListener('resize', update)
      document.removeEventListener('focusin', update)
      document.removeEventListener('focusout', update)
    }
  }, [])

  return isOpen
}
