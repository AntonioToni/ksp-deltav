import { setTimeout as sleep } from 'node:timers/promises'
import { positiveInteger } from './deployment-core.mjs'

// Match deploy-pages v5.0.1's DefaultArtifactClient.listArtifacts() lookup,
// including the unfiltered list so duplicate names cannot be hidden.
const listPath = '/twirp/github.actions.results.api.v1.ArtifactService/ListArtifacts'
const retryDelays = [1000, 2000, 4000, 8000, 15000]
const requestTimeoutMs = 5000

function listRequest(environment) {
  const token = environment.ACTIONS_RUNTIME_TOKEN
  if (!token || !environment.ACTIONS_RESULTS_URL) throw new Error('Missing Actions Results runtime configuration.')
  const url = new URL(listPath, environment.ACTIONS_RESULTS_URL)
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Actions Results service URL.')

  // Read routing identifiers from the runner-supplied token. The service
  // authenticates the original bearer token and enforces its scope.
  let scope
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    if (typeof claims.scp === 'string') scope = claims.scp.split(/\s+/).find(part => part.startsWith('Actions.Results:'))
  } catch {
    throw new Error('Invalid Actions Results runtime token.')
  }
  const [, run, job, extra] = scope?.split(':') ?? []
  if (!run || !job || extra !== undefined) throw new Error('Missing or invalid Actions Results run and job scope.')

  return { url, run, init: {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    redirect: 'error',
    body: JSON.stringify({ workflow_run_backend_id: run, workflow_job_run_backend_id: job }),
  } }
}

async function lookup(fetcher, request) {
  try {
    const response = await fetcher(request.url, { ...request.init, signal: AbortSignal.timeout(requestTimeoutMs) })
    if (!response.ok) {
      const status = response.status
      await response.body?.cancel()
      if (status === 408 || status === 429 || status >= 500) return { transient: `HTTP ${status}` }
      throw new Error(`Actions Results artifact lookup failed with HTTP ${status}.`)
    }
    const body = await response.json()
    // Protobuf JSON may omit an empty repeated field.
    const artifacts = body?.artifacts ?? []
    if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(artifacts)
      || artifacts.some(artifact => !artifact || typeof artifact.name !== 'string')) {
      throw new Error('Actions Results returned an invalid artifact list.')
    }
    return { artifacts }
  } catch (error) {
    // Fetch failures and timeouts are retryable. JSON/schema errors and
    // permission failures are surfaced immediately without logging the token.
    if (error instanceof TypeError || error.name === 'TimeoutError') {
      return { transient: error.name === 'TimeoutError' ? 'request timed out' : 'network request failed' }
    }
    throw error
  }
}

export async function waitForPagesArtifact({ environment = process.env, fetcher = fetch, wait = sleep, log = console.log } = {}) {
  const { GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: attempt, PAGES_ARTIFACT_NAME: name, PAGES_ARTIFACT_ID: id } = environment
  if (!/^[1-9]\d*$/.test(id ?? '') || !positiveInteger(Number(id))
    || !/^[1-9]\d*$/.test(runId ?? '') || !/^[1-9]\d*$/.test(attempt ?? '')
    || name !== `github-pages-${runId}-${attempt}`) {
    throw new Error('Missing or invalid uploaded Pages artifact identity.')
  }
  const request = listRequest(environment)
  const identity = `Pages artifact "${name}" (ID ${id}, run ${runId}, attempt ${attempt})`
  for (let index = 0; index <= retryDelays.length; index++) {
    const { artifacts = [], transient } = await lookup(fetcher, request)
    const matches = artifacts.filter(artifact => artifact.name === name)
    if (matches.length > 1) throw new Error(`Actions Results returned ${matches.length} artifacts named "${name}".`)
    if (matches.length === 1) {
      const artifact = matches[0]
      const artifactRun = artifact.workflow_run_backend_id ?? artifact.workflowRunBackendId
      if (String(artifact.database_id ?? artifact.databaseId) !== id || (artifactRun && artifactRun !== request.run)) {
        throw new Error(`Actions Results returned an unexpected identity for ${identity}.`)
      }
      log(`${identity} is visible to Actions Results (lookup ${index + 1}).`)
      return Number(id)
    }
    if (artifacts.some(artifact => String(artifact.database_id ?? artifact.databaseId) === id)) {
      throw new Error(`Actions Results returned an unexpected name for ${identity}.`)
    }
    const reason = transient ?? 'artifact not listed yet'
    const delay = retryDelays[index]
    if (delay === undefined) throw new Error(`${identity} is unavailable after ${index + 1} Actions Results lookups (${reason}).`)
    log(`${identity}: lookup ${index + 1}, ${reason}. Retrying in ${delay / 1000}s.`)
    await wait(delay)
  }
}
