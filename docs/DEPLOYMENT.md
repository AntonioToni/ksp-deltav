# Deployment

## Current hosting

The canonical application is hosted at <https://ksp.antoniotoni.com/> using
Cloudflare Workers Static Assets. The Vite build serves static files from
`dist/` at the origin root. There is no application Worker script, backend,
database or runtime API credential. GitHub Pages serves only the legacy
redirect.

See [Cloudflare static asset limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
and [privacy and analytics](PRIVACY.md).

## Local validation

```sh
npm ci
npm run lint
npm test
npm run test:deployment
npm run build
npx playwright test --config=playwright.production.config.ts --project=desktop
npx playwright test --config=playwright.production.config.ts --project=mobile
```

Both production projects use the same root-path output and local Wrangler. Install Chromium with `npx playwright install chromium` if needed. For a root preview, use the same flags in both commands:

```sh
VITE_PREVIEW_PR_NUMBER=24 npm run build
VITE_PREVIEW_PR_NUMBER=24 npx playwright test --config=playwright.preview.config.ts
```

Every build uses `/`; an explicitly supplied `VITE_DEPLOY_TARGET` must be `cloudflare`. `VITE_PREVIEW_PR_NUMBER` identifies and isolates a preview. These variables are public. Stale nested base paths and Pages targets are rejected. The Wrangler dev server and `wrangler deploy --dry-run` require no deployment credentials for these static builds.

The deployment tooling tests are designed for the Ubuntu CI environment.
They require Python 3 and POSIX command execution; some assertions expect LF
line endings. Native Windows testing may require WSL or Linux CI. Local
validation does not require production or preview credentials.

## Production regression and deployment

The [production workflow](../.github/workflows/cloudflare-production.yml)
builds one static snapshot after lint, type checking, unit and deployment
tooling tests. Two desktop and two mobile browser shards independently
validate the exact same artifact. They verify the artifact identity, source
and build SHA, run identity, archive digest and static asset digest.
The aggregate **Production regression** check must pass before the protected
deployment job verifies and deploys that snapshot.

Production deploys versions of the existing Worker without changing DNS or
routes. Trusted-main execution, serialized deployment, stale-source checks
and live receipt verification preserve the validation gate. The public
[deployment receipt](https://ksp.antoniotoni.com/deployment.json) identifies
the deployed source and asset digest. An uploaded artifact alone does not
establish that validation succeeded.

The [application regression workflow](../.github/workflows/application-regression.yml)
validates PR merge commits. The focused mode is limited to eligible existing
documentation, banner or isolated browser-test edits; uncertain or application
changes require full coverage. Production always requires all four shards.
Do not bypass required checks to publish a change.

## Credentials and deployment safeguards

Normal contributors need no deployment credentials. The maintainer manages
separate least-privilege tokens in protected GitHub environments restricted to
trusted main workflows. Routine deployment must not grant DNS, route management
or account-wide Worker editing privileges. Bootstrap, credential rotation and
account-specific recovery are handled separately by the maintainer. The
preview credential is separately revocable; a Worker-level Editor role is
not necessarily restricted to preview operations.

Secret values belong in the appropriate protected environment or a secure
credential manager, never in the repository, build output, issue, PR, log or
documentation. Public workflow variable names are not secret values.
Do not place secrets in `VITE_*` variables, which can be exposed in a client
bundle. Keep deployment credentials unavailable to untrusted PR builds.
Validate preview permissions independently rather than expanding token scope
without review.

## Workflow dependency security

External GitHub Actions in repository-managed workflows use full upstream
commit SHAs, with a version comment for readability. Resolve any replacement
SHA in the official action repository and review the upstream release and
changes before updating. Local reusable workflow paths remain local.
Keep the permitted-actions policy limited to repository-owned and approved
GitHub actions. Enable full-SHA enforcement only after validating the pinned
workflows and GitHub-managed CodeQL compatibility; do not broaden permissions
or bypass required checks to work around policy failures.

Dependabot checks npm and GitHub Actions for version updates monthly, with
minor and patch updates grouped per ecosystem and one open version-update PR
per ecosystem. Major updates remain separately reviewable. Security alerts
and security-update PRs are independent of this monthly schedule and limit.
Review all dependency changes, including lockfile changes and workflow
references, through the normal PR and regression gates. Do not auto-merge
dependency updates or grant Dependabot deployment credentials.

## Native preview lifecycle

PR validation uses read-only permissions. Only eligible same-repository PRs
publish native Cloudflare previews. The trusted
[publisher](../.github/workflows/cloudflare-pr-publish.yml) validates the current
PR, workflow and artifact provenance, archive contents and preview response
policy. The archive is treated as static data, never executed as PR code in a
privileged workflow. Per-PR serialization and a current-state recheck protect
against stale events.

The publisher uses `workflow_run` for validated builds,
`pull_request_target` with the closed event for cleanup on supported bases,
and `workflow_dispatch` for maintainer reconciliation. The close event
supplies metadata only. Under GitHub's Actions event policy, the necessary
exception is scoped to this workflow path and these three events; preserve the
default restriction elsewhere. Do not check out or execute PR-controlled code
or pass untrusted input into privileged shell commands. Reverify the preview
lifecycle after changes to the workflow or policy.

The shared HTML template has exactly one deployment head slot before resource
links. The build inserts either the trusted production indexing metadata
(robots and JSON-LD) or preview-only CSP and noindex metadata. Missing or
duplicate slots fail the build; production indexing tags are never stripped
from preview HTML with a sanitization regex. Keep production-only indexing
metadata in `src/build/productionIndexing.ts`.

Native previews have distinct HTTPS origins, restrictive response headers,
noindex and isolated local storage. They are public review links, not private
staging environments. Successful publication is verified before the preview
comment is updated. Failed builds leave the previous preview intact.
Closing or merging an eligible PR triggers cleanup; the maintainer can
reconcile the current state if automatic cleanup fails.

## v2 integration

Use [the integration workflow](ARCHITECTURE.md#development-and-release).
Confirm the settings below in GitHub and Cloudflare. Repository files alone
cannot establish that these protections are active.

| Event | Expected behavior |
| --- | --- |
| PR into `main` or `develop/v2.0.0` | Read-only merge-commit regression and preview validation. No path exclusions. PR number scopes cancellation. Forks can test but cannot upload a publishable preview. |
| Push to development or a feature branch | No production or native preview deployment. Updating a PR can trigger the PR workflows. |
| Push to main or manual production run on main | Existing repository, ref, enablement, full regression, protected environment, current-main and workflow-state gates apply. Deploy the verified version and compare the live receipt. |
| Preview reconciliation | Trusted main only, enabled separately, serialized per PR with no in-progress cancellation. Uses only the preview environment. The main copy of the publisher determines supported PR bases. |

Inspect both environment branch restrictions in step 2 of the preview
checklist **before** protecting another branch. If either permits all protected
branches, have the maintainer review and restrict it to main first.

### GitHub checklist before feature merges

1. In **Settings → Branches**, add a protection rule for the exact branch
   `develop/v2.0.0` or use an active branch ruleset targeting that exact ref.
   Require a PR, matching review/approval controls after checking the actual
   main settings, passing status checks and an up-to-date branch. Disallow
   force pushes and deletion. Keep existing main restrictions and bypass
   policy intact. A rule covering only the default branch leaves integration
   unprotected.
2. Select **Application regression** and **validate** from GitHub Actions
   once the checks have reported. Require the aggregate instead of individual
   shards because focused runs intentionally skip the second shards. In
   **Settings → Actions → General**, retain approved actions, read-only
   defaults and the existing narrow publisher event exception. Leave
   Dependabot targeting the default branch and automatic merge disabled.
3. Under **Settings → Code security → Code scanning**, verify CodeQL default
   setup includes Actions and JavaScript/TypeScript. The release used
   GitHub-managed analysis with no repository CodeQL workflow. Confirm
   protection includes the new branch and check for both analyses on a
   fresh PR event. If missing, inspect default-setup coverage and policy
   before accepting a merge. Do not silently substitute lint or enable a
   conflicting second setup.
4. For the first PR, verify the **base**, latest head and GitHub merge SHA.
   Ordinary `pull_request` workflows use the merge ref, which can include
   the new branch filters even before integration has them. Confirm both
   runs in Actions. Add `full-regression` and check for both shards per
   project on the current run. Label changes restart regression only.
   If a run is missing, resolve conflicts or policy restrictions and reopen
   the PR or synchronize a new head. Check the actual results before merging.
   A manual production dispatch cannot validate a PR.

### Native preview activation and cleanup

The v1.3.0 publisher on main only accepts main-based PRs. Merging this
foundation into development alone **cannot enable public v2 previews**.
The unprivileged workflow still builds, stamps, smoke tests and packages
the isolated preview for same-repository PRs. Use local Wrangler for review
until activation. A successful build or skipped publisher proves no live URL.

1. For native development links, submit the isolated publisher change
   (`cloudflare-pr-publish.yml`, `cloudflare-ci.mjs`, `deployment-core.mjs`
   and their tests) through a **separate reviewed infrastructure PR into
   main**. Keep the existing workflow name and ID. This is a main change
   subject to the normal production pipeline. Do not run privileged scripts
   from development, a PR head or an artifact.
2. In **Settings → Environments**, verify `cloudflare-preview` and
   `cloudflare-production` each permit only the selected branch `main`,
   with separate credentials and existing approval rules. A generic
   “protected branches” restriction would admit a newly protected branch.
   Verify the existing preview enable flag and the existing parent Worker,
   native preview support and disabled production workers.dev alias. Do
   not expand token scope, routes, DNS, event permissions or CSP.
3. Rebuild an eligible same-repository PR with a current base. The trusted
   publisher validates workflow, PR, run, attempt, repository, merge parents,
   archive digest, static contents and current base/head. Ambiguous heads
   require separate source branches. Confirm the `pr-<number>` native
   workers.dev URL, live receipt, headers, browser checks and single bot
   comment. Confirm there is no production deployment for the development
   event. New HTML paths or assets can require prior trusted validator work.
4. On close or merge, verify the metadata-only close run actually executes
   on trusted main and removes the preview. If policy or ref handling
   skips cleanup, use **Actions → Publish Cloudflare Worker preview → Run
   workflow**, choose **main** and enter the PR number. Verify the removal
   comment and absence in Cloudflare. Reconcile open PRs the same way after
   activation if a current artifact exists. Never relax the main guard to
   make a close event run.

A persistent integration preview could help cross-feature review, but it
would need its own identity, isolated storage namespace, publication trigger,
validation, stale-build protection and retirement policy. The existing
contract requires a PR number and a two-parent merge. Prefer per-PR
previews. Do not reuse a PR number for a push or create a persistent
resource without separate approval.

## Production browser security and vulnerability reporting

Production static assets emit an enforcing CSP via `_headers`. It allows
same-origin scripts, fonts and connections, local/data/blob images and inline
styles required by MUI and the initial HTML. The only external script origin
is `https://static.cloudflareinsights.com` for the automatically injected
Cloudflare RUM beacon (including versioned paths). No external collection
endpoint is allowed: automatic injection reports to the same-origin
`/cdn-cgi/rum` endpoint. Do not embed a beacon or change the geographic
exclusion. Preview CSP and no-store/noindex rules remain unchanged.

Production also denies framing, disables unused camera, microphone,
geolocation, payment and USB permissions, and starts host-specific HSTS
with a one-day max-age. No preload or includeSubDomains is enabled. Confirm
HTTPS and live headers after deploying; review actual RUM delivery from an
eligible region before increasing HSTS or tightening the policy further.
A production rollback cannot immediately remove a cached HSTS policy.

The production build publishes `/.well-known/security.txt` with the private
GitHub vulnerability reporting contact. Review and renew the fixed expiry
in `src/build/deployment.ts` before June 1, 2027; do not generate a moving
expiry at build time. Confirm the live file is accessible over HTTPS as
UTF-8 plain text. This contact applies to KSP only, not the parent zone.
The regression and production artifact uploads explicitly retain the hidden
`.well-known` directory; production snapshot validation permits only the
exact generated disclosure file there and includes its bytes in the digest.
Preview snapshots continue to reject the directory.

## Custom domain, privacy and storage

Production uses the canonical custom domain; the retired production
`workers.dev` alias stays disabled while native preview hosts remain enabled.
Routing changes are separate from routine version deployment.

Cloudflare HTTP Traffic Analytics provide aggregate hosting statistics. Cloudflare
Web Analytics may inject a RUM beacon on the public production host for eligible
visitors; retain the configured EEA, UK and Switzerland exclusion. Reports are
filtered to the canonical hostname. No analytics script is embedded in the app,
and no custom tracking events are sent. Local builds and native previews must
remain free of browser analytics; preserve the preview CSP, including the ban
on outbound connections. Verify live previews independently of local builds.
See [Privacy](PRIVACY.md) for request-data processing and browser storage.

Browser local storage is origin-bound. Existing custom-pack exports can be
imported on the canonical host; saved data from the old origin is not copied
automatically. See [custom pack storage](CUSTOM_PACKS.md#moving-from-github-pages).

## Legacy GitHub Pages redirect and final cutover

The migration is complete. The [legacy address](https://antoniotoni.github.io/ksp-deltav/)
serves a fixed HTML redirect to the canonical homepage without forwarding
query or fragment input. The manually dispatched, protected
[redirect workflow](../.github/workflows/legacy-pages.yml) publishes only the
redirect, not app builds or PR previews. Preserve the legacy redirect and
historical recovery material; do not restart retired app publishers.

## Pause, rollback and resume

If a deployment is unsafe, the maintainer must pause new production runs,
cancel queued and running jobs and pending approvals, and confirm the live
deployment state before rolling back. Pausing a workflow does not undo a
traffic switch already sent. Revoke affected credentials if compromise is
suspected. Recover only to a previously validated version, verify the live
receipt and host configuration, then resume from a fresh validated main build.
Account-specific instructions and backup inventory are maintained separately.

See [Cloudflare rollback documentation](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/).
