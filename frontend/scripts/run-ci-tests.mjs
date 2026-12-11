import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , mode, ...args] = process.argv
const directory = mkdtempSync(join(tmpdir(), 'frontend-ci-'))
const report = join(directory, 'vitest.json')
const start = performance.now()
const child = spawnSync('./node_modules/.bin/vp', ['test', 'run', ...args], {
  env: { ...process.env, CI_FRONTEND_TEST_REPORT: report },
  stdio: 'inherit',
})
const vitestSeconds = Math.round(performance.now() - start) / 1000
const exitCode = child.status ?? (child.signal ? 128 + constants.signals[child.signal] : 1)
process.exitCode = exitCode
if (child.error) console.error(child.error.message)

let vitest = {
  result: null,
  selectedFiles: null,
  environmentWorkerMs: null,
  setupWorkerMs: null,
}
try {
  vitest = JSON.parse(readFileSync(report, 'utf8'))
} catch (error) {
  if (error.code !== 'ENOENT') console.error(error.message)
} finally {
  rmSync(directory, { recursive: true, force: true })
}

const created = Number(process.env.CI_PIPELINE_CREATED)
const started = Number(process.env.CI_PIPELINE_STARTED)
const pipelineQueueSeconds =
  Number.isSafeInteger(created) &&
  Number.isSafeInteger(started) &&
  created > 0 &&
  started >= created
    ? started - created
    : null

console.log(
  'Frontend CI metrics ' +
    JSON.stringify({ mode, exitCode, vitestSeconds, pipelineQueueSeconds, ...vitest })
)
