import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deployPages } from './pages-deploy.mjs'

const createRoute = 'POST /repos/{owner}/{repo}/pages/deployments'
const getRoute = 'GET /repos/{owner}/{repo}/pages/deployments/{pages_deployment_id}'
const cancelRoute = 'POST /repos/{owner}/{repo}/pages/deployments/{pages_deployment_id}/cancel'
const created = { id: 'deployment-1', page_url: 'https://antoniotoni.github.io/ksp-deltav/' }
const environment = { PAGES_VALIDATED_ARTIFACT_ID: '14915702026', GITHUB_SHA: 'a'.repeat(40) }
const httpError = status => Object.assign(new Error('sensitive request details'), { status })

function fixture({ createError, statuses = ['succeed'], controller = new AbortController(), onWait = () => {} } = {}) {
  const calls = [], logs = [], waits = []
  const outputs = {}
  let clock = 0
  const api = {
    core: {
      info: value => logs.push(value), warning: value => logs.push(value),
      setOutput: (key, value) => { outputs[key] = value },
      getIDToken: async () => 'synthetic-token',
    },
    context: { repo: { owner: 'AntonioToni', repo: 'ksp-deltav' } },
    github: { request: async (route, parameters) => {
      calls.push({ route, parameters })
      if (route === createRoute) {
        if (createError) throw createError
        return { data: created }
      }
      assert.equal(parameters.pages_deployment_id, created.id)
      if (route === cancelRoute) return { status: 204 }
      assert.equal(route, getRoute)
      const status = statuses.shift() ?? 'deployment_in_progress'
      if (status instanceof Error) throw status
      return { data: { status } }
    } },
  }
  const options = {
    environment,
    signal: controller.signal,
    now: () => clock,
    wait: async delay => { waits.push(delay); clock += delay; onWait() },
  }
  return { api, options, calls, waits, outputs, logs, run: () => deployPages(api, options) }
}

test('creates once using the validated ID and OIDC, and retries only transient status reads', async () => {
  const { run, calls, waits, outputs, logs } = fixture({ statuses: [httpError(404), 'deployment_attempt_error', httpError(503), 'succeed'] })
  await run()
  assert.deepEqual(calls.map(call => call.route), [createRoute, getRoute, getRoute, getRoute, getRoute])
  const { request, ...create } = calls[0].parameters
  assert.deepEqual(create, { owner: 'AntonioToni', repo: 'ksp-deltav',
    artifact_id: 14915702026, pages_build_version: environment.GITHUB_SHA, oidc_token: 'synthetic-token' })
  assert.ok(request.signal instanceof AbortSignal)
  assert.deepEqual(waits, [5000, 7500, 11250, 16875])
  assert.deepEqual(outputs, { page_url: created.page_url, deployment_id: created.id })
  assert.ok(logs.every(line => !line.includes('synthetic-token') && !line.includes('sensitive request details')))
})

test('never repeats a create with an ambiguous or rejected response', async () => {
  for (const createError of [httpError(503), httpError(422), new DOMException('timed out', 'TimeoutError')]) {
    const { run, calls, outputs } = fixture({ createError })
    await assert.rejects(run(), /No second create request was sent/)
    assert.deepEqual(calls.map(call => call.route), [createRoute])
    assert.deepEqual(outputs, {})
  }
})

test('does not create a deployment without the verified ID and trusted build version', async () => {
  const { api, options, calls } = fixture()
  for (const input of [{ ...environment, PAGES_VALIDATED_ARTIFACT_ID: '' },
    { ...environment, PAGES_VALIDATED_ARTIFACT_ID: '999999999999999999' }, { ...environment, GITHUB_SHA: '' }]) {
    await assert.rejects(deployPages(api, { ...options, environment: input }), /Missing validated Pages artifact ID or publisher commit/)
  }
  assert.deepEqual(calls, [])
})

test('surfaces terminal errors without creating or cancelling another deployment', async () => {
  const { run, calls, outputs } = fixture({ statuses: ['deployment_content_failed'] })
  await assert.rejects(run(), /ended with status deployment_content_failed/)
  assert.deepEqual(calls.map(call => call.route), [createRoute, getRoute])
  assert.equal(outputs.deployment_id, undefined)
})

test('caps status failures and cancels only the known pending deployment', async () => {
  for (const [statuses, expectedPolls] of [[Array.from({ length: 10 }, () => httpError(503)), 10], [[httpError(403)], 1]]) {
    const { run, calls } = fixture({ statuses })
    await assert.rejects(run(), /status lookup failed/)
    assert.deepEqual(calls.map(call => call.route), [createRoute, ...Array(expectedPolls).fill(getRoute), cancelRoute])
  }
})

test('bounds polling and cancels on timeout', async () => {
  const { run, calls, waits } = fixture({ statuses: [] })
  await assert.rejects(run(), /Timed out waiting/)
  assert.equal(waits.reduce((total, delay) => total + delay, 0), 600_000)
  assert.equal(calls.at(-1).route, cancelRoute)
  assert.equal(calls.filter(call => call.route === createRoute).length, 1)
})

test('cancels the pending deployment on workflow interruption', async () => {
  const controller = new AbortController()
  const { run, calls } = fixture({ controller, onWait: () => controller.abort(new Error('interrupted')) })
  await assert.rejects(run(), /interrupted/)
  assert.deepEqual(calls.map(call => call.route), [createRoute, cancelRoute])
})
