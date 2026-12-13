import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { execFileSync } from 'node:child_process'
import { statSync } from 'node:fs'
import globalSetup from '../e2e/global-setup'
import resetSetup from '../e2e/reset-setup'

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }))
vi.mock('node:fs', () => ({ statSync: vi.fn() }))

const exec = vi.mocked(execFileSync)
const stat = vi.mocked(statSync)
const localEndpoint = 'unix:///var/run/docker.sock'
const contextInspect = ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}']
const commands = () => exec.mock.calls.map(([, args]) => args)
const composeConfig = (environment: Record<string, string>) => {
  exec.mockReturnValueOnce(
    JSON.stringify({ name: 'stack', services: { backend: { environment } } })
  )
}

beforeEach(() => {
  exec.mockReset()
  stat.mockReset()
  stat.mockReturnValue({ isSocket: () => true } as ReturnType<typeof statSync>)
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.stubEnv('SKIP_E2E_SETUP', undefined)
  vi.stubEnv('DOCKER_CONTEXT', undefined)
  vi.stubEnv('DOCKER_HOST', localEndpoint)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('runs no command and gives the opt-in even with the old flag in the environment', () => {
  vi.stubEnv('E2E_RESET_DB', 'true')
  globalSetup()

  expect(commands()).toEqual([])
  expect(console.log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('vp run e2e:reset'))
})

it('runs no command when SKIP_E2E_SETUP is set for the reset entry point', () => {
  vi.stubEnv('SKIP_E2E_SETUP', 'true')

  resetSetup()

  expect(commands()).toEqual([])
})

it.each([['backend'], ['backend', 'backend_admin']].map((services) => ({ services })))(
  'pins the announced target and restarts the workers after reseeding ($services)',
  ({ services }) => {
    vi.stubEnv('DOCKER_CONTEXT', 'local-context')
    vi.stubEnv('DOCKER_HOST', 'ssh://ignored-host')
    exec.mockReturnValueOnce(localEndpoint + '\n')
    composeConfig({ DB_DATABASE: 'some_db', DB_HOST: 'db' })
    exec.mockImplementation((_, args) => (args?.includes('ps') ? services.join('\n') + '\n' : ''))

    resetSetup()

    expect(console.log).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/"stack".*WIPE.*"some_db".*docker\.sock/)
    )
    expect(vi.mocked(console.log).mock.invocationCallOrder[0]).toBeLessThan(
      exec.mock.invocationCallOrder[2]!
    )
    const profiles = [
      '--host',
      localEndpoint,
      'compose',
      '--profile',
      'local-db',
      '--profile',
      'e2e',
    ]
    const stack = [...profiles, '--project-name', 'stack']
    expect(commands()).toEqual([
      contextInspect,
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
      [...stack, 'ps', '--status', 'running', '--services'],
      ...services.map((service) => [
        ...stack,
        'exec',
        '-T',
        service,
        'supervisorctl',
        '-c',
        '/etc/supervisor/conf.d/supervisord.conf',
        'restart',
        'queue-worker',
      ]),
    ])
    expect(stat).toHaveBeenCalledWith('/var/run/docker.sock', { throwIfNoEntry: false })
    for (const [, , options] of exec.mock.calls.slice(1)) {
      expect(options?.env).not.toHaveProperty('DOCKER_CONTEXT')
      expect(options?.env).not.toHaveProperty('DOCKER_HOST')
    }
  }
)

it.each([
  { DB_HOST: 'db' },
  { DB_DATABASE: 'some_db', DB_HOST: 'external' },
  { DB_DATABASE: 'some_db', DB_HOST: 'db', DB_URL: 'postgresql://other/elsewhere' },
])('refuses an unidentified or non-local reset before starting the stack (%o)', (environment) => {
  composeConfig(environment as Record<string, string>)

  expect(resetSetup).toThrow('Nothing was started or reset.')
  expect(commands()).toHaveLength(1)
})

it('refuses a remote Docker context before running Compose', () => {
  vi.stubEnv('DOCKER_CONTEXT', 'remote')
  exec.mockReturnValueOnce('ssh://remote-engine\n')

  expect(resetSetup).toThrow('requires a local Docker Unix socket')
  expect(commands()).toEqual([contextInspect])
  expect(stat).not.toHaveBeenCalled()
})

it('refuses a remote DOCKER_HOST before running Docker', () => {
  vi.stubEnv('DOCKER_HOST', 'tcp://remote-engine:2376')

  expect(resetSetup).toThrow('requires a local Docker Unix socket')
  expect(commands()).toEqual([])
})

it('refuses a missing local socket before running Compose', () => {
  stat.mockReturnValue(undefined)

  expect(resetSetup).toThrow('requires a local Docker Unix socket')
  expect(commands()).toEqual([])
})
