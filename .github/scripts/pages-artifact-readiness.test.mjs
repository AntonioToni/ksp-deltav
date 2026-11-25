import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { waitForPagesArtifact } from './pages-artifact-readiness.mjs'
import { deployPages } from './pages-deploy.mjs'

const runtimeToken = `header.${Buffer.from(JSON.stringify({ scp: 'Actions.OtherScope Actions.Results:run-backend:job-backend' })).toString('base64url')}.signature`
const environment = {
  GITHUB_RUN_ID: '45384828548',
  GITHUB_RUN_ATTEMPT: '2',
  PAGES_ARTIFACT_NAME: 'github-pages-45384828548-2',
  PAGES_ARTIFACT_ID: '14915702026',
  ACTIONS_RUNTIME_TOKEN: runtimeToken,
  ACTIONS_RESULTS_URL: 'https://results.example.test/context',
}
const expected = { name: environment.PAGES_ARTIFACT_NAME, database_id: environment.PAGES_ARTIFACT_ID, workflow_run_backend_id: 'run-backend' }
const stale = { ...expected, name: 'github-pages-45384828548-1', database_id: '14915702025' }

function fixture(replies) {
  const requests = [], waits = [], logs = []
  const options = {
    environment,
    fetcher: async (url, init) => {
      requests.push({ url, init })
      assert.ok(replies.length, 'unexpected artifact lookup')
      const reply = replies.shift()
      if (reply instanceof Error) throw reply
      if (typeof reply === 'number') return new Response('{}', { status: reply })
      return Response.json(reply)
    },
    wait: async delay => { waits.push(delay) },
    log: message => { logs.push(message) },
  }
  return { options, requests, waits, logs }
}

describe('consolidated Pages artifact readiness', () => {
  test('uses the runner-scoped Results lookup and accepts the exact uploaded ID immediately', async () => {
    const { options, requests, waits, logs } = fixture([{ artifacts: [stale, expected] }])
    assert.equal(await waitForPagesArtifact(options), 14915702026)
    assert.equal(requests.length, 1)
    const [{ url, init }] = requests
    assert.equal(url.href, 'https://results.example.test/twirp/github.actions.results.api.v1.ArtifactService/ListArtifacts')
    assert.equal(init.method, 'POST')
    assert.equal(init.headers.authorization, `Bearer ${runtimeToken}`)
    assert.deepEqual(JSON.parse(init.body), { workflow_run_backend_id: 'run-backend', workflow_job_run_backend_id: 'job-backend' })
    assert.equal(init.redirect, 'error')
    assert.ok(init.signal instanceof AbortSignal)
    assert.deepEqual(waits, [])
    assert.match(logs[0], /ID 14915702026.*attempt 2.*lookup 1/)
    assert.ok(logs.every(message => !message.includes(runtimeToken)))
  })

  test('waits for metadata propagation and retries transient service errors without re-uploading', async () => {
    const { options, requests, waits, logs } = fixture([
      {}, { artifacts: [stale] }, 429, new DOMException('timed out', 'TimeoutError'), 503, { artifacts: [stale, expected] },
    ])
    await waitForPagesArtifact(options)
    assert.equal(requests.length, 6)
    assert.deepEqual(waits, [1000, 2000, 4000, 8000, 15000])
    assert.match(logs[0], /artifact not listed yet/)
    assert.match(logs[3], /request timed out/)
    assert.match(logs.at(-1), /lookup 6/)
  })

  test('fails after a bounded wait when the uploaded artifact remains invisible', async () => {
    const { options, requests, waits } = fixture(Array.from({ length: 6 }, () => ({ artifacts: [stale] })))
    await assert.rejects(waitForPagesArtifact(options), /ID 14915702026.*unavailable after 6 Actions Results lookups/)
    assert.equal(requests.length, 6)
    assert.equal(waits.reduce((total, delay) => total + delay, 0), 30000)
  })

  test('deploys the validated ID even when a second listing would only see a previous attempt', async () => {
    const replies = [{ artifacts: [] }, { artifacts: [stale, expected] }, { artifacts: [stale] }]
    const { options, requests } = fixture(replies)
    const createPayloads = []
    const artifactId = await waitForPagesArtifact(options)
    await deployPages({
      core: { info() {}, setOutput() {}, getIDToken: async () => 'oidc' },
      context: { repo: { owner: 'AntonioToni', repo: 'ksp-deltav' } },
      github: { request: async (route, parameters) => {
        if (route.startsWith('GET ')) return { data: { status: 'succeed' } }
        createPayloads.push(parameters)
        return { data: { id: 'deployment-1', page_url: 'https://example.test/' } }
      } },
    }, { environment: { GITHUB_SHA: 'a'.repeat(40), PAGES_VALIDATED_ARTIFACT_ID: String(artifactId) }, wait: async () => {} })
    assert.equal(requests.length, 2)
    assert.deepEqual(replies, [{ artifacts: [stale] }])
    assert.deepEqual(createPayloads.map(payload => payload.artifact_id), [14915702026])
  })

  test('fails after the same bounded wait when the Results service stays unavailable', async () => {
    const { options, requests } = fixture([new TypeError('fetch failed'), 503, 503, 503, 503, 503])
    await assert.rejects(waitForPagesArtifact(options), /unavailable after 6 Actions Results lookups \(HTTP 503\)/)
    assert.equal(requests.length, 6)
  })

  for (const [label, artifacts, error] of [
    ['duplicate names', [expected, { ...expected, database_id: '14915702027' }], /returned 2 artifacts/],
    ['the wrong artifact ID', [{ ...expected, database_id: stale.database_id }], /unexpected identity/],
    ['the wrong artifact run', [{ ...expected, workflow_run_backend_id: 'other-run' }], /unexpected identity/],
    ['the right ID with the wrong name', [{ ...stale, database_id: expected.database_id }], /unexpected name/],
  ]) {
    test(`rejects ${label} immediately`, async () => {
      const { options, requests, waits } = fixture([{ artifacts }])
      await assert.rejects(waitForPagesArtifact(options), error)
      assert.equal(requests.length, 1)
      assert.deepEqual(waits, [])
    })
  }

  test('surfaces permission and malformed-response errors without retrying', async () => {
    for (const [reply, error] of [[403, /HTTP 403/], [{ artifacts: 'invalid' }, /invalid artifact list/]]) {
      const { options, requests, waits } = fixture([reply])
      await assert.rejects(waitForPagesArtifact(options), error)
      assert.equal(requests.length, 1)
      assert.deepEqual(waits, [])
    }
  })

  test('rejects missing upload metadata or runner scope before contacting the service', async () => {
    const { options, requests } = fixture([])
    await assert.rejects(waitForPagesArtifact({
      ...options, environment: { ...environment, PAGES_ARTIFACT_ID: '' },
    }), /uploaded Pages artifact identity/)
    const tokenWithoutScope = `header.${Buffer.from('{}').toString('base64url')}.signature`
    await assert.rejects(waitForPagesArtifact({
      ...options, environment: { ...environment, ACTIONS_RUNTIME_TOKEN: tokenWithoutScope },
    }), /run and job scope/)
    await assert.rejects(waitForPagesArtifact({
      ...options, environment: { ...environment, ACTIONS_RESULTS_URL: 'http://results.example.test' },
    }), /invalid Actions Results service URL/i)
    assert.equal(requests.length, 0)
  })
})
