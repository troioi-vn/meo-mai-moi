import { execFileSync } from 'node:child_process'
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

  const config = JSON.parse(
    execFileSync('docker', [...profiles, 'config', '--format', 'json'], { cwd, encoding: 'utf8' })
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
    `E2E reset: preparing Compose project "${project}" to WIPE and reseed database "${database}" at db:5432.`
  )
  const compose = [...profiles, '--project-name', project]
  const options = { cwd, stdio: 'inherit' } as const
  execFileSync(
    'docker',
    [...compose, 'up', '-d', '--wait', '--wait-timeout', '90', 'db', 'backend', 'mailhog'],
    options
  )
  execFileSync(
    'docker',
    [
      ...compose,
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
}

export default resetSetup
