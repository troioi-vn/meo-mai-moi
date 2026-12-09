import { writeFileSync } from 'node:fs'
import type { Reporter, TestModule, TestRunEndReason, TestSpecification } from 'vitest/node'

export default class FrontendCiReporter implements Reporter {
  private selectedFiles = 0

  onTestRunStart(specifications: readonly TestSpecification[]) {
    this.selectedFiles = specifications.length
  }

  onTestRunEnd(modules: readonly TestModule[], _errors: unknown, result: TestRunEndReason) {
    const report = process.env.CI_FRONTEND_TEST_REPORT
    if (!report) return

    let environmentMs = 0
    let setupMs = 0
    for (const module of modules) {
      const diagnostic = module.diagnostic()
      environmentMs += diagnostic.environmentSetupDuration
      setupMs += diagnostic.setupDuration
    }

    writeFileSync(
      report,
      JSON.stringify({
        result,
        selectedFiles: this.selectedFiles,
        environmentWorkerMs: Math.round(environmentMs),
        setupWorkerMs: Math.round(setupMs),
      })
    )
  }
}
