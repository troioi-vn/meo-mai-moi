import { describe, it, expect, vi } from 'vite-plus/test'
import { waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'
import { renderWithRouter } from '@/testing'
import { mockHelperProfile } from '@/testing/mocks/data/helper-profiles'
import { ResponsesDrawer } from './ResponsesDrawer'

describe('ResponsesDrawer', () => {
  it('asks for the helper profile again after an automatic load fails', async () => {
    let requests = 0
    server.use(
      http.get('http://localhost:3000/api/helper-profiles/:id', () => {
        requests += 1
        return requests === 1
          ? HttpResponse.json({ message: 'boom' }, { status: 500 })
          : HttpResponse.json({ data: mockHelperProfile })
      })
    )

    renderWithRouter(
      <ResponsesDrawer
        open={true}
        onOpenChange={vi.fn()}
        responses={[{ id: 7, helper_profile_id: mockHelperProfile.id, status: 'responded' } as any]}
        requestType="foster_free"
        placementRequestId={1}
        onAccept={vi.fn()}
        onReject={vi.fn()}
        openProfileOnOpen={true}
        showDecisionActions={false}
      />
    )

    await waitFor(() => {
      expect(requests).toBe(2)
    })
  })
})
