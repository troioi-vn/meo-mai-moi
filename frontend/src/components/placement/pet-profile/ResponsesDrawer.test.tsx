import { describe, it, expect, vi } from 'vite-plus/test'
import type { ReactNode } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'
import { AllTheProviders, renderWithRouter } from '@/testing'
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

/** Serves helper-profile requests one at a time, each settled by the test. */
function controlProfileRequests() {
  const pending: ((response: Response) => void)[] = []
  server.use(
    http.get(
      'http://localhost:3000/api/helper-profiles/:id',
      () => new Promise<Response>((resolve) => pending.push(resolve))
    )
  )
  return pending
}

describe('ResponsesDrawer', () => {
  it('loads the helper profile on its own once, and leaves a retry to the reader', async () => {
    const pending = controlProfileRequests()
    renderWithRouter(drawer(true))

    await waitFor(() => {
      expect(pending).toHaveLength(1)
    })
    pending[0]?.(HttpResponse.json({ message: 'boom' }, { status: 500 }))

    // The old loop set loading again in the same render, so this button never settled.
    const viewProfile = await screen.findByRole('button', { name: /view profile/i })
    expect(pending).toHaveLength(1)

    await userEvent.click(viewProfile)
    await waitFor(() => {
      expect(pending).toHaveLength(2)
    })
  })

  it('loads the profile again after reopening, even when the last load settled while closed', async () => {
    const pending = controlProfileRequests()
    // rerender keeps a wrapper but not renderWithRouter's router, so build the wrapper here.
    const wrapper = ({ children }: { children: ReactNode }) => (
      <MemoryRouter>
        <AllTheProviders>{children}</AllTheProviders>
      </MemoryRouter>
    )
    const { rerender } = render(drawer(true), { wrapper })

    await waitFor(() => {
      expect(pending).toHaveLength(1)
    })
    rerender(drawer(false))
    pending[0]?.(HttpResponse.json({ data: mockHelperProfile }))
    // Give the late response time to land; too short a pause can only hide the bug, not fake it.
    await new Promise((resolve) => setTimeout(resolve, 50))

    rerender(drawer(true))
    await waitFor(() => {
      expect(pending).toHaveLength(2)
    })
  })
})
