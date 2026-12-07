import { afterEach, describe, it, expect, vi } from 'vite-plus/test'
import type { ReactNode } from 'react'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { api } from '@/api/axios'
import { toast } from '@/lib/i18n-toast'
import { AllTheProviders } from '@/testing'
import { mockHelperProfile } from '@/testing/mocks/data/helper-profiles'
import { ResponsesDrawer } from './ResponsesDrawer'

const responses = [{ id: 7, helper_profile_id: mockHelperProfile.id, status: 'responded' } as any]

function drawer(open: boolean) {
  return (
    <ResponsesDrawer
      open={open}
      onOpenChange={vi.fn()}
      responses={responses}
      requestType="foster_free"
      placementRequestId={1}
      onAccept={vi.fn()}
      onReject={vi.fn()}
      openProfileOnOpen={true}
      showDecisionActions={false}
    />
  )
}

// rerender keeps a wrapper but not renderWithRouter's router, so build the wrapper here.
const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <AllTheProviders>{children}</AllTheProviders>
  </MemoryRouter>
)

interface ProfileRequest {
  promise: Promise<unknown>
  resolve: (profile: unknown) => void
  reject: (error: unknown) => void
}

/** Holds every helper-profile request open until the test settles it. */
function controlProfileRequests() {
  const requests: ProfileRequest[] = []
  vi.spyOn(api, 'get').mockImplementation(() => {
    let resolve!: ProfileRequest['resolve']
    let reject!: ProfileRequest['reject']
    const promise = new Promise<unknown>((res, rej) => {
      resolve = res
      reject = rej
    })
    requests.push({ promise, resolve, reject })
    return promise
  })
  return requests
}

/** Settles a request and lets React process everything the drawer chains onto it. */
async function settle(request: ProfileRequest | undefined, outcome: 'resolve' | 'reject') {
  if (!request) throw new Error('no such request')
  await act(async () => {
    if (outcome === 'resolve') request.resolve(mockHelperProfile)
    else request.reject(new Error('boom'))
    await request.promise.catch(() => undefined)
  })
}

describe('ResponsesDrawer', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('loads the helper profile on its own once, and leaves a retry to the reader', async () => {
    const requests = controlProfileRequests()
    render(drawer(true), { wrapper })

    await waitFor(() => {
      expect(requests).toHaveLength(1)
    })
    await settle(requests[0], 'reject')

    // The old loop set loading again in the same render, so this button never settled.
    const viewProfile = await screen.findByRole('button', { name: /view profile/i })
    expect(requests).toHaveLength(1)

    await userEvent.click(viewProfile)
    expect(requests).toHaveLength(2)
  })

  it('loads the profile again after reopening, even when the last load settled while closed', async () => {
    const requests = controlProfileRequests()
    const { rerender } = render(drawer(true), { wrapper })

    await waitFor(() => {
      expect(requests).toHaveLength(1)
    })
    rerender(drawer(false))
    await settle(requests[0], 'resolve')

    rerender(drawer(true))
    await waitFor(() => {
      expect(requests).toHaveLength(2)
    })
  })

  it('shows no error for a load that fails after the drawer is gone', async () => {
    const requests = controlProfileRequests()
    const toastError = vi.spyOn(toast, 'error')
    const { unmount } = render(drawer(true), { wrapper })

    await waitFor(() => {
      expect(requests).toHaveLength(1)
    })
    unmount()
    await settle(requests[0], 'reject')

    expect(toastError).not.toHaveBeenCalled()
  })
})
