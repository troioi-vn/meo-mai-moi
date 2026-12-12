import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'
import { execSync } from 'node:child_process'
import globalSetup from '../e2e/global-setup'

vi.mock('node:child_process', () => ({ execSync: vi.fn() }))

const exec = vi.mocked(execSync)
const commands = () => exec.mock.calls.map(([command]) => command)
const composeConfig = (config: object) => {
  exec.mockImplementation((command) => (command.includes(' config ') ? JSON.stringify(config) : ''))
}

beforeEach(() => {
  exec.mockReset()
  vi.useFakeTimers()
  vi.spyOn(console, 'log').mockImplementation(() => undefined)
  vi.stubEnv('SKIP_E2E_SETUP', undefined)
  vi.stubEnv('E2E_RESET_DB', undefined)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

it('runs no command by default and says how to opt in', async () => {
  await globalSetup()

  expect(commands()).toEqual([])
  expect(console.log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('E2E_RESET_DB=true'))
})

it('runs no command when SKIP_E2E_SETUP is set next to the opt-in', async () => {
  vi.stubEnv('SKIP_E2E_SETUP', 'true')
  vi.stubEnv('E2E_RESET_DB', 'true')

  await globalSetup()

  expect(commands()).toEqual([])
})

it('names the project and database before touching anything, then resets', async () => {
  vi.stubEnv('E2E_RESET_DB', 'true')
  composeConfig({
    name: 'stack',
    services: { backend: { environment: { DB_DATABASE: 'some_db' } } },
  })

  const setup = globalSetup()
  expect(console.log).toHaveBeenCalledWith(expect.stringMatching(/"stack".*WIPING.*"some_db"/))
  expect(vi.mocked(console.log).mock.invocationCallOrder[0]).toBeLessThan(
    exec.mock.invocationCallOrder[1]!
  )
  await vi.runAllTimersAsync()
  await setup

  expect(commands().some((command) => command.endsWith('migrate:fresh'))).toBe(true)
})

it('refuses the reset when it cannot name the database', async () => {
  vi.stubEnv('E2E_RESET_DB', 'true')
  composeConfig({ name: 'stack', services: {} })

  await expect(globalSetup()).rejects.toThrow('nothing was done')
  expect(commands()).toHaveLength(1)
})
