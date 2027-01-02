// Only the host half shares the deploy host's network. It has no TCP listener.
// The runner half recreates both loopbacks inside the private browser network.
// Forward bytes unchanged so Chromium still negotiates TLS directly with nginx.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { connect, createServer } from 'node:net'

const [mode, ...args] = process.argv.slice(2)
if (mode !== 'host' && mode !== 'runner') throw new Error('Expected host or runner')

let mailPort = 8025
if (mode === 'host') {
  const binding = /^127\.0\.0\.1:([1-9]\d{0,4})$/.exec(args[0])
  if (!binding || Number(binding[1]) > 65535) throw new Error('Invalid MailHog loopback binding')
  mailPort = Number(binding[1])
}

for (const [host, port] of [['127.0.0.2', 443], ['127.0.0.1', 8025]]) {
  const tcp = { host, port: port === 8025 ? mailPort : port }
  const socket = { path: `/relay/${port}.sock` }
  const server = createServer((client) => {
    const upstream = connect(mode === 'host' ? tcp : socket)
    const close = () => {
      client.destroy()
      upstream.destroy()
    }
    client.on('error', close).on('close', close)
    upstream.on('error', close).on('close', close)
    client.pipe(upstream).pipe(client)
  })
  server.listen(mode === 'host' ? socket : tcp)
  await once(server, 'listening')
}

if (mode === 'runner') {
  // A wildcard nginx vhost could still answer if the fixture config disappeared.
  const response = await fetch(new URL('/__e2e_fixture', process.env.PLAYWRIGHT_BASE_URL), {
    redirect: 'manual',
    signal: AbortSignal.timeout(10000),
  })
  if (response.status !== 200 || await response.text() !== 'meo-e2e-fixture') {
    throw new Error(`Fixture marker missing (HTTP ${response.status}). Refusing to run Playwright.`)
  }

  const child = spawn('./node_modules/.bin/playwright', ['test', ...args], { stdio: 'inherit' })
  const [code] = await once(child, 'exit')
  process.exit(code ?? 1)
}
