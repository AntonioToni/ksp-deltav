import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  eligibleRun, positiveInteger, trustedPullRequest,
} from './deployment-core.mjs'

const sha = character => character.repeat(40)
const repository = { id: 101, full_name: 'AntonioToni/ksp-deltav', default_branch: 'main' }
const pullRequest = () => ({
  number: 24, state: 'open',
  base: { ref: 'main', repo: { id: repository.id } },
  head: { sha: sha('a'), ref: 'feat/example', repo: { id: repository.id, full_name: repository.full_name } },
})
const target = { kind: 'preview', number: 24, sha: sha('a'), branch: 'feat/example' }
const run = () => ({
  workflow_id: 50, head_repository: { id: repository.id, full_name: repository.full_name },
  head_sha: target.sha, head_branch: target.branch, event: 'pull_request',
  id: 500, run_attempt: 2, status: 'completed', conclusion: 'success',
})
describe('trusted deployment source and run identities', () => {
  it('accepts only positive safe integer identifiers', () => {
    for (const valid of [1, 24, Number.MAX_SAFE_INTEGER]) assert.equal(positiveInteger(valid), true)
    for (const invalid of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, true, '24', null]) assert.equal(positiveInteger(invalid), false)
  })

  it('accepts an open same-repository PR targeting main or v2 and rejects forks and other targets', () => {
    assert.equal(trustedPullRequest(pullRequest(), repository), true)
    const development = { ...pullRequest(), base: { ...pullRequest().base, ref: 'develop/v2.0.0' } }
    assert.equal(trustedPullRequest(development, repository), true)
    assert.equal(trustedPullRequest(development, { ...repository, default_branch: 'other' }), false)
    const variants = [
      { base: { ...pullRequest().base, ref: 'develop/v2.0.0-other' } },
      { state: 'closed' }, { number: 0 },
      { base: { ref: 'another-feature', repo: { id: repository.id } } },
      { base: { ref: 'main', repo: { id: 999 } } },
      { head: { ...pullRequest().head, sha: 'unverified' } },
      { head: { ...pullRequest().head, repo: { id: 999, full_name: 'fork/ksp-deltav' } } },
      { head: { ...pullRequest().head, repo: { id: repository.id, full_name: 'fork/ksp-deltav' } } },
      { head: { ...pullRequest().head, repo: null } },
    ]
    for (const change of variants) assert.equal(trustedPullRequest({ ...pullRequest(), ...change }, repository), false)
  })

  it('binds an API run to the actual workflow, repository, source head, branch and event', () => {
    assert.equal(eligibleRun(run(), 50, repository, target), true)
    // The API can omit pull_requests; it is not a provenance requirement.
    assert.equal(eligibleRun({ ...run(), pull_requests: [] }, 50, repository, target), true)
    for (const change of [
      { workflow_id: 51 }, { head_sha: sha('d') }, { head_branch: 'another-branch' },
      { event: 'pull_request_target' }, { event: 'workflow_dispatch' },
      { id: 0 }, { run_attempt: 0 }, { run_attempt: '2' },
      { head_repository: { id: 999, full_name: repository.full_name } },
      { head_repository: { id: repository.id, full_name: 'fork/ksp-deltav' } },
    ]) assert.equal(eligibleRun({ ...run(), ...change }, 50, repository, target), false)
  })

  it('allows production push/manual runs only for the verified main source', () => {
    const production = { kind: 'production', sha: sha('e'), branch: 'main' }
    const mainRun = { ...run(), head_sha: production.sha, head_branch: 'main' }
    assert.equal(eligibleRun({ ...mainRun, event: 'push' }, 50, repository, production), true)
    assert.equal(eligibleRun({ ...mainRun, event: 'workflow_dispatch' }, 50, repository, production), true)
    assert.equal(eligibleRun({ ...mainRun, event: 'pull_request' }, 50, repository, production), false)
    assert.equal(eligibleRun({ ...mainRun, event: 'push', head_branch: 'feature' }, 50, repository, production), false)
  })
})
