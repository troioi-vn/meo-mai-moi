import type { Reporter, TestModule, TestRunEndReason, TestSpecification } from 'vitest/node'

function pipelineQueueSeconds() {
  const created = Number(process.env.CI_PIPELINE_CREATED)
  const started = Number(process.env.CI_PIPELINE_STARTED)
  return Number.isSafeInteger(created) &&
    Number.isSafeInteger(started) &&
    created > 0 &&
    started >= created
    ? started - created
    : null
}

export default class FrontendCiReporter implements Reporter {
  private selectedFiles = 0

  onTestRunStart(specifications: readonly TestSpecification[]) {
    this.selectedFiles = specifications.length
  }

  onTestRunEnd(modules: readonly TestModule[], _errors: unknown, result: TestRunEndReason) {
    let environmentMs = 0
    let setupMs = 0
    for (const module of modules) {
      const diagnostic = module.diagnostic()
      environmentMs += diagnostic.environmentSetupDuration
      setupMs += diagnostic.setupDuration
    }

    console.log(
      'Frontend CI metrics ' +
        JSON.stringify({
          mode: process.env.CI_FRONTEND_TEST_MODE,
          result,
          selectedFiles: this.selectedFiles,
          pipelineQueueSeconds: pipelineQueueSeconds(),
          vitestSeconds: Math.round(process.uptime() * 1000) / 1000,
          environmentWorkerMs: Math.round(environmentMs),
          setupWorkerMs: Math.round(setupMs),
        })
    )
  }
}
