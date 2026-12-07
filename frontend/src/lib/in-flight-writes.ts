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

/**
 * Wraps the instance's adapter rather than adding interceptors: the adapter
 * runs once per HTTP request whatever the interceptor chain does, so a retry
 * (the 419 CSRF retry) counts as its own request and an unwrapping response
 * interceptor cannot hide the config.
 */
export function trackInFlightWrites(instance: AxiosInstance) {
  const adapter = axios.getAdapter(instance.defaults.adapter)

  instance.defaults.adapter = async (config) => {
    if (READ_METHODS.has((config.method ?? 'get').toLowerCase())) {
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
