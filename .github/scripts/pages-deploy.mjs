import { setTimeout as sleep } from 'node:timers/promises'
import { positiveInteger, SHA } from './deployment-core.mjs'

const deploymentRoute = '/repos/{owner}/{repo}/pages/deployments'
const statusRoute = `${deploymentRoute}/{pages_deployment_id}`
const failedStatuses = new Set(['deployment_failed', 'deployment_content_failed', 'deployment_cancelled', 'deployment_lost'])
const timeoutMs = 10 * 60 * 1000
const requestTimeoutMs = 10_000
const maxStatusErrors = 10

const noRedirect = (url, options) => fetch(url, { ...options, redirect: 'error' })

function requestFailure(error) {
  const status = error.status ? `HTTP ${error.status}` : 'no HTTP response'
  const id = error.response?.headers?.['x-github-request-id']
  return id ? `${status}, request ${id}` : status
}

function retryableStatusError(error) {
  return [404, 408, 429].includes(error.status) || error.status >= 500
    || error instanceof TypeError || error.name === 'TimeoutError'
}

/** Deploy exactly the ID validated by the upload and readiness steps. */
export async function deployPages({ github, context, core }, {
  environment = process.env, wait = sleep, now = () => performance.now(), signal,
} = {}) {
  const { PAGES_VALIDATED_ARTIFACT_ID: id, GITHUB_SHA: version } = environment
  const artifactId = Number(id)
  if (!/^[1-9]\d*$/.test(id ?? '') || !positiveInteger(artifactId) || !SHA.test(version ?? '')) {
    throw new Error('Missing validated Pages artifact ID or publisher commit.')
  }

  const controller = new AbortController()
  const cancelled = signal ?? controller.signal
  const abort = () => controller.abort(new Error('Pages deployment was cancelled by the workflow.'))
  if (!signal) {
    process.once('SIGINT', abort)
    process.once('SIGTERM', abort)
  }
  const request = (route, parameters, lifetime = requestTimeoutMs, cancellation) => {
    const timeout = AbortSignal.timeout(Math.max(1, Math.floor(lifetime)))
    return github.request(route, {
      ...context.repo, ...parameters,
      request: { fetch: noRedirect, signal: cancellation ? AbortSignal.any([timeout, cancellation]) : timeout },
    })
  }
  let deploymentId
  let pending = false
  try {
    cancelled.throwIfAborted()
    const oidcToken = await core.getIDToken()
    cancelled.throwIfAborted()
    core.info(`Creating Pages deployment for validated artifact ${artifactId}.`)
    // A lost response could follow an accepted POST. Keep retries disabled
    // and await the bounded response even if workflow cancellation arrives.
    // Report only safe diagnostics because the request carries the OIDC token.
    const creation = await request(`POST ${deploymentRoute}`, {
      artifact_id: artifactId, pages_build_version: version, oidc_token: oidcToken,
    }).catch(error => ({ failure: requestFailure(error) }))
    if (creation.failure) throw new Error(`Pages deployment creation failed (${creation.failure}). No second create request was sent.`)
    const deployment = creation.data
    if (!/^[a-z\d_-]+$/i.test(String(deployment?.id ?? ''))) {
      throw new Error('Pages did not return a valid deployment ID. Inspect Pages before reconciling again.')
    }
    deploymentId = String(deployment.id)
    pending = true
    core.info(`Created Pages deployment ${deploymentId}.`)
    if (typeof deployment.page_url !== 'string' || !deployment.page_url.startsWith('https://')) {
      throw new Error('Pages did not return a valid deployment URL.')
    }
    core.setOutput('page_url', deployment.page_url)

    const deadline = now() + timeoutMs
    const parameters = { pages_deployment_id: deploymentId }
    let interval = 5000
    let errors = 0
    while (now() < deadline) {
      await wait(Math.min(interval, deadline - now()), undefined, { signal: cancelled })
      cancelled.throwIfAborted()
      const remaining = deadline - now()
      if (remaining <= 0) break

      let status
      try {
        const result = await request(`GET ${statusRoute}`, parameters, Math.min(remaining, requestTimeoutMs), cancelled)
        status = result.data?.status
      } catch (error) {
        cancelled.throwIfAborted()
        const detail = requestFailure(error)
        if (!retryableStatusError(error) || ++errors >= maxStatusErrors) {
          throw new Error(`Pages deployment ${deploymentId} status lookup failed (${detail}).`, { cause: error })
        }
        core.warning(`Pages deployment ${deploymentId} status lookup failed (${detail}). Retrying the status read.`)
      }
      if (status === 'succeed') {
        pending = false
        core.info(`Pages deployment ${deploymentId} succeeded.`)
        core.setOutput('deployment_id', deploymentId)
        return
      }
      if (failedStatuses.has(status)) {
        pending = false
        throw new Error(`Pages deployment ${deploymentId} ended with status ${status}.`)
      }
      if (typeof status === 'string') core.info(`Pages deployment ${deploymentId} status: ${status}.`)
      interval = Math.min(Math.round(interval * 1.5), 30_000)
    }
    throw new Error(`Timed out waiting for Pages deployment ${deploymentId}.`)
  } catch (error) {
    if (pending) {
      try {
        await request(`POST ${statusRoute}/cancel`, { pages_deployment_id: deploymentId })
        core.info(`Cancelled Pages deployment ${deploymentId}.`)
      } catch (cancelError) {
        core.warning(`Could not cancel Pages deployment ${deploymentId} (${requestFailure(cancelError)}).`)
      }
    }
    throw error
  } finally {
    process.removeListener('SIGINT', abort)
    process.removeListener('SIGTERM', abort)
  }
}
