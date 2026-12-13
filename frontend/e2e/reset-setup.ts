import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

interface ComposeConfig {
  name?: string
  services?: { backend?: { environment?: Record<string, string | null> } }
}

const cwd = fileURLToPath(new URL('../../', import.meta.url))
const profiles = ['compose', '--profile', 'local-db', '--profile', 'e2e']

function resetSetup() {
  if (process.env.SKIP_E2E_SETUP === 'true') {
    console.log('E2E setup skipped (SKIP_E2E_SETUP=true).')
    return
  }

  const endpoint = localDockerEndpoint()
  const dockerEnv = { ...process.env }
  delete dockerEnv.DOCKER_CONTEXT
  delete dockerEnv.DOCKER_HOST
  const compose = ['--host', endpoint, ...profiles]
  const config = JSON.parse(
    execFileSync('docker', [...compose, 'config', '--format', 'json'], {
      cwd,
      env: dockerEnv,
      encoding: 'utf8',
    })
  ) as ComposeConfig
  const project = config.name
  const env = config.services?.backend?.environment
  const database = env?.DB_DATABASE

  if (
    !project ||
    !database ||
    env.DB_URL ||
    env.DB_HOST !== 'db' ||
    (env.DB_PORT ?? '5432') !== '5432' ||
    (env.DB_CONNECTION ?? 'pgsql') !== 'pgsql'
  ) {
    throw new Error(
      'E2E reset: expected a named Compose project and a local PostgreSQL database at db:5432 without DB_URL. Nothing was started or reset.'
    )
  }

  console.log(
    `E2E reset: preparing Compose project "${project}" to WIPE and reseed database "${database}" at db:5432 via ${endpoint}.`
  )
  const stack = [...compose, '--project-name', project]
  const options = { cwd, env: dockerEnv, stdio: 'inherit' } as const
  execFileSync(
    'docker',
    [...stack, 'up', '-d', '--wait', '--wait-timeout', '90', 'db', 'backend', 'mailhog'],
    options
  )
  execFileSync(
    'docker',
    [
      ...stack,
      'exec',
      '-T',
      '-u',
      'www-data',
      'backend',
      'php',
      'artisan',
      'demo:reseed',
      `--expect-local-database=${database}`,
    ],
    options
  )
  const runningServices = execFileSync(
    'docker',
    [...stack, 'ps', '--status', 'running', '--services'],
    { cwd, env: dockerEnv, encoding: 'utf8' }
  ).split(/\s+/)

  for (const service of ['backend', 'backend_admin']) {
    if (service === 'backend_admin' && !runningServices.includes(service)) continue

    execFileSync(
      'docker',
      [
        ...stack,
        'exec',
        '-T',
        service,
        'supervisorctl',
        '-c',
        '/etc/supervisor/conf.d/supervisord.conf',
        'restart',
        'queue-worker',
      ],
      options
    )
  }
}

function localDockerEndpoint() {
  const { DOCKER_CONTEXT, DOCKER_HOST } = process.env
  // Docker gives the explicitly selected context precedence over DOCKER_HOST.
  const endpoint =
    !DOCKER_CONTEXT && DOCKER_HOST
      ? DOCKER_HOST
      : execFileSync('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], {
          cwd,
          encoding: 'utf8',
        }).trim()
  const socketPrefix = 'unix://'

  if (
    !endpoint.startsWith('unix:///') ||
    !statSync(endpoint.slice(socketPrefix.length), { throwIfNoEntry: false })?.isSocket()
  ) {
    throw new Error('E2E reset requires a local Docker Unix socket. Nothing was started or reset.')
  }

  return endpoint
}

export default resetSetup
