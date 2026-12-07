import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { http, HttpResponse } from 'msw'
import { server } from '@/testing/mocks/server'
import { api, setVersionMismatchHandler } from './axios'

// Each call answers with the next version in the list, the way consecutive
// API responses would straddle a deploy.
function serveVersions(...versions: string[]) {
  const remaining = [...versions]
  server.use(
    http.get('http://localhost:3000/api/__version-probe', () =>
      HttpResponse.json(
        { success: true, data: null },
        { headers: { 'X-App-Version': remaining.shift() ?? '' } }
      )
    )
  )
}

describe('axios app version detection', () => {
  beforeEach(() => {
    setVersionMismatchHandler(null)
  })

  it('notifies only once for the same new app version', async () => {
    const onMismatch = vi.fn()
    setVersionMismatchHandler(onMismatch)
    serveVersions('v-test-initial', 'v-test-next', 'v-test-next')

    await api.get('/__version-probe')
    await api.get('/__version-probe')
    await api.get('/__version-probe')

    expect(onMismatch).toHaveBeenCalledTimes(1)
  })
})
