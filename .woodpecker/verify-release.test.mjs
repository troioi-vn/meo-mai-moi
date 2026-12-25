import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { verifyRelease } from './verify-release.mjs'

test('release proof', async (t) => {
  const root = process.cwd()
  const dir = mkdtempSync(join(tmpdir(), 'release-proof-'))
  process.chdir(dir)
  t.after(() => {
    process.chdir(root)
    rmSync(dir, { recursive: true, force: true })
  })

  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', input: '' }).trim()
  git('init', '-q')
  git('config', 'user.email', 'test@example.org')
  git('config', 'user.name', 'Test')
  const empty = git('write-tree')
  const base = git('commit-tree', empty)
  writeFileSync('change', 'tested')
  git('add', 'change')
  const tree = git('write-tree')
  const head = git('commit-tree', tree, '-p', base)
  const merge = git('commit-tree', tree, '-p', base, '-p', head)
  git('update-ref', 'HEAD', merge)

  const ci = 'https://ci.example.org'
  const repo = 'owner/app'
  const env = { CI_COMMIT_SHA: merge, CI_REPO: repo, CI_SYSTEM_URL: ci, CI_REPO_ID: '7' }
  const pr = {
    number: 42,
    merged_at: new Date().toISOString(),
    merge_commit_sha: merge,
    head: { sha: head, ref: 'dev' },
    base: { ref: 'main', repo: { full_name: repo } },
  }
  const status = {
    context: 'ci/woodpecker/pr/test',
    state: 'success',
    target_url: `${ci}/repos/7/pipeline/99/1`,
  }
  const children = ['deps', 'backend', 'frontend', 'build', 'e2e_smoke'].map((name) => ({
    name,
    state: 'success',
  }))
  const workflow = { name: 'test', pid: 1, state: 'success', children }
  const run = {
    number: 99,
    branch: 'main',
    refspec: 'dev:main',
    ref: 'refs/pull/42/merge',
    event: 'pull_request',
    commit: head,
    status: 'success',
    workflows: [workflow],
  }

  function check({ pulls = [pr], statuses = [status], pipeline = run } = {}) {
    const api = `https://api.github.com/repos/${repo}/commits`
    const responses = new Map([
      [`${api}/${merge}/pulls?per_page=100`, pulls],
      [`${api}/${head}/statuses?per_page=100`, statuses],
      [`${ci}/api/repos/7/pipelines/99`, pipeline],
    ])
    return verifyRelease(env, (url) => responses.get(url))
  }

  await check({ statuses: [{ context: 'other' }, status, { ...status, state: 'failure' }] })
  for (const [name, evidence] of Object.entries({
    'no PR': { pulls: [] },
    'ambiguous PR': { pulls: [pr, pr] },
    'wrong head': { pulls: [{ ...pr, head: { sha: base } }] },
    'missing check': { statuses: [] },
    'malformed status': { statuses: [{}, status] },
    'wrong workflow': { pipeline: { ...run, workflows: [{ ...workflow, pid: 2 }] } },
    'failed workflow': { pipeline: { ...run, workflows: [{ ...workflow, state: 'failure' }] } },
    'newer failure': { statuses: [{ ...status, state: 'failure' }, status] },
    'pending retry': { statuses: [{ ...status, state: 'pending' }, status] },
    'untrusted link': {
      statuses: [{ ...status, target_url: 'https://other.example.org/repos/7/pipeline/99/1' }],
    },
    'different PR': { pipeline: { ...run, ref: 'refs/pull/43/merge' } },
    'affected tests': { pipeline: { ...run, branch: 'dev', refspec: 'feature:dev' } },
    'different commit': { pipeline: { ...run, commit: base } },
    'failed pipeline': { pipeline: { ...run, status: 'failure' } },
    'ambiguous workflow': { pipeline: { ...run, workflows: [workflow, workflow] } },
    'missing smoke': {
      pipeline: { ...run, workflows: [{ ...workflow, children: children.slice(0, -1) }] },
    },
  })) {
    await t.test(name, () => assert.rejects(check(evidence)))
  }
  for (const response of [new Response('', { status: 403 }), new Response('invalid JSON')]) {
    t.mock.method(globalThis, 'fetch', async () => response)
    await assert.rejects(verifyRelease(env))
    t.mock.restoreAll()
  }
  await assert.rejects(
    verifyRelease(env, () => {
      throw new Error('unreachable')
    }),
    /unreachable/
  )
  for (const commit of [head, git('commit-tree', empty, '-p', base, '-p', head)]) {
    git('update-ref', 'HEAD', commit)
    await assert.rejects(
      verifyRelease({ ...env, CI_COMMIT_SHA: commit }),
      /two-parent|changed the PR tree/
    )
  }
})
