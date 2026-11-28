export const SHA = /^[a-f0-9]{40}$/i

export function positiveInteger(value) {
  return Number.isSafeInteger(value) && value > 0
}

export function trustedPullRequest(pr, repository) {
  return pr.state === 'open' && pr.base?.ref === repository.default_branch
    && pr.base?.repo?.id === repository.id && pr.head?.repo?.id === repository.id
    && pr.head.repo.full_name?.toLowerCase() === repository.full_name.toLowerCase()
    && positiveInteger(pr.number) && SHA.test(pr.head.sha) && typeof pr.head.ref === 'string'
}

/** Workflow/run identity comes from the GitHub API, never from PR files. */
export function eligibleRun(run, workflowId, repository, target) {
  return run.workflow_id === workflowId && run.head_repository?.id === repository.id
    && run.head_repository.full_name?.toLowerCase() === repository.full_name.toLowerCase()
    && run.head_sha === target.sha && run.head_branch === target.branch
    && (target.kind === 'preview' ? run.event === 'pull_request' : ['push', 'workflow_dispatch'].includes(run.event))
    && positiveInteger(run.id) && positiveInteger(run.run_attempt)
}
