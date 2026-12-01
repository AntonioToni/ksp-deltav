import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { artifactName, assetLimit, downloadSnapshot, inspectSite, verifySite } from './cloudflare-build.mjs'
import { choosePreviewRun, deployProductionVersion, isCurrent, previewUrl, productionOrigin, sameRepository, uploadedVersion, verifyProductionReceipt } from './cloudflare-ci.mjs'
import { deploymentHeaders, resolveDeploymentContext, SECURITY_TXT } from '../../src/build/deployment.ts'

const current = 'a'.repeat(40), prior = 'b'.repeat(40)
const repository = { id: 2, full_name: 'AntonioToni/ksp-deltav', default_branch: 'main' }
const pr = { number: 9, state: 'open', base: { repo: repository, ref: 'main' }, head: { repo: repository, ref: 'feature', sha: current } }
const run = { id: 1, workflow_id: 4, event: 'pull_request', status: 'completed', conclusion: 'success', run_attempt: 1,
  head_repository: repository, head_branch: pr.head.ref, head_sha: current }
const manifest = { kind: 'preview', prNumber: pr.number, sourceSha: current, runAttempt: 1 }

async function site(t, build = manifest) {
  const path = await mkdtemp(join(tmpdir(), 'cloudflare-fixture-'))
  t.after(() => rm(path, { recursive: true, force: true }))
  const context = resolveDeploymentContext({ target: 'cloudflare', previewPRNumber: build.prNumber?.toString(), production: true })
  await mkdir(join(path, 'assets'))
  await Promise.all([
    writeFile(join(path, 'index.html'), `<head><link rel="canonical" href="${context.canonicalUrl}"><meta name="ksp-deployment" content="cloudflare-${build.kind}"><script type="module" src="/assets/test.js"></script></head>`),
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
  assert.equal(files, 5)
  const receipt = { ...manifest, siteDigest }
  await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
  await verifySite(path, receipt)
  await writeFile(join(path, 'assets', 'test.js'), 'void 1')
  await assert.rejects(verifySite(path, receipt), /differs/)
  await writeFile(join(path, '_headers'), '/*\n  X-Robots-Tag: index')
  await assert.rejects(inspectSite(path, manifest), /headers/)
})

test('allows only the named CommNet HTML route with its own canonical metadata', async t => {
  const path = await site(t)
  const original = await readFile(join(path, 'index.html'), 'utf8')
  await writeFile(join(path, 'commnet.html'), original)
  await assert.rejects(inspectSite(path, manifest), /CommNet deployment metadata/)
  const commnet = original.replace('href="https://ksp.antoniotoni.com/"', 'href="https://ksp.antoniotoni.com/commnet"')
  await writeFile(join(path, 'commnet.html'), commnet)
  const { siteDigest, files } = await inspectSite(path, manifest)
  assert.equal(files, 6)
  const receipt = { ...manifest, siteDigest }
  await writeFile(join(path, 'deployment.json'), JSON.stringify(receipt))
  await verifySite(path, receipt)
  await writeFile(join(path, 'commnet.html'), commnet + '<!-- changed -->')
  await assert.rejects(verifySite(path, receipt), /differs/)
  await writeFile(join(path, 'other.html'), commnet)
  await assert.rejects(inspectSite(path, manifest), /Unexpected deployment asset/)
})

test('rejects asset rules from the artifact and enforces the Free file size limit', async t => {
  const path = await site(t)
  await writeFile(join(path, '_redirects'), '/ /somewhere 302')
  await assert.rejects(inspectSite(path, manifest), /Unexpected deployment asset/)
  await rm(join(path, '_redirects'))
  await truncate(join(path, 'assets', 'test.js'), assetLimit + 1)
  await assert.rejects(inspectSite(path, manifest), /Invalid static asset/)
})

test('allows only the exact production disclosure file and includes it in the snapshot digest', async t => {
  const identity = { kind: 'production' }
  const path = await site(t, identity)
  const { siteDigest, files } = await inspectSite(path, identity)
  assert.equal(files, 6)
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

test('requires the exact GitHub artifact digest and build identity before serving its bytes', async t => {
  const identity = { schema: 1, provider: 'cloudflare', kind: 'production', sourceSha: current,
    buildSha: current, basePath: '/', runAttempt: 1, runId: 12 }
  const path = await site(t, identity)
  const { siteDigest } = await inspectSite(path, identity)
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
  assert.deepEqual(await downloadSnapshot(github, {}, artifact, join(path, 'verified'), identity), receipt)
  assert.equal(await readFile(join(path, 'verified', 'site', '.well-known', 'security.txt'), 'utf8'), SECURITY_TXT)
})

test('uses only successful current preview builds from the expected workflow and repository', () => {
  const runs = [run, { ...run, id: 2 }, { ...run, id: 3, head_sha: prior }, { ...run, id: 4, conclusion: 'failure' }, { ...run, id: 5, head_repository: { id: 3 } }, { ...run, id: 6, workflow_id: 5 }]
  assert.equal(choosePreviewRun(runs, 4, repository, pr).id, 2)
  assert.equal(choosePreviewRun(runs, 4, repository, { ...pr, head: { ...pr.head, repo: { id: 3 } } }), undefined)
  assert.equal(choosePreviewRun(runs, 4, repository, { ...pr, state: 'closed' }), undefined)
  assert.equal(artifactName(manifest), `cloudflare-preview-pr-9-${current}-1`)
})

test('checks latest main and PR state before serialized deployment or cleanup', async () => {
  const context = { repo: { owner: 'AntonioToni', repo: 'ksp-deltav' }, ref: 'refs/heads/main' }
  let pull = pr
  const github = { rest: { repos: { get: async () => ({ data: repository }), getBranch: async () => ({ data: { commit: { sha: current } } }) },
    pulls: { get: async () => ({ data: pull }) } } }
  assert.equal(await isCurrent({ github, context }, 'production', current), true)
  assert.equal(await isCurrent({ github, context }, 'production', prior), false)
  assert.equal(await isCurrent({ github, context }, 'preview', prior, 9), false)
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), false)
  pull = { ...pr, state: 'closed' }
  assert.equal(await isCurrent({ github, context }, 'cleanup', '', 9), true)
  assert.equal(await isCurrent({ github, context }, 'preview', current, 9), false)
  assert.equal(sameRepository({ ...pull, head: { ...pull.head, repo: { id: 3 } } }, repository), false)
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
