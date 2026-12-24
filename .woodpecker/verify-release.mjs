// A nonzero exit asks test.yml to run the full gate, including on API errors.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

export async function verifyRelease(env, read = get) {
  const { CI_COMMIT_SHA: merge, CI_REPO: repo, CI_SYSTEM_URL: ci, CI_REPO_ID: id } = env
  const checkout = git('show', '-s', '--format=%H %T %P', 'HEAD')
  const [commit, tree, base, head, ...extra] = checkout.split(' ')
  assert.equal(commit, merge, 'Wrong checkout')
  assert(base && head && !extra.length, 'Expected a two-parent merge')
  assert.equal(tree, git('rev-parse', `${head}^{tree}`), 'The merge changed the PR tree')

  const api = `https://api.github.com/repos/${repo}/commits`
  const pulls = await read(`${api}/${merge}/pulls?per_page=100`)
  assert(Array.isArray(pulls) && pulls.length === 1, 'Expected one associated PR')
  const [pr] = pulls
  assert(
    Number.isSafeInteger(pr.number) &&
      pr.merged_at &&
      pr.merge_commit_sha === merge &&
      pr.head.sha === head &&
      pr.base.ref === 'main' &&
      pr.base.repo.full_name === repo,
    'Wrong release PR'
  )

  // GitHub lists statuses newest first. Never look past a newer pending or
  // failed attempt, or trust a dev PR that ran only affected frontend tests.
  const statuses = await read(`${api}/${head}/statuses?per_page=100`)
  const required = 'ci/woodpecker/pr/test'
  const latest = statuses.find((status) => status.context.toLowerCase() === required)
  assert(latest?.context === required && latest.state === 'success', 'Latest pr/test did not pass')
  const prefix = `${ci}/repos/${id}/pipeline/`
  assert(latest.target_url.startsWith(prefix), 'Wrong CI repository')
  const target = /^(\d+)\/(\d+)$/.exec(latest.target_url.slice(prefix.length))
  assert(target, 'Expected a workflow link')
  const [, number, pid] = target
  const run = await read(`${ci}/api/repos/${id}/pipelines/${number}`)
  assert(
    run.number === Number(number) &&
      run.event === 'pull_request' &&
      run.branch === 'main' &&
      run.refspec === `${pr.head.ref}:main` &&
      run.commit === head &&
      run.status === 'success' &&
      [`refs/pull/${pr.number}/merge`, `refs/pull/${pr.number}/head`].includes(run.ref),
    'Expected a passing run for this release PR'
  )
  const tests = run.workflows.filter((workflow) => workflow.name === 'test')
  assert(
    tests.length === 1 && tests[0].pid === Number(pid) && tests[0].state === 'success',
    'No unambiguous successful test workflow'
  )
  // The detached server is stopped at teardown. Check the completed jobs.
  for (const name of ['deps', 'backend', 'frontend', 'build', 'e2e_smoke']) {
    const jobs = tests[0].children.filter((job) => job.name === name)
    assert(jobs.length === 1 && jobs[0].state === 'success', `Missing passing ${name} step`)
  }
  console.log(`Tree ${tree} passed pr/test on ${head} in pipeline ${number}.`)
}

if (import.meta.main) {
  try {
    await verifyRelease(process.env)
    writeFileSync('.ci-reused', '', { flag: 'wx' })
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
