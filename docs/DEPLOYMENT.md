# Deployment and Cloudflare cutover

## Current stage

GitHub Pages remains the live application at <https://antoniotoni.github.io/ksp-deltav/>. Existing Pages builds, publishing and nested preview URLs remain available during review. The Cloudflare deploy and preview jobs require explicit repository variables and protected GitHub environments. The legacy redirect is outside the active workflows. **Keep those jobs disabled until the maintainer approves activation.**

The target is one static Worker named `ksp-deltav` with canonical URL <https://ksp.antoniotoni.com/>. Wrangler is pinned in the lockfile. The Worker uses the Vite `dist/` directory, contains no application script or bindings, and serves static assets directly. On Workers Free, asset requests are free and unlimited. A version can contain 20,000 assets of up to 25 MiB each. Validation checks the packaged file count and size and logs the largest asset. [Cloudflare static asset billing and limits](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/#static-assets)

## Local validation

```sh
npm ci
npm run lint
npx tsc -b
npm test
npm run test:deployment
VITE_DEPLOY_TARGET=cloudflare npm run build
VITE_DEPLOY_TARGET=cloudflare npx playwright test --config=playwright.pages.config.ts --project=desktop
VITE_DEPLOY_TARGET=cloudflare npx playwright test --config=playwright.pages.config.ts --project=mobile
```

Both production projects use the same root-path output and local Wrangler. Install Chromium with `npx playwright install chromium` if needed. For a root preview, use the same flags in both commands:

```sh
VITE_DEPLOY_TARGET=cloudflare VITE_PREVIEW_PR_NUMBER=24 npm run build
VITE_DEPLOY_TARGET=cloudflare VITE_PREVIEW_PR_NUMBER=24 npx playwright test --config=playwright.preview.config.ts
```

`VITE_DEPLOY_TARGET=cloudflare` selects `/`. `VITE_PREVIEW_PR_NUMBER` identifies and isolates a preview. Those variables are public. `npm run dev` still uses `/` and the default production build remains compatible with Pages until retirement. The Wrangler dev server and `wrangler deploy --dry-run` require no deployment credentials for these static builds.

If the production browser step fails, GitHub Actions retains Playwright traces and error contexts for seven days. The tests run against the local static build in the credential-free validation job. GitHub stores the diagnostics separately from the validated site artifact.

## Approved bootstrap and credentials

1. In GitHub **Settings → Environments**, create `cloudflare-production` and `cloudflare-preview`. Restrict deployment to `main` and set reviewers where supported. Keep both deployment variables off until the maintainer approves their respective stages. Keep Workers Builds disconnected so it cannot deploy around the GitHub gate.
2. Bootstrap `ksp-deltav` separately after approval. Cloudflare requires **Admin at the Workers product scope** to create a Worker. Use a maintainer-operated, short-lived account-owned token for a one-time `npm exec -- wrangler deploy` of the validated static artifact. The current `wrangler.jsonc` enables the production `workers.dev` hostname for staging and declares no custom domains. Use a successful validation run’s artifact for the same trusted `main` checkout. If obtaining it via the production workflow, keep deployment credentials unset and reject the deploy job if a reviewer prompt appears. Download the `cloudflare-production-…` artifact, verify `build.json` against the run and source SHA, and verify `site/` with `verifySite` before moving it to `dist/`. Revoke the bootstrap token after verification. [Cloudflare Workers authorization](https://developers.cloudflare.com/workers/authorization/workers/) · [Granular Wrangler authentication](https://developers.cloudflare.com/workers/authorization/#use-granular-permissions-with-wrangler)
3. For routine production, create an **account-owned API token** with **Editor → Individual Workers → `ksp-deltav`**. The documented role permits uploading versions, deploying versions and rolling back the existing Worker. Add `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` to the `cloudflare-production` environment. Set its `CLOUDFLARE_PRODUCTION_URL` variable to `https://ksp-deltav.<account-subdomain>.workers.dev/` for staging. Use a separate token in `cloudflare-preview` for independent revocation. Do not grant DNS edit, Workers Routes Write or account-wide Workers Edit to routine CI. [Worker role and scope reference](https://developers.cloudflare.com/workers/authorization/workers/)
4. Set `CLOUDFLARE_PRODUCTION_ENABLED` to `true` only after approval of scoped production deployment. Dispatch **Deploy to Cloudflare Workers** from `main`. It checks the GitHub artifact identity and ZIP digest after both complete browser projects pass. The protected job uploads an inactive version with `wrangler versions upload` and switches traffic to that version at 100% with `wrangler versions deploy`. It rechecks current `main` and the Actions workflow’s live enabled state before both operations. Version-only deployment keeps dashboard-managed routes and host settings out of the CI credential policy. [Workers versions and deployments](https://developers.cloudflare.com/workers/versions-and-deployments/)
5. Verify the source and build SHA, run identity and asset digest in the public `deployment.json`. CI compares the public response with `dist/deployment.json` from the validated artifact and logs the verified receipt. It makes a bounded metadata probe only. A failed probe means production may already have switched. Inspect the version and receipt before deciding whether to roll back. For manual verification, download the matching Actions artifact and compare its `site/deployment.json` with `curl --fail --silent --show-error "${CLOUDFLARE_PRODUCTION_URL}deployment.json" | cmp - site/deployment.json`.

### Verify Preview permissions separately

Keep `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` only in the protected GitHub environment that uses each credential. Check GitHub’s repository and organization secret settings before activation. GitHub can fall back to a repository or organization secret of the same name if the environment secret is missing. Leave both Cloudflare workflows disabled until their environments and branch restrictions are configured. Keep local credentials out of Git. The only tracked environment templates permitted are `.env.example` and `.dev.vars.example` with placeholders.

Start with a second account-owned **Individual Workers Editor** token scoped to `ksp-deltav`. Cloudflare’s native Preview examples specify Workers Scripts Edit and list the create/update and delete commands. The newer role reference maps the legacy permission to product-level Editor, and its per-Worker command table lists Worker version operations but gives no Preview permission matrix. The public documentation does not establish that the Individual Workers scope covers every Preview endpoint. This PR has no live credentials and has not verified that authorization. [Native Preview automation](https://developers.cloudflare.com/workers/previews/examples/) · [Workers permission mappings](https://developers.cloudflare.com/workers/authorization/workers/#legacy-workers-permissions)

During approved staging, verify the scoped token against the existing parent Worker metadata lookup, first `wrangler preview`, a second `wrangler preview` for the same PR with changed assets, and `wrangler preview delete` including the lookup used by cleanup. Confirm creation, asset upload, updates under the stable URL and deletion after close. These operations must use the preview environment and its own token. Keep `CLOUDFLARE_PREVIEWS_ENABLED` disabled until this approved trial. If an operation returns an authorization error, record the endpoint and status and confirm the exact scope with Cloudflare before changing grants. Keep the Pages compatibility previews available while resolving it. Any wider temporary grant requires separate approval and revocation. Worker Editor can deploy versions on the selected Worker, so the token separation permits independent revocation but is not a provider-enforced preview-only role. The trusted preview workflow checks the parent already exists and invokes only named Preview operations.

## Native preview lifecycle

Every PR targeting `main`, including forks, gets read-only validation and root-preview browser smoke tests. Only same-repository PRs upload candidate snapshots. The main-only publisher checks the workflow run, PR state, head and merge identity, archive digest and response policy. It treats the preview archive as static data. It never runs npm or Git from the PR. The job uses trusted configuration and scoped environment credentials. A close event supplies PR metadata only. Per-PR serialization and a current-state recheck prevent delayed events from replacing a newer head or deleting a reopened preview.

Stable `pr-<number>` previews use separate HTTPS origins. A successful update verifies the public deployment receipt, HTTP headers and browser smoke checks before the bot adds or edits its Cloudflare preview comment. The comment records the published SHA. A failed build leaves an existing preview intact. If publishing or live verification fails, inspect the workflow before sharing the URL. The existing comment reports the last confirmed deployment. Rerun the build if the artifact expired, or dispatch **Publish Cloudflare Worker preview** from `main` with the PR number to reconcile the current state. Closing or merging the PR deletes its named preview and its history. Preview URLs are public review links. `noindex`, the restrictive CSP, and PR-local storage keys still apply. GitHub Pages preview comments remain separate during the transition.

## Custom domain, privacy and storage

1. After approving the Cloudflare deployment and scoped Preview lifecycle, pause production automation as described below. Add `ksp.antoniotoni.com` via **Workers & Pages → ksp-deltav → Settings → Domains & Routes → Add → Custom Domain**. Use a maintainer identity authorized to change routes in `antoniotoni.com`. Cloudflare manages the host record and HTTPS. Leave `route` and `routes` absent from routine Wrangler configuration. Version-only CI deployments leave that dashboard-managed custom domain in place. [Cloudflare custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Route permissions](https://developers.cloudflare.com/workers/authorization/workers/#routes-and-custom-domains)
2. Verify the custom domain’s HTTPS, receipt, canonical link, sitemap, sharing image and assets. During a separate approved cutover change, set `workers_dev` to `false` in `wrangler.jsonc` and disable the production `workers.dev` hostname in the dashboard. Both are intentional. The version-only pipeline does not apply routing changes. The explicit flag keeps a future one-off `wrangler deploy` from restoring the hostname. Retain `preview_urls: true` to preserve Wrangler’s Version URL setting, and leave the native `workers.dev` Preview host enabled in the dashboard. Cloudflare documents that disabling the production route leaves Preview URLs available. Version URLs and native PR Preview URLs are separate features. [Disabling the production hostname](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/#disabling-workersdev) · [Version URL toggle](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/#enable-or-disable-version-urls) · [Native Preview hosts](https://developers.cloudflare.com/workers/previews/custom-domains/)
3. Change `CLOUDFLARE_PRODUCTION_URL` in the GitHub production environment to `https://ksp.antoniotoni.com/`. Resume deployment and verify a subsequent version-only release via the receipt. Confirm the custom domain still serves the new version, the old production alias no longer serves the planner, and named Preview URLs still work and can be cleaned up.

Use Cloudflare zone **Analytics & Logs → HTTP Traffic**, filtered to hostname `ksp.antoniotoni.com`, for aggregate requests and estimated visitors. Requests count asset loads, refreshes and bots. Sampling and estimates can affect the totals. Infrastructure analytics receive ordinary request metadata such as IP addresses and requested URLs even when a browser blocks analytics scripts. There are no app tracking events, analytics cookies, or persistent identifiers. Mission inputs and custom planet pack files stay in the browser. The **Sources & assumptions → Privacy** section describes the provider and storage behavior. Before cutover, verify provider terms and data processing arrangements, retention options, the appropriate lawful basis and local privacy disclosures. [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/) · [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/)

Keep Web Analytics automatic injection disabled. Browser pageviews, referrers and performance metrics would require a separately reviewed production-only configuration. Review its payload and privacy implications before any decision. Infrastructure analytics alone meet the current requirement. After cutover, use an intentional manual production visit to verify the host-filtered dashboard. Automated checks use local builds or previews. The previous analytics account can be archived or disabled after successful cutover. Preserve historical data unless its owner approves deletion.

The browser does not share local storage between `antoniotoni.github.io` and `ksp.antoniotoni.com`. The application stores imported custom packs (`ksp-deltav:custom-packs:v1`) and Basic/Advanced relay planner mode (`ksp-deltav:relay-planner-mode`). Missions, selected endpoints, camera state and ad hoc calculations are in memory. Before replacing the Pages app, tell users to open **Planet packs → Custom packs**, use each saved pack and choose **Export current pack**. On the new host, import each JSON in **Custom packs** and select Basic or Advanced again. Files stay local. Clearing old site data before exporting removes the recovery copy. Preview storage remains isolated by origin or namespace and is outside this migration.

## Retire Pages only after verified cutover

1. Verify the actual Cloudflare host, HTTPS, previews and cleanup, privacy configuration, recovery and export/import on both desktop and mobile. Announce the storage change in advance. Preserve the old application artifact, the deployed version reference, and the `pages-state` history before retiring Pages jobs. Download or archive the last release artifact if the 90-day Actions retention period may expire.
2. In a separate approved cutover change, remove `.github/workflows/deploy-pages.yml`, `build-pr-preview.yml` and `publish-pages.yml`. Move `.github/cutover/legacy-pages.yml` into `.github/workflows/legacy-pages.yml` and leave GitHub Pages source set to **GitHub Actions**. Cancel or finish pending consolidated publisher runs before dispatching the redirect. The workflow publishes only the fixed HTML in `.github/cutover/legacy-site/`. It has a canonical, `noindex`, meta refresh and a visible link. The GitHub Pages response itself is HTTP 200. The page does not forward query strings or fragments. Keep the legacy URL and redirect workflow indefinitely.
3. Make Cloudflare the default build target, update the GitHub repository homepage and public links, and remove the transitional nested path handling, tests and obsolete publisher machinery. Retain the shared archive safety checks used by the Cloudflare publisher. Existing Pages runtime and preview directories are removed by replacing the published site with the redirect-only artifact. Validate the fixed redirect URL with and without query/fragment input and confirm that the old URL serves no app assets.
4. Keep issue #37 open until Cloudflare deployment and the Preview lifecycle are verified, HTTPS and infrastructure analytics work on the custom domain, storage migration is addressed, and Pages serves only the redirect with the obsolete publishing workflows retired.

## Pause, rollback and resume

1. Set `CLOUDFLARE_PRODUCTION_ENABLED` to `false` and disable **Deploy to Cloudflare Workers** from the workflow’s Actions menu. The variable gates new runs, but GitHub may already have captured its value for queued runs. Disabling the workflow gives the deploy step a live pause signal and stops new triggers. Neither control cancels existing work or undoes a traffic switch already sent to Cloudflare.
2. Cancel all queued, running and environment-approval-pending production runs in Actions. Reject or withdraw pending deployment approvals. Wait for all outstanding runs to become terminal and inspect Cloudflare deployment history to confirm whether any in-flight traffic switch succeeded before cancellation. If credentials may still be in use by an unresponsive runner, revoke the production token before proceeding.
3. Select the last known good version from the Cloudflare **Deployments** dashboard or run `npm exec -- wrangler rollback <version-id>` with an approved scoped production token. Cloudflare supports rollback to the 100 most recent versions, subject to retention. Compare the public `deployment.json` with that version’s validated artifact. Verify the canonical host, production alias policy and a native Preview, then keep automation paused until the source or configuration problem has been fixed. To revert the eventual Pages cutover, restore the preserved Pages artifact and its prior workflows as a separate approved operation. [Cloudflare rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)
4. To resume, confirm there are no older pending approvals or nonterminal runs. Re-enable the workflow, restore the repository variable, and dispatch a fresh validation from current `main`. Approve the protected deployment for that run. Verify the new Cloudflare deployment and its public receipt before treating the release as complete.

## Transitional GitHub Pages workflow reference

During the transition, the repository publishes one GitHub Pages site:

| Build | URL |
| --- | --- |
| Production | <https://antoniotoni.github.io/ksp-deltav/> |
| Trusted PR preview | `https://antoniotoni.github.io/ksp-deltav/previews/pr-{number}/` |

GitHub Pages hosts a single site per repository. Preview deployments therefore
publish a complete snapshot containing the production root and every active
preview. A PR build is never deployed as the site's production root. No external
hosting service, personal access token, or additional deployment secret is used.

## Build and publish flow

The workflows are `.github/workflows/deploy-pages.yml` (production validation),
`build-pr-preview.yml` (preview validation), and `publish-pages.yml` (the sole
Pages publisher). Trusted scripts live under `.github/scripts/`.

1. A push to `main` runs the production workflow. It installs locked dependencies,
   runs lint and unit tests, builds the production app, and runs the existing
   desktop Playwright suite at the Pages project path. A successful run uploads
   a versioned build artifact.
2. Opening, reopening, or updating a PR targeting `main` starts a preview build
   only when its head branch belongs to this repository. The build checks out
   GitHub's PR merge commit, which includes the base branch's deployment
   infrastructure even when the feature branch predates it. It runs with a
   read-only workflow token, without deployment credentials.
3. A separate publisher runs trusted `main` code after build completion and on
   PR lifecycle changes. It does not install PR dependencies, check out PR code,
   or execute files from a PR artifact.
4. The publisher reads the current `main` commit and current open PR heads from
   GitHub. It validates build provenance, restores the durable site snapshot,
   applies current successful builds, and removes previews whose PRs are closed
   or no longer eligible.
5. The combined site is uploaded as one normal Pages artifact and deployed using
   the existing protected `github-pages` environment. A single bot-owned PR
   comment reports the preview URL and status. It is updated rather than posted
   repeatedly, and a successful publication is reported only after Pages succeeds.

The `pages-state` branch holds the durable static snapshot, an internal build
manifest, and a receipt for the last confirmed publication. It is storage for
the publisher, not the Pages build source.
Production remains at the root; previews occupy only their own `previews/pr-N/`
directories. Existing snapshots survive build artifact expiry, failed updates,
and subsequent production deployments.

The first publication requires a validated production build. Until that exists,
the publisher waits rather than creating a preview-only site or replacing the
production root with an empty directory.

## Concurrency and stale runs

All publishing uses one repository-wide concurrency group. Builds can run
independently, but site reconciliation and publication are serialized.

GitHub Actions can replace an older pending concurrency run with a newer one.
Consequently, every publisher run reconciles **all** current previews and
production, not just the PR that triggered it. This prevents a superseded
notification from losing another PR's update or cleanup.

The publisher checks authoritative repository, workflow, event, run, attempt,
branch, and source-commit identities. A delayed build of an old PR head cannot
replace a newer preview, and a production build of an old `main` commit cannot
roll back production. Failed preview builds retain existing site files; the PR
comment distinguishes a failed latest build from an older retained preview.
Publication can be retried after a Pages failure even if snapshot contents have
not changed.

### Pages artifact readiness and retries

The uploader can finalize a consolidated artifact before the Actions Results
service lists it. The publisher waits for the exact ID from the upload step
under the current run and attempt's artifact name. The lookup uses the runtime
token's run and job scopes and reads the full Results list to detect duplicate
names. Repository REST artifact metadata can become available at a different
time.

The first lookup runs immediately. A missing result, timeout, network error, or
transient HTTP response can trigger up to five retries after 1, 2, 4, 8, and 15
seconds. Each request has a five-second limit. Duplicate names, mismatched
identities, and permission errors fail the job. The gate retries only reads.
New attempts use a fresh name so retained artifacts from failed attempts
cannot be mistaken for the current upload.

In [the PR #31 publisher run](https://github.com/AntonioToni/ksp-deltav/actions/runs/45454788635),
readiness found the right artifact on both attempts. The independent
`deploy-pages` lookup then returned no artifacts on the first attempt and
only an older artifact on the second. Both uploads were subsequently visible
through the repository REST API. The service's internal cause is unconfirmed.

The former `deploy-pages` pin, v5.0.1, was still the latest release during
this investigation. Its bundled client also lists unfiltered artifacts using
the runtime token and backend run/job IDs. The client can retry request errors,
but a successful response with no matching name fails immediately. Requiring a
second successful readiness read would still leave a later lookup that could
miss the artifact.
[Pinned lookup](https://github.com/actions/deploy-pages/blob/368f82528645a54fb793d4d04e342629a3f51346/src/internal/api-client.js)

The publisher now passes the validated ID to GitHub's Pages create API using
the protected job's OIDC token. It makes exactly one create request per
attempt. The publisher polls that deployment with bounded backoff for up to
ten minutes and attempts to cancel a known pending deployment on interruption,
timeout, or repeated polling errors. The Pages environment continues to show
the returned site URL. A lost or rejected create response fails the run
without another create request. Check Pages and the workflow logs before
manually retrying an ambiguous creation.
[GitHub Pages REST API](https://docs.github.com/en/rest/pages/pages#create-a-github-pages-deployment)

### Skipping unchanged publications

PR lifecycle events still reconcile all snapshots and update preview comments.
An automatic run skips upload and deployment only when the staged snapshot
is unchanged and its site files and build manifest match the receipt from a
confirmed Pages deployment. The receipt is recorded only after Pages returns
success. It stays on the state branch, outside the uploaded site, and preserves
the previously published preview numbers until removal is confirmed.

A staged snapshot following a failed deployment remains eligible for retry,
even if it reverts to an earlier published tree.
This includes cleanup when the original close event was replaced by another
pending run. A manual workflow dispatch on `main` always republishes the
reconciled site, which also provides recovery if the stored receipt needs to be
refreshed. The first deployment after installing this change creates the
receipt.

### Verification after merge

Check the first production publication and a same-repository PR's opening,
update and close. Verify that a publishing run uses the validated artifact ID
and records a receipt only after Pages succeeds. After a successful
publication, confirm that a lifecycle event with no new snapshot skips the
upload and still updates the PR comment. Check that preview updates and
cleanup preserve the production URL and any other active previews.

The maintenance PR's preview uses the already-installed publisher from
`main`. Its build can exercise the local regression tests. Only a protected
run after merge can exercise real Pages OIDC, API polling and cancellation.
An accepted create request with a lost response can leave a deployment whose
ID is unknown to the runner. It cannot be safely cancelled by that run. Pages
service failures and CDN propagation can still affect availability.

## Preview application behavior

Production keeps its current header, paths, preferences, and canonical URL.
Preview builds add a small **Preview · PR #N** header badge.

Build context is explicit:

| Environment variable | Production default | Preview example |
| --- | --- | --- |
| `VITE_BASE_PATH` | `/ksp-deltav/` | `/ksp-deltav/previews/pr-24/` |
| `VITE_PREVIEW_PR_NUMBER` | Unset | `24` |

Normal local development continues to use `/`. Preview numbers must be positive
integers and match the nested base path. A preview path without a preview number
is rejected, so the badge and preview protections cannot be omitted by accident.
These variables are public build configuration, not places to store secrets.

JavaScript, CSS, fonts, icons, and the social preview image are served from the
selected build base. The canonical link continues to identify production.
Preview HTML has `noindex, nofollow, noarchive` metadata and omits production's
structured search listing. Preview `robots.txt` disallows crawling; production's
project-level file disallows the preview prefix. Crawlers normally read
`/robots.txt` at the origin root, so project-level robots files alone cannot
prevent indexing. The preview's HTML `noindex` directive is the relevant
per-page protection; previews must not be treated as private content.

Preview HTML uses a Content Security Policy that blocks fetch, XHR, and beacon connections, plus external scripts and images. Frames, workers, and form submissions are disabled. Local assets and Material UI styles remain available. The application does not load a browser analytics script.

App-owned browser storage keys are prefixed per PR, for example
`ksp-deltav:preview:pr-24:ksp-deltav:relay-planner-mode`. Production keys are
unchanged. The same PR keeps its preferences when updated; other previews and
production use separate keys. Closing a PR removes its published directory,
not storage already saved in a visitor's browser.

## Security boundary

Production and previews share the `antoniotoni.github.io` browser origin.
**Only trusted branches in this repository may be published. Fork PRs do not
receive previews under this origin.** A contributor's fork is not made trusted
by a label or an approval comment.

Storage namespacing and the preview CSP reduce accidental cross-contamination
and analytics requests; they are not a security sandbox. Trusted preview
JavaScript still runs on the production origin. Review same-repository code and
dependency changes accordingly. Do not put secrets in static files or previews.

The publisher checks artifacts as data. It rejects unsafe archive paths, links,
special files, reserved deployment paths, invalid metadata, and oversized
payloads. Only validated artifact contents are copied into the consolidated
site. Build jobs do not receive Pages write or OIDC permissions. Privileged
publishing uses GitHub's temporary workflow token and trusted workflow scripts.

## Repository settings

The current repository already uses **Settings → Pages → Build and deployment →
GitHub Actions**. Keep that source; do not change Pages to publish `pages-state`
as a branch source.

Keep the existing `github-pages` environment's required reviewers and deployment
branch restrictions. Publishing runs from `main`; enabling previews does not
require allowing feature branches to deploy directly or weakening `main` branch
protection.

Repository or organization policies must permit the workflow's declared token
permissions: read build artifacts, write the dedicated state branch and PR
status comments, and deploy Pages with OIDC. If a ruleset restricts
`pages-state`, allow the publisher's workflow token to update that branch
without granting a bypass on `main`. A policy-denied publication should be
resolved through repository settings, not a personal access token.

## Local checks

Run the normal checks without preview environment variables:

```sh
npm ci
npm test
npm run test:deployment
npm run lint
npm run test:pages -- --project=desktop
```

To test a nested preview build locally, pass the same context to both the build
and browser command:

```sh
VITE_BASE_PATH=/ksp-deltav/previews/pr-24/ VITE_PREVIEW_PR_NUMBER=24 npm run build
VITE_BASE_PATH=/ksp-deltav/previews/pr-24/ VITE_PREVIEW_PR_NUMBER=24 npx playwright test --config=playwright.preview.config.ts
```

The deployment browser checks use production output rather than Vite's
development fallback. They cover desktop and mobile paths, assets, the badge,
mission and relay controls, indexing metadata, CSP restrictions, and storage
isolation. Keep preview variables scoped to the commands that need them; normal
unit fixtures deliberately check unchanged production storage keys.
Deployment-script checks require Python 3 as well as Node.js 24. They exercise
real bounded ZIP extraction, API provenance with a mocked GitHub service, and
temporary consolidated snapshots without pushing branches or publishing Pages.

## First automated preview after merge

The publishing workflow must be on `main` before GitHub can run it safely.
Validation on the infrastructure PR cannot itself exercise a not-yet-installed
privileged publisher.

1. Merge the infrastructure PR through normal review. Wait for its `main`
   production build and consolidated Pages publication to succeed. Check the
   production URL, its asset requests, and the unchanged header.
   Let any pre-migration production deployment finish first. Do not manually
   rerun legacy production runs from before this change: their historical
   workflow deployed a production-only artifact. Use the current publisher's
   **Run workflow** action on `main` to retry reconciliation instead.
2. Create a fresh branch from updated `main` with a harmless, reviewable change
   and open a PR targeting `main`. Wait for the read-only preview build and the
   protected Pages publisher. If the environment requires approval, approve the
   publisher through the existing process.
3. Follow the single bot comment. Confirm the URL ends in `/previews/pr-N/`, the
   badge shows that PR number, assets load beneath the nested path, and a simple
   mission and the relay dialog work on desktop and mobile. Inspect the initial
   HTML for `noindex` and verify production remains unchanged.
4. Open a second trusted test PR. Verify both previews coexist. Push another
   commit to the first PR and check that its URL and comment update while the
   second preview and production remain intact.
5. On a disposable test branch, introduce a deliberate build failure. Confirm
   the comment reports failure, the previous preview is clearly identified if
   retained, and production and the other preview still work. Restore the build.
6. Close or merge the test PRs through the normal review process. After cleanup
   publication, verify their preview directories are gone and production remains
   available. Reopening a trusted PR should build and publish its preview again.

Existing feature branches do not need infrastructure changes pushed into them
by the publisher. Their next preview build uses GitHub's merge ref. A PR with
merge conflicts cannot produce a valid merge build; resolve the conflict before
expecting an updated preview. Existing PRs may need a new commit, reopening, or a
normal workflow rerun to trigger their first preview after infrastructure lands.
Base-only changes to `main` preserve existing previews rather than rebuilding
every PR automatically. A new PR commit, reopening, or a build rerun refreshes
the merge snapshot when updated base code needs to be tested.

## Limits and maintenance

- GitHub Pages supports a maximum published site size of 1 GB. All previews
  count toward this one site. Each input artifact is limited to **150 MiB and
  10,000 files**; the combined static snapshot is limited to **750 MiB and
  50,000 files**, below the Pages size limit. Large or numerous previews may
  need to be closed before another publication can fit.
- Git history on `pages-state` contains compiled snapshots and can grow over
  time. Preview cleanup removes current published directories; it does not erase
  old Git objects, browser caches, or previously downloaded files. Plan any
  history maintenance separately from normal production deployment.
- A failed or cancelled build does not publish a new preview. An expired artifact
  does not remove an active preview already stored in the durable snapshot.
- Environment approvals, GitHub Actions availability, and Pages propagation can
  delay publication and cleanup. A manual publisher reconciliation from `main`
  can retry after the underlying problem is fixed.
- GitHub Pages cannot set arbitrary HTTP response headers. Preview CSP and
  indexing protections are delivered in HTML; they do not create an isolated
  origin or authenticated staging environment.

The change is tracked by [issue #13](https://github.com/AntonioToni/ksp-deltav/issues/13)
in the v1.2.0 milestone.
