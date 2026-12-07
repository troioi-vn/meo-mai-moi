import axios, { type AxiosInstance } from 'axios'

/**
 * Counts write requests (anything but GET/HEAD/OPTIONS) that have left the
 * browser and not yet answered. A page reload in that window drops the
 * response, and for direct uploads such as chat images also the only copy of
 * the file, so a background app update waits for this to reach zero.
 */
let inFlightWrites = 0

const READ_METHODS = new Set(['get', 'head', 'options'])

export function getInFlightWriteCount() {
  return inFlightWrites
}

export function isWriteMethod(method: string | undefined) {
  return !READ_METHODS.has((method ?? 'get').toLowerCase())
}

/**
 * Counts `work` as one write until it settles. For a write the interceptors
 * resend after the first answer (the 419 CSRF refresh and retry): the adapter
 * stops counting the first attempt before the refresh starts, and the request
 * body, a chat image for instance, exists only in memory until the resend.
 */
export async function holdInFlightWrite<T>(work: () => Promise<T>): Promise<T> {
  inFlightWrites += 1
  try {
    return await work()
  } finally {
    inFlightWrites -= 1
  }
}

/**
 * Wraps the instance's adapter rather than adding interceptors: the adapter
 * runs once per HTTP request whatever the interceptor chain does, so a retry
 * (the 419 CSRF retry) counts as its own request and an unwrapping response
 * interceptor cannot hide the config.
 */
export function trackInFlightWrites(instance: AxiosInstance) {
  const adapter = axios.getAdapter(instance.defaults.adapter)

  instance.defaults.adapter = async (config) => {
    if (!isWriteMethod(config.method)) {
      return adapter(config)
    }

    inFlightWrites += 1
    try {
      return await adapter(config)
    } finally {
      inFlightWrites -= 1
    }
  }
}
