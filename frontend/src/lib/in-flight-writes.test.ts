import axios from 'axios'
import { describe, expect, it } from 'vite-plus/test'
import { http, HttpResponse, delay } from 'msw'
import { server } from '@/testing/mocks/server'
import { getInFlightWriteCount, holdInFlightWrite, trackInFlightWrites } from './in-flight-writes'

describe('trackInFlightWrites', () => {
  it('counts writes until they answer, success or failure, and ignores reads', async () => {
    server.use(
      http.post('http://localhost:3000/__writes/ok', async () => {
        await delay(20)
        return HttpResponse.json({})
      }),
      http.delete('http://localhost:3000/__writes/fail', () =>
        HttpResponse.json({}, { status: 500 })
      ),
      http.get('http://localhost:3000/__writes/read', async () => {
        await delay(20)
        return HttpResponse.json({})
      })
    )
    const client = axios.create({ baseURL: 'http://localhost:3000/__writes' })
    trackInFlightWrites(client)

    const read = client.get('/read')
    expect(getInFlightWriteCount()).toBe(0)

    const write = client.post('/ok')
    await Promise.resolve()
    expect(getInFlightWriteCount()).toBe(1)

    await write
    await read
    expect(getInFlightWriteCount()).toBe(0)

    await expect(client.delete('/fail')).rejects.toThrow()
    expect(getInFlightWriteCount()).toBe(0)
  })

  it('holds a write across work that resends it', async () => {
    let release: () => void = () => undefined
    const held = holdInFlightWrite(
      () =>
        new Promise<void>((resolve) => {
          release = resolve
        })
    )

    expect(getInFlightWriteCount()).toBe(1)
    release()
    await held
    expect(getInFlightWriteCount()).toBe(0)
  })
})
