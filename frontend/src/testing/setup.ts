import './msw-polyfills'
import 'fake-indexeddb/auto'
import { afterEach, beforeAll, afterAll, vi, beforeEach } from 'vite-plus/test'
import { cleanup, configure } from '@testing-library/react'
import '@testing-library/jest-dom/vitest'
import { resetMockServer, server } from './mocks/server'
import { testQueryClient } from './query-client'
import i18n from '../i18n' // Initialize i18n for tests

function installBrowserMocks() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })

  Object.defineProperty(window, 'scrollTo', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
}

class TestProgressEvent extends Event {
  lengthComputable = false
  loaded = 0
  total = 0

  constructor(
    type: string,
    init?: { lengthComputable?: boolean; loaded?: number; total?: number }
  ) {
    super(type)
    if (init) {
      this.lengthComputable = Boolean(init.lengthComputable)
      this.loaded = init.loaded ?? 0
      this.total = init.total ?? 0
    }
  }
}

function installProgressEventMock() {
  Object.defineProperty(globalThis, 'ProgressEvent', {
    configurable: true,
    writable: true,
    value: TestProgressEvent,
  })

  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'ProgressEvent', {
      configurable: true,
      writable: true,
      value: TestProgressEvent,
    })
  }
}

// Reset i18n to a clean state before each test
beforeEach(() => {
  // Ensure i18n is ready and reset to English
  void i18n.changeLanguage('en')
  installBrowserMocks()
  installProgressEventMock()
  localStorage.clear()
  sessionStorage.clear()
  document.documentElement.classList.remove('light', 'dark')
  delete document.documentElement.dataset.theme
  delete document.documentElement.dataset.themePreference
  document.documentElement.style.colorScheme = ''

  delete document.body.dataset.theme
  document.body.style.colorScheme = ''
})

// Mock virtual:pwa-register
vi.mock('virtual:pwa-register', () => ({
  registerSW: vi.fn(() => vi.fn()),
}))

// Configure testing library to be less verbose
configure({
  getElementError: (message) => {
    // Return a much shorter error message without the full DOM dump
    const error = new Error(message ?? 'Element not found')
    error.name = 'TestingLibraryElementError'
    return error
  },
})

// Polyfill for PointerEvents (minimal, typed)
class TestPointerEvent extends MouseEvent {
  public pointerId?: number
  constructor(type: string, params: PointerEventInit) {
    super(type, params)
    this.pointerId = params.pointerId
  }
}

/**
 * Robustly assign PointerEvent to all possible global scopes.
 */
function polyfillPointerEvent() {
  /* oxlint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
  const g = globalThis as any
  if (typeof g.PointerEvent === 'undefined') {
    g.PointerEvent = TestPointerEvent
  }
  if (typeof global !== 'undefined' && typeof (global as any).PointerEvent === 'undefined') {
    ;(global as any).PointerEvent = TestPointerEvent
  }
  if (typeof window !== 'undefined' && typeof (window as any).PointerEvent === 'undefined') {
    ;(window as any).PointerEvent = TestPointerEvent
  }
  /* oxlint-enable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access */
}

polyfillPointerEvent()

// Polyfills for PointerEvent methods on Element
// Use arrow functions to avoid unbound-method rule
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => {
  /* no-op */
}
Element.prototype.releasePointerCapture = () => {
  /* no-op */
}

// Polyfill for scrollIntoView
window.HTMLElement.prototype.scrollIntoView = () => {
  /* no-op */
}

vi.mock('sonner', () => {
  const Toaster = () => null
  let nextToastId = 0
  const newToastId = () => ++nextToastId
  const toast = Object.assign(vi.fn(newToastId), {
    success: vi.fn(newToastId),
    error: vi.fn(newToastId),
    info: vi.fn(newToastId),
    warning: vi.fn(newToastId),
    dismiss: vi.fn(),
  })
  return {
    __esModule: true,
    default: Toaster,
    Toaster,
    toast,
  }
})

// Also mock our Sonner wrapper component to avoid importing the real module
vi.mock('@/components/ui/sonner', () => ({
  __esModule: true,
  Toaster: () => null,
  default: () => null,
}))

// Mock ResizeObserver
class MockResizeObserver {
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
}
;(globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver = MockResizeObserver

// Mock QRCode library to prevent canvas usage in tests
vi.mock('qrcode', () => ({
  default: {
    toCanvas: vi.fn().mockResolvedValue(undefined),
    toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,mock-qr-code'),
  },
}))

// Mock HTMLCanvasElement.getContext to prevent canvas usage in tests
Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
  writable: true,
  value: vi.fn(() => ({
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(),
    putImageData: vi.fn(),
    createImageData: vi.fn(),
    setTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
  })),
})

// Mock IntersectionObserver (needed for Embla Carousel)
class MockIntersectionObserver {
  root: Element | null = null
  rootMargin = ''
  thresholds: readonly number[] = []
  observe = vi.fn()
  unobserve = vi.fn()
  disconnect = vi.fn()
  takeRecords = vi.fn().mockReturnValue([])
}
;(globalThis as unknown as { IntersectionObserver?: unknown }).IntersectionObserver =
  MockIntersectionObserver

// Mock Navigator APIs - but allow tests to override
Object.defineProperty(navigator, 'clipboard', {
  writable: true,
  configurable: true,
  value: {
    writeText: vi.fn().mockResolvedValue(undefined),
    readText: vi.fn().mockResolvedValue(''),
  },
})

Object.defineProperty(navigator, 'share', {
  writable: true,
  configurable: true,
  value: vi.fn().mockResolvedValue(undefined),
})

// No need to mock buttonVariants export from button anymore

beforeAll(() => {
  server.listen({
    onUnhandledFrame: ({ frame, defaults }) => {
      // Ignore requests to localhost:3000 that happen during cleanup
      // These are stray async requests that complete after tests
      if (frame.protocol === 'http') {
        // MSW types every frame's data as unknown; HTTP frames carry the request
        const { request } = frame.data as { request: Request }
        const url = new URL(request.url)
        if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
          // Log for debugging but don't error
          console.warn(`[MSW] Bypassing stray request: ${request.method} ${request.url}`)
          return
        }
      }
      defaults.error()
    },
  })
})
afterAll(() => {
  server.close()
})
afterEach(() => {
  cleanup()
  void testQueryClient.cancelQueries()
  testQueryClient.clear()
  resetMockServer()
})
