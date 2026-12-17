import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { artifactName, assetLimit, downloadSnapshot, inspectSite, legacyEntries, parseEntryDeclaration, verifySite } from './cloudflare-build.mjs'
import {
  choosePreviewRun, deployProductionVersion, discoverPreviewRun, isCurrent, preparePreview,
  previewEntries, previewUrl, productionOrigin, requestNumber, retryReceiptVerification, sameRepository,
  uploadedVersion, verifyPreviewMerge, verifyPreviewReceipt, verifyProductionReceipt,
} from './cloudflare-ci.mjs'
import { DEPLOYMENT_HEAD_SLOT, deploymentHeaders, deploymentHtml, resolveDeploymentContext, SECURITY_TXT } from '../../src/build/deployment.ts'

const current = 'a'.repeat(40), prior = 'b'.repeat(40)
const repository = { id: 2, full_name: 'AntonioToni/ksp-deltav', default_branch: 'main' }
const pr = { number: 9, state: 'open', base: { repo: repository, ref: 'main', sha: prior }, head: { repo: repository, ref: 'feature', sha: current } }
const run = { id: 1, workflow_id: 4, event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: 1,
  head_repository: repository, head_branch: pr.head.ref, head_sha: current }
const manifest = { kind: 'preview', prNumber: pr.number, sourceSha: current, runAttempt: 1 }

const workspaceSlugs = ['network-deployment', 'signals', 'timeline', 'bodies']
const expandedEntries = [...legacyEntries, ...workspaceSlugs.map(slug => `${slug}.html`)]

function pageHtml(context, slug = '') {
  return deploymentHtml(`<head>${DEPLOYMENT_HEAD_SLOT}<link rel="canonical" href="${context.canonicalUrl}${slug}"><script type="module" src="/assets/test.js"></script></head>`, context, `/${slug}`)
}

async function site(t, build = manifest, entries = expandedEntries) {
  const path = await mkdtemp(join(tmpdir(), 'cloudflare-fixture-'))
  t.after(() => rm(path, { recursive: true, force: true }))
  const context = resolveDeploymentContext({ target: 'cloudflare', previewPRNumber: build.prNumber?.toString(), production: true })
  await mkdir(join(path, 'assets'))
  await Promise.all([
    ...entries.map(entry => writeFile(join(path, entry), pageHtml(context, entry === 'index.html' ? '' : entry.slice(0, -5)))),
    writeFile(join(path, '_headers'), deploymentHeaders(context)),
    writeFile(join(path, 'robots.txt'), 'User-agent: *\nDisallow: /\n'),
    writeFile(join(path, 'assets', 'test.js'), 'void 0'),
  ])
  if (build.kind === 'production') {
    await mkdir(join(path, '.well-known'))
    await writeFile(join(path, '.well-known', 'security.txt'), SECURITY_TXT)
  }
  return path
}

test('ties static assets and response policy to the exact tested snapshot', async t => {
  const path = await site(t)
  const { siteDigest, files } = await inspectSite(path, manifest)
  assert.equal(files, 10)
  const receipt = { ...manifest, siteDigest }
  await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
  await verifySite(path, receipt)
  await writeFile(join(path, 'assets', 'test.js'), 'void 1')
  await assert.rejects(verifySite(path, receipt), /differs/)
  await writeFile(join(path, '_headers'), '/*\n  X-Robots-Tag: index')
  await assert.rejects(inspectSite(path, manifest), /headers/)
})

test('requires a valid absolute production canonical and deployment identity on every declared page', async t => {
  const path = await site(t)
  const context = resolveDeploymentContext({ previewPRNumber: String(manifest.prNumber) })
  await assert.rejects(inspectSite(path, manifest, legacyEntries), /Undeclared HTML entry/)
  const { siteDigest, files } = await inspectSite(path, manifest, expandedEntries)
  assert.equal(files, 10)
  const receipt = { ...manifest, siteDigest }
  await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
  await verifySite(path, receipt, expandedEntries)

  for (const slug of ['commnet', ...workspaceSlugs]) {
    const file = join(path, `${slug}.html`)
    const html = pageHtml(context, slug)
    const canonical = `<link rel="canonical" href="${context.canonicalUrl}${slug}">`
    for (const replacement of [
      `<link rel="canonical" href="/${slug}">`, `<link rel="canonical" href="${context.canonicalUrl}">`,
      `<!-- ${canonical} -->`, canonical + canonical, `<template>${canonical}</template>`,
      canonical.replace('href=', 'href="/" href='),
    ]) {
      await writeFile(file, html.replace(canonical, replacement))
      await assert.rejects(inspectSite(path, manifest, expandedEntries), /production canonical/)
    }
    await writeFile(file, html.replace('cloudflare-preview', 'cloudflare-production'))
    await assert.rejects(inspectSite(path, manifest, expandedEntries), /deployment metadata/)
    await writeFile(file, html)
  }

  await writeFile(join(path, 'signals.html'), pageHtml(context, 'signals') + '<!-- changed -->')
  await assert.rejects(verifySite(path, receipt, expandedEntries), /differs/)
  await rm(join(path, 'signals.html'))
  await assert.rejects(inspectSite(path, manifest, expandedEntries), /Missing declared HTML entry signals.html/)
  await writeFile(join(path, 'other.html'), pageHtml(context, 'other'))
  await assert.rejects(inspectSite(path, manifest, expandedEntries), /Unexpected deployment asset/)
})

test('permits only unique allowlisted declarations including both baseline pages', () => {
  assert.deepEqual(parseEntryDeclaration(JSON.stringify(expandedEntries)), expandedEntries)
  for (const value of [null, ['index.html'], [...legacyEntries, 'other.html'], [...legacyEntries, 'index.html']]) {
    assert.throws(() => parseEntryDeclaration(JSON.stringify(value)), /Invalid Cloudflare HTML entry declaration/)
  }
})

test('rejects asset rules from the artifact and enforces the Free file size limit', async t => {
  const path = await site(t)
  await writeFile(join(path, '_redirects'), '/ /somewhere 302')
  await assert.rejects(inspectSite(path, manifest), /Unexpected deployment asset/)
  await rm(join(path, '_redirects'))
  for (const relative of ['assets/payload.wasm', 'portrait.webp', 'assets/bad portrait.webp']) {
    await writeFile(join(path, relative), 'unexpected')
    await assert.rejects(inspectSite(path, manifest), /Unexpected deployment asset/)
    await rm(join(path, relative))
  }
  await truncate(join(path, 'assets', 'test.js'), assetLimit + 1)
  await assert.rejects(inspectSite(path, manifest), /Invalid static asset/)
})

test('allows only the exact production disclosure file and includes it in the snapshot digest', async t => {
  const identity = { kind: 'production' }
  const path = await site(t, identity)
  const { siteDigest, files } = await inspectSite(path, identity)
  assert.equal(files, 11)
  const receipt = { ...identity, siteDigest }
  await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
  await verifySite(path, receipt)
  await writeFile(join(path, '.well-known', 'unexpected.txt'), 'not allowed')
  await assert.rejects(inspectSite(path, identity), /Unexpected deployment asset/)
  await rm(join(path, '.well-known', 'unexpected.txt'))
  await writeFile(join(path, '.well-known', 'security.txt'), 'invalid')
  await assert.rejects(verifySite(path, receipt), /invalid production security.txt/)
  await rm(join(path, '.well-known', 'security.txt'))
  await assert.rejects(inspectSite(path, identity), /Missing or invalid production security.txt/)
})

test('rejects the disclosure directory in preview snapshots', async t => {
  const path = await site(t)
  await mkdir(join(path, '.well-known'))
  await writeFile(join(path, '.well-known', 'security.txt'), SECURITY_TXT)
  await assert.rejects(inspectSite(path, manifest), /Invalid static asset/)
})

for (const kind of ['preview', 'production']) {
  test(`verifies WebP bytes, GitHub artifact digest, and build identity for ${kind}`, async t => {
    const identity = { schema: 1, provider: 'cloudflare', kind, sourceSha: current,
      buildSha: current, basePath: '/', runAttempt: 1, runId: 12,
      ...(kind === 'preview' ? { prNumber: pr.number, mergeSha: current, baseSha: prior } : {}) }
    const path = await site(t, identity, legacyEntries)
    const asset = 'assets/ariel-portrait-C3R3KQQf.webp'
    // Lossless 1×1 WebP fixture.
    const webp = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=', 'base64')
    const baseline = await inspectSite(path, identity, legacyEntries)
    await writeFile(join(path, asset), webp)
    const { siteDigest, files } = await inspectSite(path, identity, legacyEntries)
    assert.equal(files, baseline.files + 1)
    assert.notEqual(siteDigest, baseline.siteDigest)
    const receipt = { ...identity, siteDigest }
    await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
    const archive = join(path, 'snapshot.zip')
    execFileSync('python3', ['-c', `import pathlib, sys, zipfile
site, archive = map(pathlib.Path, sys.argv[1:3])
with zipfile.ZipFile(archive, 'w') as out:
    out.writestr('build.json', sys.argv[3])
    for file in sorted(site.rglob('*')):
        if file.is_file() and file != archive:
            out.write(file, 'site/' + file.relative_to(site).as_posix())`, path, archive, JSON.stringify(receipt)])
    const bytes = await readFile(archive)
    const artifact = { id: 3, size_in_bytes: bytes.length, name: artifactName(identity), digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}` }
    const github = { rest: { actions: { downloadArtifact: async input => {
      assert.equal(input.artifact_id, 3)
      return { data: bytes }
    } } } }
    await assert.rejects(downloadSnapshot(github, {}, { ...artifact, digest: `sha256:${'0'.repeat(64)}` }, join(path, 'bad-digest'), identity), /checksum/)
    await assert.rejects(downloadSnapshot(github, {}, artifact, join(path, 'wrong-run'), { ...identity, runId: 13 }), /provenance.*runId/)
    const resolveExpandedEntries = async () => expandedEntries
    await assert.rejects(downloadSnapshot(github, {}, artifact, join(path, 'missing-route'), identity, resolveExpandedEntries), /Missing declared HTML entry/)
    assert.deepEqual(await downloadSnapshot(github, {}, artifact, join(path, 'verified'), identity, async () => legacyEntries), receipt)
    const verified = join(path, 'verified', 'site')
    if (kind === 'production') assert.equal(await readFile(join(verified, '.well-known', 'security.txt'), 'utf8'), SECURITY_TXT)
    assert.deepEqual(await readFile(join(verified, asset)), webp)
    const modifiedWebp = Buffer.from(webp)
    modifiedWebp[modifiedWebp.length - 1] ^= 1
    await writeFile(join(verified, asset), modifiedWebp)
    await assert.rejects(verifySite(verified, receipt, legacyEntries), /differs from the validated snapshot/)
  })
}

test('uses only successful current preview builds from the expected workflow and repository', () => {
  const runs = [run, { ...run, id: 2 }, { ...run, id: 3, head_sha: prior }, { ...run, id: 4, conclusion: 'failure' }, { ...run, id: 5, head_repository: { id: 3 } }, { ...run, id: 6, workflow_id: 5 }]
  assert.equal(choosePreviewRun(runs, 4, repository, pr).id, 2)
  assert.equal(choosePreviewRun(runs, 4, repository, { ...pr, head: { ...pr.head, repo: { id: 3 } } }), undefined)
  assert.equal(choosePreviewRun(runs, 4, repository, { ...pr, state: 'closed' }), undefined)
  assert.equal(artifactName(manifest), `cloudflare-preview-pr-9-${current}-1`)
})

function previewDiscovery({ filtered = [], recent = [], trigger, live } = {}) {
  const coordinates = { owner: 'AntonioToni', repo: 'ksp-deltav' }
  const listQuery = { ...coordinates, workflow_id: run.workflow_id, per_page: 100 }
  const pages = [], runIds = []
  const actions = {
    listWorkflowRuns: async ({ page, ...query }) => {
      assert.deepEqual(query, listQuery)
      pages.push(page)
      return { data: { workflow_runs: recent[page - 1] } }
    },
    getWorkflowRun: async ({ run_id, ...query }) => {
      assert.deepEqual(query, coordinates)
      runIds.push(run_id)
      return { data: live }
    },
  }
  const github = { rest: { actions }, paginate: async (method, query) => {
    assert.equal(method, actions.listWorkflowRuns)
    assert.deepEqual(query, { ...listQuery, head_sha: current, event: 'pull_request', status: 'success' })
    return filtered
  } }
  const context = { eventName: trigger ? 'workflow_run' : 'workflow_dispatch', payload: { workflow_run: trigger } }
  const core = { info() {} }
  return { discover: () => discoverPreviewRun({ github, context, core }, coordinates, run.workflow_id, repository, pr), pages, runIds }
}

test('discovers the current preview through the filtered lookup and rechecks the live attempt', async () => {
  const live = { ...run, run_attempt: 2 }
  const { discover, pages, runIds } = previewDiscovery({ filtered: [run], live })
  assert.equal(await discover(), live)
  assert.deepEqual(pages, [])
  assert.deepEqual(runIds, [run.id])
})

test('recovers a successful current-head build omitted from the filtered list', async () => {
  const live = { ...run, run_attempt: 2 }
  const wrongRuns = [
    { ...live, id: 2, head_sha: prior },
    { ...live, id: 3, head_branch: 'different-branch' },
    { ...live, id: 4, head_repository: { ...repository, id: 3 } },
    { ...live, id: 5, workflow_id: 12 },
    { ...live, id: 6, status: 'in_progress' },
    { ...live, id: 7, conclusion: 'failure' },
    { ...live, id: 8, event: 'workflow_dispatch' },
  ]
  const { discover, pages, runIds } = previewDiscovery({ recent: [Array(100).fill(wrongRuns[0]), [...wrongRuns, live]], live })
  assert.equal(await discover(), live)
  assert.deepEqual(pages, [1, 2])
  assert.deepEqual(runIds, [run.id])
})

test('uses the live workflow-run trigger when both listings omit it', async () => {
  const trigger = { ...run, id: 2, run_attempt: 2 }
  const { discover, pages, runIds } = previewDiscovery({ trigger, recent: [[]], live: trigger })
  assert.equal(await discover(), trigger)
  assert.deepEqual(pages, [1])
  assert.deepEqual(runIds, [trigger.id])
})

test('bounds the fallback search and ignores a trigger for a previous PR head', async () => {
  const previous = { ...run, head_sha: prior }
  const page = Array(100).fill(previous)
  const { discover, pages, runIds } = previewDiscovery({ trigger: previous, recent: [page, page, [run]], live: run })
  assert.equal(await discover(), undefined)
  assert.deepEqual(pages, [1, 2])
  assert.deepEqual(runIds, [])
})

test('rejects a stale or ineligible live attempt without selecting an older listed result', async () => {
  const trigger = { ...run, id: 2, run_attempt: 2 }
  for (const live of [
    { ...trigger, run_attempt: 1 },
    { ...trigger, run_attempt: 3, status: 'in_progress', conclusion: null },
    { ...trigger, head_sha: prior },
    { ...trigger, id: run.id },
  ]) {
    const { discover, pages, runIds } = previewDiscovery({ trigger, filtered: [run], live })
    assert.equal(await discover(), undefined)
    assert.deepEqual(pages, [])
    assert.deepEqual(runIds, [trigger.id])
  }
})

const development = { ...pr, base: { ...pr.base, ref: 'develop/v2.0.0' } }
const unsupported = { ...pr, base: { ...pr.base, ref: 'develop/v2.0.0-other' } }
const fork = { ...development, head: { ...pr.head, repo: { id: 3, full_name: 'fork/ksp-deltav' } } }
const trustedContext = { repo: { owner: 'AntonioToni', repo: 'ksp-deltav' }, ref: 'refs/heads/main' }

test('resolves development builds and close metadata only from trusted main, without guessing between bases', async () => {
  async function resolve(payload, listed = [], context = trustedContext) {
    const github = {
      rest: { actions: { getWorkflow: async () => ({ data: { id: run.workflow_id } }) }, pulls: {} },
      paginate: async (_, query) => {
        assert.equal(query.head, 'AntonioToni:feature')
        assert.equal(query.state, 'open')
        assert.equal(query.base, undefined)
        return listed
      },
    }
    let number
    const core = { setOutput: (key, value) => { assert.equal(key, 'number'); number = value } }
    const eventName = payload.action ? 'pull_request_target' : payload.inputs ? 'workflow_dispatch' : 'workflow_run'
    await requestNumber({ github, core, context: { ...context, eventName, payload } })
    return number
  }
  const close = { action: 'closed', pull_request: { ...development, state: 'closed' } }
  const linked = { ...run, pull_requests: [development] }
  const ambiguous = [development, { ...pr, number: 10 }]
  assert.equal(await resolve(close), pr.number)
  assert.equal(await resolve({ ...close, pull_request: { ...close.pull_request, merged: true } }), pr.number)
  for (const pull_request of [unsupported, fork]) assert.equal(await resolve({ ...close, pull_request }), undefined)
  assert.equal(await resolve({ inputs: { pr_number: '9' } }), pr.number)
  assert.equal(await resolve({ workflow_run: linked }), pr.number)
  assert.equal(await resolve({ workflow_run: run }, [development]), pr.number)
  assert.equal(await resolve({ workflow_run: run }, [pr]), pr.number)
  assert.equal(await resolve({ workflow_run: run }, ambiguous), undefined)
  assert.equal(await resolve({ workflow_run: { ...run, head_sha: prior } }, [development]), undefined)
  for (const pull_requests of [ambiguous, [unsupported], [{ ...development, head: { ...pr.head, ref: 'renamed' } }]]) {
    const invalid = { ...run, pull_requests }
    assert.equal(await resolve({ workflow_run: invalid }, [pr]), undefined)
    assert.equal(choosePreviewRun([invalid], 4, repository, development), undefined)
  }
  assert.equal(await resolve({ workflow_run: { ...linked, head_repository: fork.head.repo } }), undefined)
  assert.equal(choosePreviewRun([linked], 4, repository, development), linked)
  assert.equal(choosePreviewRun([linked], 4, repository, pr), undefined)
  assert.equal(choosePreviewRun([linked], 4, repository, { ...development, number: 10 }), undefined)
  await assert.rejects(resolve(close, [], { ...trustedContext, ref: 'refs/heads/develop/v2.0.0' }), /trusted main/)
})

test('requires a current merge build with exactly the verified base and head as ordered parents', async () => {
  const mergeSha = 'c'.repeat(40)
  const build = { mergeSha, buildSha: mergeSha, baseSha: prior }
  let parents = [prior, current]
  const github = { rest: { repos: { getCommit: async ({ ref }) => {
    assert.equal(ref, mergeSha)
    return { data: { parents: parents.map(sha => ({ sha })) } }
  } } } }
  const verify = identity => verifyPreviewMerge(github, trustedContext.repo, identity, development)
  await verify(build)
  await assert.rejects(verify({ ...build, buildSha: current }), /identity/)
  await assert.rejects(verify({ ...build, baseSha: current }), /base advanced/)
  for (parents of [[prior], [current, prior], [mergeSha, current], [prior, mergeSha], [prior, current, mergeSha]]) {
    await assert.rejects(verify(build), /parents/)
  }
})

test('reads the entry declaration as data from the verified preview merge and accepts legacy two-entry builds', async () => {
  const mergeSha = 'c'.repeat(40)
  const build = { mergeSha, buildSha: mergeSha, baseSha: prior }
  let declaration = JSON.stringify(expandedEntries)
  let status
  const github = { rest: { repos: {
    getCommit: async () => ({ data: { parents: [prior, current].map(sha => ({ sha })) } }),
    getContent: async ({ ref, path }) => {
      assert.equal(ref, mergeSha)
      assert.equal(path, 'src/build/cloudflare-entries.json')
      if (status) throw Object.assign(new Error('Contents API error'), { status })
      return { data: { type: 'file', encoding: 'base64', content: Buffer.from(declaration).toString('base64'), size: declaration.length } }
    },
  } } }
  const read = () => previewEntries(github, trustedContext.repo, build, development)
  assert.deepEqual(await read(), expandedEntries)
  declaration = JSON.stringify(['index.html'])
  await assert.rejects(read, /Invalid Cloudflare HTML entry declaration/)
  status = 403
  await assert.rejects(read, /Contents API error/)
  status = 404
  assert.deepEqual(await read(), legacyEntries)
})

test('reconciles delayed close events against live state and never removes a reopened preview', async () => {
  const closed = { ...development, state: 'closed' }
  let live = closed
  const context = { ...trustedContext, eventName: 'pull_request_target', payload: { action: 'closed', pull_request: closed } }
  const github = { rest: {
    repos: { get: async () => ({ data: repository }) },
    pulls: { get: async () => ({ data: live }) },
    actions: { getWorkflow: async () => ({ data: { id: run.workflow_id } }), listWorkflowRuns: async () => ({ data: { workflow_runs: [] } }) },
  }, paginate: async () => [] }
  const outputs = []
  const core = { setOutput: (...args) => outputs.push(args), notice() {}, info() {} }
  const args = { github, context, core }
  await preparePreview(args, pr.number)
  assert.deepEqual(outputs.splice(0), [['cleanup', 'true']])
  for (live of [development, { ...unsupported, state: 'closed' }, { ...fork, state: 'closed' }]) {
    assert.equal(await isCurrent(args, 'cleanup', '', pr.number), false)
    await preparePreview(args, pr.number)
    assert.deepEqual(outputs, [])
  }
})

test('checks latest main and PR state before serialized deployment or cleanup', async () => {
  const context = trustedContext
  let pull = pr
  const github = { rest: { repos: { get: async () => ({ data: repository }), getBranch: async () => ({ data: { commit: { sha: current } } }) },
    pulls: { get: async () => ({ data: pull }) } } }
  assert.equal(await isCurrent({ github, context }, 'production', current), true)
  assert.equal(await isCurrent({ github, context }, 'production', prior), false)
  const base = `develop/v2.0.0@${prior}`
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9, `main@${prior}`), true)
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9, base), false)
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), false)
  pull = development
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9, base), true)
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9, `develop/v2.0.0@${current}`), false)
  assert.equal(await isCurrent({ github, context }, 'preview', prior, 9, base), false)
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), false)
  pull = { ...development, state: 'closed' }
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), true)
  pull = { ...pr, state: 'closed' }
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), true)
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9), false)
  assert.equal(sameRepository({ ...pull, head: { ...pull.head, repo: { id: 3 } } }, repository), false)
  await assert.rejects(isCurrent({ github, context: { ...context, ref: 'refs/heads/develop/v2.0.0' } }, 'production', current), /trusted main/)
  await assert.rejects(isCurrent({ github, context: { ...context, ref: 'refs/heads/feature' } }, 'production', current), /trusted main/)
})

const previewName = 'pr-9'
const nativePreview = 'https://pr-9-ksp-deltav.account.workers.dev'
const previewRecord = { type: 'preview', version: 1, worker_name: 'ksp-deltav', preview_id: 'preview-id',
  preview_name: previewName, preview_slug: previewName, preview_urls: [nativePreview], deployment_id: 'deployment-id' }
const sessionRecord = { type: 'wrangler-session', version: 1, wrangler_version: '4.168.0' }
const lines = (...records) => records.map(record => JSON.stringify(record)).join('\n') + '\n'

test('reads the pinned Wrangler preview record from a multiline JSON Lines file', () => {
  assert.equal(previewUrl(lines(sessionRecord, previewRecord), previewName), `${nativePreview}/`)
  assert.equal(previewUrl(lines(sessionRecord, previewRecord).replaceAll('\n', '\r\n'), previewName), `${nativePreview}/`)
})

test('reads the preview output file even when Wrangler prints progress and multiline JSON to stdout', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'cloudflare-preview-test-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await mkdir(join(directory, 'node_modules', '.bin'), { recursive: true })
  await mkdir(join(directory, 'dist'))
  await writeFile(join(directory, 'dist', 'deployment.json'), '{}')
  const stdout = [
    '🌀 Building list of assets...',
    '✨ Read 16 files from the assets directory /runner/dist',
    '🌀 Starting asset upload...',
    '🌀 Found 2 new or modified static assets to upload. Proceeding with upload...',
    '+ index.html', '+ deployment.json', 'Uploaded 2 of 2 assets',
    JSON.stringify({ preview: { urls: ['https://ignored.workers.dev'] }, deployment: { env: {} } }, null, 2),
  ].join('\n')
  await writeFile(join(directory, 'node_modules', '.bin', 'wrangler'), `#!/usr/bin/env node
    const { writeFileSync } = require('node:fs')
    writeFileSync(process.env.WRANGLER_OUTPUT_FILE_PATH, ${JSON.stringify(lines(sessionRecord, previewRecord))}, { flag: 'wx' })
    console.log(${JSON.stringify(stdout)})
  `, { mode: 0o700 })
  const result = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { previewCommand } from ${JSON.stringify(new URL('./cloudflare-ci.mjs', import.meta.url).href)}
    globalThis.fetch = async () => Response.json({ success: true })
    console.log(await previewCommand(9, ${JSON.stringify(current)}))
  `], { cwd: directory, encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: directory,
    CLOUDFLARE_API_TOKEN: 'fixture-token', CLOUDFLARE_ACCOUNT_ID: '0'.repeat(32) } })
  assert.equal(result.trim(), `${nativePreview}/`)
})

test('rejects missing, malformed or competing Wrangler preview records', () => {
  for (const output of ['', '🌀 Building list of assets...', '{"broken":', JSON.stringify(previewRecord, null, 2)]) {
    assert.throws(() => previewUrl(output, previewName), /Invalid Wrangler preview output file/)
  }
  assert.throws(() => previewUrl(lines(sessionRecord, null, previewRecord), previewName), /Invalid Wrangler preview output record/)
  for (const output of [lines(sessionRecord), lines(previewRecord, previewRecord),
    lines({ ...previewRecord, version: 2 }), lines({ ...previewRecord, worker_name: 'other-worker' }),
    lines({ ...previewRecord, preview_name: 'pr-8' })]) {
    assert.throws(() => previewUrl(output, previewName), /one preview for the expected Worker and PR/)
  }
})

test('requires one origin for the current PR and Worker on workers.dev', () => {
  const address = `${nativePreview}/`
  const output = urls => lines({ ...previewRecord, preview_urls: urls })
  assert.equal(previewUrl(output([address]), previewName), address)
  const urls = [
    'https://ksp.antoniotoni.com/', 'https://workers.dev/', 'https://ksp-deltav.account.workers.dev/',
    'https://pr-8-ksp-deltav.account.workers.dev/', 'https://pr-9-other.account.workers.dev/',
    'https://pr-9-ksp-deltav.account.workers.dev.example/', nativePreview.replace('https:', 'http:'),
    `${nativePreview}/some/path`, `${nativePreview}/path/..`, `${nativePreview}/?mission=1`, `${nativePreview}/#`,
    `${nativePreview}:8443/`, `${nativePreview}:443/`, nativePreview.replace('https://', 'https://user:password@'),
  ]
  for (const value of [[], [address, address], [address, urls[0]], ...urls.map(url => [url]), [null], address]) {
    assert.throws(() => previewUrl(output(value), previewName), /Unexpected native preview URL/)
  }
})

const versionId = 'bbaa1234-1234-1234-1234-123456789abc'
const wranglerVersion = { type: 'version-upload', version: 1, worker_name: 'ksp-deltav', version_id: versionId }

test('selects just the version uploaded for the expected Worker', () => {
  const entry = JSON.stringify(wranglerVersion)
  assert.equal(uploadedVersion(`${JSON.stringify({ type: 'other' })}\n${entry}\n`), versionId)
  for (const output of [`${entry}\n${entry}`, JSON.stringify({ ...wranglerVersion, worker_name: 'other-worker' }),
    JSON.stringify({ ...wranglerVersion, version_id: '--dry-run' })]) {
    assert.throws(() => uploadedVersion(output), /version ID/)
  }
})

test('uses only the uploaded version, and leaves traffic alone if paused or stale after upload', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cloudflare-version-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const context = { repo: { owner: 'AntonioToni', repo: 'ksp-deltav' }, ref: 'refs/heads/main', sha: current }
  const environment = { RUNNER_TEMP: dir, GITHUB_RUN_ID: '12', CLOUDFLARE_PRODUCTION_URL: 'https://ksp.antoniotoni.com/' }
  for (const scenario of ['paused before upload', 'paused after upload', 'main advanced', 'active']) {
    let state = scenario === 'paused before upload' ? 'disabled_manually' : 'active'
    let latest = current
    const calls = [], outputs = []
    const github = { rest: { actions: { getWorkflow: async ({ workflow_id }) => {
      assert.equal(workflow_id, 'cloudflare-production.yml')
      return { data: { state } }
    } }, repos: { getBranch: async () => ({ data: { commit: { sha: latest } } }) } } }
    const core = { notice() {}, info() {}, setOutput: (...args) => outputs.push(args) }
    const execute = (binary, args, { env }) => {
      assert.equal(binary, 'node_modules/.bin/wrangler')
      assert.equal(args[0], 'versions')
      calls.push(args)
      if (args[1] === 'upload') {
        writeFileSync(env.WRANGLER_OUTPUT_FILE_PATH, JSON.stringify(wranglerVersion))
        if (scenario === 'paused after upload') state = 'disabled_manually'
        if (scenario === 'main advanced') latest = prior
      }
    }
    await deployProductionVersion({ github, context, core }, { execute, environment })
    assert.deepEqual(calls.map(args => args[1]), scenario === 'paused before upload' ? [] : scenario === 'active' ? ['upload', 'deploy'] : ['upload'])
    if (scenario === 'active') {
      assert.equal(calls[1][2], `${versionId}@100%`)
      assert.deepEqual(outputs, [['url', environment.CLOUDFLARE_PRODUCTION_URL]])
    } else assert.deepEqual(outputs, [])
  }
})

test('verifies the live receipt against the exact validated bytes at the production or bootstrap origin', async () => {
  const origin = 'https://ksp.antoniotoni.com/'
  assert.equal(productionOrigin('https://ksp-deltav.account.workers.dev/'), 'https://ksp-deltav.account.workers.dev/')
  for (const candidate of ['', 'https://pr-9-ksp-deltav.account.workers.dev/', `${origin}other/`, 'http://ksp.antoniotoni.com/']) {
    assert.throws(() => productionOrigin(candidate), /CLOUDFLARE_PRODUCTION_URL/)
  }
  const expected = `${JSON.stringify({ sourceSha: current, siteDigest: prior })}\n`
  await verifyProductionReceipt(origin, expected, async (url, options) => {
    assert.equal(url.href, `${origin}deployment.json`)
    assert.equal(options.redirect, 'error')
    return new Response(expected)
  })
  await assert.rejects(verifyProductionReceipt(origin, expected, async () => new Response(expected.replace(current, prior))), /differs/)
  await assert.rejects(verifyProductionReceipt(origin, expected, async () => new Response(expected, { status: 404 })), /differs/)
})

test('retries stale receipts and transient network failures, then accepts only the exact production bytes', async () => {
  const origin = 'https://ksp.antoniotoni.com/'
  const expected = JSON.stringify({ sourceSha: current, siteDigest: 'c'.repeat(64), runId: 12, runAttempt: 1 })
  const stale = JSON.stringify({ sourceSha: prior, siteDigest: 'd'.repeat(64), runId: 11, runAttempt: 1 })
  const messages = [], delays = []
  let calls = 0
  await retryReceiptVerification(() => verifyProductionReceipt(origin, expected, async (_url, options) => {
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    calls++
    if (calls === 1) throw new TypeError('fetch failed')
    if (calls === 2) return new Response(stale, { headers: { 'cf-cache-status': 'HIT', age: '20' } })
    if (calls === 3) return new Response(expected + '\n')
    return new Response(expected)
  }), { wait: async delay => { delays.push(delay) }, log: message => messages.push(message) })
  assert.equal(calls, 4)
  assert.deepEqual(delays, [10_000, 10_000, 10_000])
  assert.match(messages[0], /request failed or timed out/)
  assert.match(messages[1], /"cacheStatus":"HIT"/)
  assert.match(messages[1], /"age":"20"/)
  assert.ok(messages[1].includes(current) && messages[1].includes(prior))
  assert.ok(messages[1].includes('c'.repeat(64)) && messages[1].includes('d'.repeat(64)))
  assert.match(messages[2], /differs/)
})

test('fails closed after the bounded retry limit and never accepts a wrong digest', async () => {
  const expected = JSON.stringify({ sourceSha: current, siteDigest: 'c'.repeat(64) })
  const messages = [], delays = []
  let calls = 0
  await assert.rejects(retryReceiptVerification(() => verifyProductionReceipt('https://ksp.antoniotoni.com/', expected, async () => {
    calls++
    return new Response(expected.replace('c'.repeat(64), 'd'.repeat(64)))
  }), { wait: async delay => { delays.push(delay) }, log: message => messages.push(message) }), /differs/)
  assert.equal(calls, 12)
  assert.deepEqual(delays, Array(11).fill(10_000))
  assert.match(messages.at(-1), /12\/12/)
})

test('bounds slow receipt requests and delays by the total verification deadline', async () => {
  let time = 0
  const timeouts = [], delays = []
  await assert.rejects(retryReceiptVerification(async timeout => {
    timeouts.push(timeout)
    time += timeout
    throw new Error('fixture timeout')
  }, { now: () => time, wait: async delay => { delays.push(delay); time += delay }, log: () => {} }), /fixture timeout/)
  assert.equal(time, 120_000)
  assert.deepEqual(timeouts, Array(6).fill(10_000))
  assert.deepEqual(delays, Array(6).fill(10_000))
})

test('retries preview receipts but requires both isolation headers and the validated identity', async () => {
  const url = 'https://pr-9-ksp-deltav.account.workers.dev/'
  const expected = { sourceSha: current, siteDigest: 'c'.repeat(64), prNumber: 9 }
  const headers = { 'x-robots-tag': 'noindex, nofollow', 'content-security-policy': "connect-src 'none'" }
  const messages = []
  let calls = 0
  await retryReceiptVerification(() => verifyPreviewReceipt(url, expected, async (receiptUrl) => {
    assert.equal(receiptUrl.href, url + 'deployment.json')
    calls++
    if (calls === 1) return Response.json(expected, { headers: { ...headers, 'x-robots-tag': 'index' } })
    if (calls === 2) return Response.json(expected, { headers: { ...headers, 'content-security-policy': "connect-src 'self'" } })
    if (calls === 3) return Response.json({ ...expected, prNumber: 10 }, { headers })
    return Response.json(expected, { headers })
  }), { wait: async () => {}, log: message => messages.push(message) })
  assert.equal(calls, 4)
  assert.match(messages[0], /"noindex":false/)
  assert.match(messages[1], /"restrictedConnect":false/)
  await assert.rejects(verifyPreviewReceipt(url, expected, async () => new Response('<html>unexpected</html>', { headers })), /do not match/)
  await assert.rejects(verifyPreviewReceipt(url, expected, async () => Response.json(expected, { status: 404, headers })), /"status":404/)
})

test('keeps the production alias disabled and previews enabled without declaring an app script or managed routes', async () => {
  const config = JSON.parse(await readFile(new URL('../../wrangler.jsonc', import.meta.url), 'utf8'))
  assert.equal(config.name, 'ksp-deltav')
  assert.equal(config.workers_dev, false)
  assert.equal(config.preview_urls, true)
  assert.deepEqual(config.previews, {})
  assert.deepEqual(config.assets, { directory: './dist' })
  assert.equal(config.main, undefined)
  assert.equal(config.routes, undefined)
  assert.equal(config.route, undefined)
})

test('publishes only the fixed legacy redirect through a manual protected workflow', async () => {
  const html = await readFile(new URL('../cutover/legacy-site/index.html', import.meta.url), 'utf8')
  assert.match(html, /http-equiv="refresh" content="0; url=https:\/\/ksp\.antoniotoni\.com\/"/)
  assert.match(html, /rel="canonical" href="https:\/\/ksp\.antoniotoni\.com\/"/)
  assert.match(html, /name="robots" content="noindex, follow"/)
  assert.match(html, /<a href="https:\/\/ksp\.antoniotoni\.com\/"/)
  assert.doesNotMatch(html, /<script|location\.|http-equiv="location"/i)
  const template = await readFile(new URL('../workflows/legacy-pages.yml', import.meta.url), 'utf8')
  assert.match(template, /path: \.github\/cutover\/legacy-site\//)
  assert.match(template, /on:\n {2}workflow_dispatch:\n/)
  assert.match(template, /name: github-pages/)
  assert.match(template, /waitForPagesArtifact/)
  assert.match(template, /deployPages/)
  assert.doesNotMatch(template, /pull_request|workflow_run|\bpush:|npm |pages-publish|pages-state|contents: write/)
})
