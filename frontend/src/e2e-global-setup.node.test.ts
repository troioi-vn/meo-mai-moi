import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { execFileSync } from 'node:child_process'
import globalSetup from '../e2e/global-setup'

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }))

const exec = vi.mocked(execFileSync)
const commands = () => exec.mock.calls.map(([, args]) => args)
const composeConfig = (environment: Record<string, string>) => {
  exec.mockReturnValueOnce(
    JSON.stringify({ name: 'stack', services: { backend: { environment } } })
  )
}

beforeEach(() => {
  exec.mockReset()
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.stubEnv('SKIP_E2E_SETUP', undefined)
  vi.stubEnv('E2E_RESET_DB', undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('runs no command by default and says how to opt in', () => {
  globalSetup()

  expect(commands()).toEqual([])
  expect(console.log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('E2E_RESET_DB=true'))
})

it('runs no command when SKIP_E2E_SETUP is set next to the opt-in', () => {
  vi.stubEnv('SKIP_E2E_SETUP', 'true')
  vi.stubEnv('E2E_RESET_DB', 'true')

  globalSetup()

  expect(commands()).toEqual([])
})

it('names the project and database before starting its services and invoking the guarded reset', () => {
  vi.stubEnv('E2E_RESET_DB', 'true')
  composeConfig({ DB_DATABASE: 'some_db', DB_HOST: 'db' })

  globalSetup()

  expect(console.log).toHaveBeenCalledExactlyOnceWith(
    expect.stringMatching(/"stack".*WIPE.*"some_db"/)
  )
  expect(vi.mocked(console.log).mock.invocationCallOrder[0]).toBeLessThan(
    exec.mock.invocationCallOrder[1]!
  )
  const profiles = ['compose', '--profile', 'local-db', '--profile', 'e2e']
  const stack = [...profiles, '--project-name', 'stack']
  expect(commands()).toEqual([
    [...profiles, 'config', '--format', 'json'],
    [...stack, 'up', '-d', '--wait', '--wait-timeout', '90', 'db', 'backend', 'mailhog'],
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
      '--expect-local-database=some_db',
    ],
  ])
})

it.each([
  { DB_HOST: 'db' },
  { DB_DATABASE: 'some_db', DB_HOST: 'external' },
  { DB_DATABASE: 'some_db', DB_HOST: 'db', DB_URL: 'postgresql://other/elsewhere' },
])('refuses an unidentified or non-local reset before starting the stack (%o)', (environment) => {
  vi.stubEnv('E2E_RESET_DB', 'true')
  composeConfig(environment as Record<string, string>)

  expect(globalSetup).toThrow('Nothing was started or reset.')
  expect(commands()).toHaveLength(1)
})
