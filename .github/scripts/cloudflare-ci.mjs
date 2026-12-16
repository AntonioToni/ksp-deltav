import { join } from 'node:path'
import { lstat, mkdtemp, readFile, rename } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { artifactName, downloadSnapshot, entryDeclarationPath, legacyEntries, parseEntryDeclaration, project } from './cloudflare-build.mjs'
import { eligibleRun, positiveInteger, previewBase, SHA, trustedPullRequest } from './deployment-core.mjs'
import { cloudflareUrl } from '../../src/build/deployment.ts'

const previewWorkflow = 'cloudflare-pr-build.yml'
const productionWorkflow = 'cloudflare-production.yml'
const marker = '<!-- ksp-deltav-cloudflare-preview -->'
export const worker = 'ksp-deltav'

function configuration(context) {
  if (`${context.repo.owner}/${context.repo.repo}` !== project || context.ref !== 'refs/heads/main') throw new Error('Expected trusted main workflow code.')
  return context.repo
}

export function sameRepository(pr, repository) {
  return repository.default_branch === 'main' && previewBase(pr.base?.ref)
    && pr.base?.repo?.id === repository.id && pr.head?.repo?.id === repository.id
    && pr.head.repo.full_name === repository.full_name
}

// Never infer a target from a shared source branch. Associations may be
// missing, but when supplied they must identify one matching head.
function associatedPR(run, candidates) {
  if (candidates.length !== 1) return
  const [pr] = candidates
  if (previewBase(pr.base?.ref) && pr.head?.sha === run.head_sha && pr.head.ref === run.head_branch) return pr
}

export function choosePreviewRun(runs, workflowId, repository, pr) {
  if (!trustedPullRequest(pr, repository)) return undefined
  return runs.filter(run => {
    if (run.status !== 'completed' || run.conclusion !== 'success'
      || !eligibleRun(run, workflowId, repository, { kind: 'preview', sha: pr.head.sha, branch: pr.head.ref })) return false
    if (!run.pull_requests?.length) return true
    const linked = associatedPR(run, run.pull_requests)
    return linked?.number === pr.number && linked.base.ref === pr.base.ref
  })
    .sort((a, b) => b.id - a.id || b.run_attempt - a.run_attempt)[0]
}

export async function discoverPreviewRun({ github, context, core }, coordinates, workflowId, repository, pr) {
  if (!trustedPullRequest(pr, repository)) return undefined

  const { listWorkflowRuns, getWorkflowRun } = github.rest.actions
  const query = { ...coordinates, workflow_id: workflowId, per_page: 100 }
  const matches = await github.paginate(listWorkflowRuns, { ...query, head_sha: pr.head.sha, event: 'pull_request', status: 'success' })
  const choose = runs => choosePreviewRun(runs, workflowId, repository, pr)
  let candidate = choose(matches)

  if (!candidate) {
    core.info('Filtered preview build lookup found no eligible run. Checking recent runs for the workflow.')
    // The filtered search can lag behind the workflow's recent runs and the run-by-ID endpoint.
    for (let page = 1; page <= 2; page++) {
      const { data: { workflow_runs: runs } } = await listWorkflowRuns({ ...query, page })
      candidate = choose(runs)
      if (candidate || runs.length < query.per_page) break
    }
  }

  const trigger = context.eventName === 'workflow_run' ? context.payload.workflow_run : undefined
  candidate = choose([candidate, trigger].filter(Boolean))
  if (!candidate) return undefined

  // A run can be retried under the same ID. Check its current attempt and conclusion.
  const { data: run } = await getWorkflowRun({ ...coordinates, run_id: candidate.id })
  if (run.id !== candidate.id || run.run_attempt < candidate.run_attempt) return undefined
  return choose([run])
}

export async function requestNumber({ github, context, core }) {
  const coordinates = configuration(context)
  const event = context.payload
  let number
  if (context.eventName === 'pull_request_target' && event.action === 'closed'
    && previewBase(event.pull_request.base?.ref) && event.pull_request.head.repo?.full_name === project) number = event.pull_request.number
  if (context.eventName === 'workflow_dispatch') number = Number(event.inputs.pr_number)
  if (context.eventName === 'workflow_run') {
    const run = event.workflow_run
    const workflow = (await github.rest.actions.getWorkflow({ ...coordinates, workflow_id: previewWorkflow })).data
    if (run.event !== 'pull_request' || run.workflow_id !== workflow.id || run.head_repository?.full_name !== project) return
    const candidates = run.pull_requests?.length ? run.pull_requests
      : await github.paginate(github.rest.pulls.list, { ...coordinates, head: `${coordinates.owner}:${run.head_branch}`, state: 'open' })
    number = associatedPR(run, candidates)?.number
  }
  if (positiveInteger(number)) core.setOutput('number', number)
}

export async function verifyPreviewMerge(github, coordinates, manifest, pr) {
  if (!SHA.test(manifest.mergeSha) || manifest.buildSha !== manifest.mergeSha || !SHA.test(manifest.baseSha)) throw new Error('Invalid merge commit identity.')
  if (manifest.baseSha !== pr.base.sha) throw new Error('Preview base advanced or changed. Rebuild the PR merge commit.')
  const merge = (await github.rest.repos.getCommit({ ...coordinates, ref: manifest.mergeSha })).data
  if (merge.parents.length !== 2 || merge.parents[0].sha !== pr.base.sha || merge.parents[1].sha !== pr.head.sha) throw new Error('Preview merge parents do not match the current base and head.')
}

// Both permitted branches can point at the same commit during a retarget.
function previewBaseIdentity(pr) {
  return `${pr.base.ref}@${pr.base.sha}`
}

export async function previewEntries(github, coordinates, manifest, pr) {
  await verifyPreviewMerge(github, coordinates, manifest, pr)
  // Read only data at the verified merge SHA. The archive cannot declare its own required entries.
  let file
  try {
    const response = await github.rest.repos.getContent({
      ...coordinates, path: entryDeclarationPath, ref: manifest.mergeSha,
    })
    file = response.data
  } catch (error) {
    if (error.status === 404) return legacyEntries
    throw error
  }
  if (file.type !== 'file' || file.encoding !== 'base64' || !positiveInteger(file.size)
    || file.size > 1024 || typeof file.content !== 'string') throw new Error('Expected a bounded HTML entry declaration.')
  return parseEntryDeclaration(Buffer.from(file.content, 'base64').toString('utf8'))
}

export async function preparePreview({ github, context, core }, number) {
  if (!positiveInteger(number)) throw new Error('Invalid PR number.')
  const coordinates = configuration(context)
  const repository = (await github.rest.repos.get(coordinates)).data
  const parameters = { ...coordinates, pull_number: number }
  const pr = (await github.rest.pulls.get(parameters)).data
  if (!sameRepository(pr, repository)) return
  if (pr.state === 'closed') { core.setOutput('cleanup', 'true'); return }
  const workflow = (await github.rest.actions.getWorkflow({ ...coordinates, workflow_id: previewWorkflow })).data
  const run = await discoverPreviewRun({ github, context, core }, coordinates, workflow.id, repository, pr)
  if (!run) { core.notice('No validated Cloudflare preview for the current PR head.'); return }
  const identity = { kind: 'preview', sourceSha: pr.head.sha, runId: run.id, runAttempt: run.run_attempt, prNumber: number }
  const artifacts = (await github.paginate(github.rest.actions.listWorkflowRunArtifacts, { ...coordinates, run_id: run.id, per_page: 100 }))
    .filter(artifact => artifact.name === artifactName(identity) && !artifact.expired)
  if (artifacts.length !== 1) throw new Error('Expected exactly one validated artifact from the current preview build.')
  const destination = join(process.env.RUNNER_TEMP, 'cloudflare-preview')
  const manifest = await downloadSnapshot(github, coordinates, artifacts[0], destination, identity,
    snapshot => previewEntries(github, coordinates, snapshot, pr))
  await placeAssets(destination)
  core.setOutput('base', previewBaseIdentity(pr))
  core.setOutput('source', manifest.sourceSha)
  core.setOutput('run_id', manifest.runId)
}

async function placeAssets(directory) {
  // Workspace comes from trusted main and does not contain a build. Never merge
  // archive content into the checkout or allow it to supply Wrangler settings.
  await rename(join(directory, 'site'), 'dist')
}

export async function prepareProduction({ github, context, core }, inputs) {
  const coordinates = configuration(context)
  if (!['push', 'workflow_dispatch'].includes(context.eventName) || inputs.sha !== context.sha || !SHA.test(inputs.sha)) throw new Error('Invalid production run identity.')
  const runId = Number(process.env.GITHUB_RUN_ID), runAttempt = Number(inputs.attempt)
  const artifacts = await github.paginate(github.rest.actions.listWorkflowRunArtifacts, { ...coordinates, run_id: runId, per_page: 100 })
  const artifact = artifacts.find(candidate => candidate.id === Number(inputs.artifactId))
  if (!artifact) throw new Error('The validated production artifact is unavailable.')
  const identity = { kind: 'production', sourceSha: inputs.sha, buildSha: inputs.sha, runId, runAttempt }
  const directory = join(process.env.RUNNER_TEMP, 'cloudflare-production')
  const manifest = await downloadSnapshot(github, coordinates, artifact, directory, identity)
  await placeAssets(directory)
  core.info(`Verified ${manifest.sourceSha} (${manifest.siteDigest}).`)
}

export async function isCurrent({ github, context }, kind, sha, number, base) {
  const coordinates = configuration(context)
  if (kind === 'production') return (await github.rest.repos.getBranch({ ...coordinates, branch: 'main' })).data.commit.sha === sha
  if (!positiveInteger(number)) throw new Error('Invalid PR number.')
  const repository = (await github.rest.repos.get(coordinates)).data
  const pr = (await github.rest.pulls.get({ ...coordinates, pull_number: number })).data
  if (!sameRepository(pr, repository)) return false
  if (kind === 'cleanup') return pr.state === 'closed'
  return kind === 'preview' && trustedPullRequest(pr, repository) && pr.head.sha === sha
    && SHA.test(pr.base.sha ?? '') && previewBaseIdentity(pr) === base
}

export async function productionMayDeploy({ github, context }, sha) {
  const coordinates = configuration(context)
  // Repository variables can be captured when a run is queued. Read the
  // workflow's current state through Actions Read at the traffic switch.
  const workflow = (await github.rest.actions.getWorkflow({ ...coordinates, workflow_id: productionWorkflow })).data
  return workflow.state === 'active' && await isCurrent({ github, context }, 'production', sha)
}

export function productionOrigin(value) {
  if (value === cloudflareUrl) return value
  if (/^https:\/\/ksp-deltav\.[a-z0-9-]+\.workers\.dev\/$/.test(value ?? '')) return value
  throw new Error('CLOUDFLARE_PRODUCTION_URL must be the canonical domain or the exact bootstrap Worker origin, ending in /.')
}

export function uploadedVersion(output) {
  const records = output.trim().split('\n').map(line => JSON.parse(line))
    .filter(record => record.type === 'version-upload')
  if (records.length !== 1 || records[0].worker_name !== worker
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(records[0].version_id ?? '')) {
    throw new Error('Wrangler did not report one version ID for the expected Worker.')
  }
  return records[0].version_id
}

export async function deployProductionVersion({ github, context, core }, { execute = execFileSync, environment = process.env } = {}) {
  if (!SHA.test(context.sha)) throw new Error('Invalid source SHA.')
  const { RUNNER_TEMP, GITHUB_RUN_ID, CLOUDFLARE_PRODUCTION_URL } = environment
  const url = productionOrigin(CLOUDFLARE_PRODUCTION_URL)
  if (!await productionMayDeploy({ github, context }, context.sha)) {
    core.notice('Production workflow is paused or main has advanced. Skipping upload.')
    return
  }
  const directory = await mkdtemp(join(RUNNER_TEMP, 'wrangler-version-'))
  const output = join(directory, 'output.jsonl')
  const message = `Validated main ${context.sha} (Actions run ${GITHUB_RUN_ID})`
  const run = (args, env = environment) => execute('node_modules/.bin/wrangler', args, { env, stdio: 'inherit' })
  run(['versions', 'upload', '--name', worker, '--message', message], { ...environment, WRANGLER_OUTPUT_FILE_PATH: output })
  const version = uploadedVersion(await readFile(output, 'utf8'))
  if (!await productionMayDeploy({ github, context }, context.sha)) {
    core.notice(`Production workflow is paused or main has advanced. Version ${version} was uploaded without switching traffic.`)
    return
  }
  run(['versions', 'deploy', `${version}@100%`, '--name', worker, '--message', message, '--yes'])
  core.setOutput('url', url)
  core.info(`Cloudflare switched production traffic to ${version}. The public receipt will be checked next.`)
}

// Bound the entire verification window, not just the number of requests.
export async function retryReceiptVerification(verify, { wait = sleep, log = console.warn, now = () => performance.now() } = {}) {
  const attempts = 12
  const deadline = now() + 120_000
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await verify(Math.max(1, Math.min(10_000, Math.floor(deadline - now()))))
      return
    } catch (error) {
      // Only our structured mismatch diagnostics or a generic transport failure
      // are logged; never print arbitrary response bodies or credentials.
      const detail = error instanceof ReceiptMismatch ? error.message : 'Receipt request failed or timed out.'
      log(`Receipt verification attempt ${attempt}/${attempts}: ${detail}`)
      const remaining = deadline - now()
      if (attempt === attempts || remaining <= 0) throw error
      await wait(Math.min(10_000, remaining))
      if (now() >= deadline) throw error
    }
  }
}

class ReceiptMismatch extends Error {}

function receiptIdentity(value) {
  const hex = (value, length) => typeof value === 'string' && value.length === length && /^[a-f0-9]+$/.test(value) ? value : null
  return {
    sourceSha: hex(value?.sourceSha, 40),
    buildSha: hex(value?.buildSha, 40),
    siteDigest: hex(value?.siteDigest, 64),
    runId: positiveInteger(value?.runId) ? value.runId : null,
    runAttempt: positiveInteger(value?.runAttempt) ? value.runAttempt : null,
    prNumber: positiveInteger(value?.prNumber) ? value.prNumber : null,
  }
}

function parseReceipt(body) {
  try { return JSON.parse(body) } catch { return null }
}

function mismatch(message, response, expected, observed, extra = {}) {
  const header = name => response.headers.get(name)?.slice(0, 160) ?? null
  return new ReceiptMismatch(`${message} ${JSON.stringify({
    status: response.status,
    cacheStatus: header('cf-cache-status'),
    cacheControl: header('cache-control'),
    age: header('age'),
    ray: header('cf-ray'),
    expected: receiptIdentity(expected),
    observed: receiptIdentity(observed),
    ...extra,
  })}`)
}

async function readLiveReceipt(url, request, timeout) {
  const response = await request(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(timeout) })
  return { response, body: await response.text() }
}

export async function verifyProductionReceipt(origin, expected, request = fetch, timeout = 10_000) {
  const url = new URL('deployment.json', productionOrigin(origin))
  const { response, body } = await readLiveReceipt(url, request, timeout)
  if (!response.ok || body !== expected) throw mismatch('Live production receipt differs from the validated artifact.',
    response, parseReceipt(expected), parseReceipt(body))
}

export function previewUrl(output, name) {
  let records
  try {
    records = output.trim().split('\n').map(line => JSON.parse(line))
  } catch {
    throw new Error('Invalid Wrangler preview output file. Expected JSON Lines.')
  }
  if (records.some(record => typeof record?.type !== 'string')) throw new Error('Invalid Wrangler preview output record.')
  const previews = records.filter(record => record?.type === 'preview')
  if (previews.length !== 1 || previews[0].version !== 1
    || previews[0].worker_name !== worker || previews[0].preview_name !== name) {
    throw new Error('Wrangler did not report one preview for the expected Worker and PR.')
  }
  const urls = previews[0].preview_urls
  const url = Array.isArray(urls) && urls.length === 1 ? urls[0] : null
  const prefix = `https://${name}-${worker}.`
  if (typeof url !== 'string' || !url.startsWith(prefix)
    || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev\/?$/.test(url.slice(prefix.length))) throw new Error('Unexpected native preview URL.')
  return new URL(url).href
}

export async function previewCommand(number, source, cleanup = false) {
  if (!positiveInteger(number) || !cleanup && !SHA.test(source ?? '')) throw new Error('Invalid preview identity.')
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env
  if (!/^[a-f0-9]{32}$/.test(account ?? '') || !token) throw new Error('Cloudflare environment credentials are missing.')
  // Wrangler can provision a parent Worker on preview creation. Check that the
  // approved parent exists first, and ignore dashboard preview base settings.
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${account}/workers/workers/${worker}`
  const headers = { Authorization: `Bearer ${token}` }
  const get = path => fetch(path, { headers, redirect: 'error', signal: AbortSignal.timeout(15_000) })
  const parent = await get(endpoint)
  if (!parent.ok || !(await parent.json()).success) throw new Error('Cloudflare parent Worker is missing or inaccessible. Confirm the approved bootstrap first.')
  const name = `pr-${number}`
  if (cleanup) {
    const response = await get(`${endpoint}/previews/${name}`)
    if (!response.ok) {
      const body = await response.json()
      if (body.errors?.length && body.errors.every(error => error.code === 10025)) return
      throw new Error(`Preview cleanup lookup failed (${response.status}).`)
    }
    execFileSync('node_modules/.bin/wrangler', ['preview', 'delete', '--worker-name', worker, '--name', name, '--skip-confirmation'], { stdio: 'inherit' })
    return
  }
  if (!(await lstat('dist/deployment.json')).isFile()) throw new Error('Missing validated deployment receipt.')
  const directory = await mkdtemp(join(process.env.RUNNER_TEMP, 'wrangler-preview-'))
  const output = join(directory, 'output.jsonl')
  // Wrangler's JSON flag still allows asset progress on stdout. Read the
  // dedicated file, which receives its preview record after deployment.
  execFileSync('node_modules/.bin/wrangler', ['preview', '--worker-name', worker, '--name', name, '--tag', source,
    '--message', `PR ${number} source ${source}`, '--ignore-base-config', '--json'], {
    env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: output },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  return previewUrl(await readFile(output, 'utf8'), name)
}

export async function verifyPreviewReceipt(url, expected, request = fetch, timeout = 10_000) {
  const { response, body } = await readLiveReceipt(new URL('deployment.json', url), request, timeout)
  const observed = parseReceipt(body)
  const noindex = /noindex/i.test(response.headers.get('x-robots-tag') ?? '')
  const restrictedConnect = /connect-src 'none'/.test(response.headers.get('content-security-policy') ?? '')
  if (!response.ok || !noindex || !restrictedConnect || JSON.stringify(observed) !== JSON.stringify(expected)) {
    throw mismatch('Preview receipt or response headers do not match the validated artifact.',
      response, expected, observed, { noindex, restrictedConnect })
  }
}

export async function verifyLivePreview(url) {
  const expected = JSON.parse(await readFile('dist/deployment.json', 'utf8'))
  await retryReceiptVerification(timeout => verifyPreviewReceipt(url, expected, fetch, timeout))
}

export async function updatePreviewComment({ github, context }, number, published) {
  const coordinates = configuration(context)
  const parameters = { ...coordinates, issue_number: number }
  const comments = await github.paginate(github.rest.issues.listComments, { ...parameters, per_page: 100 })
  const owned = comments.filter(comment => comment.user?.login === 'github-actions[bot]' && comment.body?.includes(marker))
  if (!published && owned.length === 0) return
  const body = [marker, '### Cloudflare Worker Preview', '', published
    ? `[Preview · PR #${number}](${published.url})\n\nPublished and smoke tested commit \`${published.sha}\`. [Build](https://github.com/${project}/actions/runs/${published.runId})`
    : 'Removed because this pull request is closed.'].join('\n')
  if (owned.length === 0) await github.rest.issues.createComment({ ...parameters, body })
  else {
    if (owned[0].body !== body) await github.rest.issues.updateComment({ ...coordinates, comment_id: owned[0].id, body })
    for (const duplicate of owned.slice(1)) await github.rest.issues.deleteComment({ ...coordinates, comment_id: duplicate.id })
  }
}
