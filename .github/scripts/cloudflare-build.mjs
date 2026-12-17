import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, lstat, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { deploymentHeaders, resolveDeploymentContext, SECURITY_TXT } from '../../src/build/deployment.ts'
import { positiveInteger, SHA } from './deployment-core.mjs'
import routes from './cloudflare-routes.json' with { type: 'json' }

export const project = 'AntonioToni/ksp-deltav'
export const assetLimit = 25 * 1024 * 1024
export const archiveLimit = 150 * 1024 * 1024

export const legacyEntries = Object.freeze(['index.html', 'commnet.html'])
export const entryDeclarationPath = 'src/build/cloudflare-entries.json'
const declarationUrl = new URL(`../../${entryDeclarationPath}`, import.meta.url)
const archiveValidator = fileURLToPath(new URL('./deployment_archive.py', import.meta.url))
const topLevel = new Set([...Object.keys(routes), 'robots.txt', 'sitemap.xml', 'social-preview.png', 'favicon.svg', 'apple-touch-icon.png', 'icons.svg', '_headers'])
const digest = bytes => createHash('sha256').update(bytes).digest('hex')

export function artifactName(build) {
  const prefix = build.kind === 'preview' ? `preview-pr-${build.prNumber}` : 'production'
  return `cloudflare-${prefix}-${build.sourceSha}-${build.runAttempt}`
}

export function parseEntryDeclaration(text) {
  const entries = JSON.parse(text)
  if (!Array.isArray(entries) || entries.length > Object.keys(routes).length
    || entries.some(entry => typeof entry !== 'string' || !Object.hasOwn(routes, entry))
    || new Set(entries).size !== entries.length || legacyEntries.some(entry => !entries.includes(entry))) {
    throw new Error('Invalid Cloudflare HTML entry declaration.')
  }
  return entries
}

async function sourceEntries() {
  return parseEntryDeclaration(await readFile(declarationUrl, 'utf8'))
}

export async function inspectSite(directory, build, declaredEntries) {
  declaredEntries ??= await sourceEntries()
  const entries = []
  const walk = async (base = '') => {
    for (const name of await readdir(join(directory, base))) {
      const relative = base ? `${base}/${name}` : name
      const path = join(directory, relative)
      const info = await lstat(path)
      if ((relative === 'assets' || (relative === '.well-known' && build.kind === 'production')) && info.isDirectory()) { await walk(relative); continue }
      if (!info.isFile() || info.size > assetLimit) throw new Error(`Invalid static asset ${relative}.`)
      if (relative === 'deployment.json') continue
      if (!topLevel.has(relative) && !(build.kind === 'production' && relative === '.well-known/security.txt') && !/^assets\/[\w.-]+\.(?:js|css|woff2?|png|svg|webp)$/.test(relative)) throw new Error(`Unexpected deployment asset ${relative}.`)
      entries.push([relative, digest(await readFile(path)), info.size])
    }
  }
  await walk()
  entries.sort(([a], [b]) => a.localeCompare(b, 'en'))
  if (entries.length + 1 > 20_000 || entries.reduce((total, [, , size]) => total + size, 0) > archiveLimit) throw new Error('Static site exceeds asset limits.')
  const previewPRNumber = build.kind === 'preview' ? String(build.prNumber) : undefined
  const context = resolveDeploymentContext({ target: 'cloudflare', production: true, previewPRNumber })
  const htmlEntries = entries.map(([name]) => name).filter(name => Object.hasOwn(routes, name))
  for (const name of declaredEntries) {
    if (!htmlEntries.includes(name)) throw new Error(`Missing declared HTML entry ${name}.`)
  }
  for (const name of htmlEntries) {
    if (!declaredEntries.includes(name)) throw new Error(`Undeclared HTML entry ${name}.`)
  }
  const [headers, robots] = await Promise.all(['_headers', 'robots.txt'].map(name => readFile(join(directory, name), 'utf8')))
  if (headers !== deploymentHeaders(context)
    || context.isPreview && (robots !== 'User-agent: *\nDisallow: /\n' || entries.some(([name]) => name === 'sitemap.xml'))) throw new Error('Unexpected static response headers or robots policy.')
  execFileSync('python3', [archiveValidator, '--check-html', directory, build.kind, previewPRNumber ?? '', ...htmlEntries], { stdio: 'pipe' })
  if (build.kind === 'production' && (!entries.some(([name]) => name === '.well-known/security.txt')
    || await readFile(join(directory, '.well-known/security.txt'), 'utf8') !== SECURITY_TXT)) throw new Error('Missing or invalid production security.txt.')
  return { siteDigest: digest(JSON.stringify(entries)), files: entries.length + 1, largest: Math.max(...entries.map(entry => entry[2])) }
}

export async function verifySite(directory, manifest, declaredEntries) {
  const receipt = JSON.parse(await readFile(join(directory, 'deployment.json'), 'utf8'))
  const { siteDigest } = await inspectSite(directory, manifest, declaredEntries)
  if (JSON.stringify(receipt) !== JSON.stringify(manifest) || siteDigest !== manifest.siteDigest) throw new Error('Static payload differs from the validated snapshot.')
}

export async function downloadSnapshot(github, coordinates, artifact, directory, expected, resolveEntries) {
  if (artifact.expired || !positiveInteger(artifact.id) || !positiveInteger(artifact.size_in_bytes) || artifact.size_in_bytes > archiveLimit
    || artifact.name !== artifactName(expected) || !/^sha256:[a-f0-9]{64}$/.test(artifact.digest ?? '')) throw new Error('Unexpected or expired Cloudflare artifact.')
  const { data } = await github.rest.actions.downloadArtifact({ ...coordinates, artifact_id: artifact.id, archive_format: 'zip' })
  const bytes = Buffer.from(data)
  if (bytes.length > archiveLimit || `sha256:${digest(bytes)}` !== artifact.digest) throw new Error('Cloudflare artifact checksum mismatch.')
  const archive = `${directory}.zip`
  await writeFile(archive, bytes, { flag: 'wx' })
  const manifest = JSON.parse(execFileSync('python3', [archiveValidator, archive, directory], { encoding: 'utf8', maxBuffer: 1024 * 1024 }))
  for (const [field, value] of Object.entries(expected)) {
    if (manifest[field] !== value) throw new Error(`Cloudflare artifact provenance mismatch for ${field}.`)
  }
  const declaredEntries = resolveEntries ? await resolveEntries(manifest) : await sourceEntries()
  await verifySite(join(directory, 'site'), manifest, declaredEntries)
  return manifest
}

async function main([command, kind]) {
  if (!['stamp', 'package'].includes(command) || !['production', 'preview'].includes(kind)) throw new Error('Use stamp or package with production or preview.')
  const { CF_SOURCE_SHA: sourceSha, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_SHA, VITE_PREVIEW_PR_NUMBER } = process.env
  const buildSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const runId = Number(GITHUB_RUN_ID), runAttempt = Number(GITHUB_RUN_ATTEMPT)
  if (!SHA.test(sourceSha ?? '') || buildSha !== GITHUB_SHA || !positiveInteger(runId) || !positiveInteger(runAttempt)) throw new Error('Missing trusted build identity.')
  const identity = { schema: 1, provider: 'cloudflare', kind, sourceSha, buildSha, runId, runAttempt, basePath: '/' }
  if (kind === 'preview') {
    const prNumber = Number(VITE_PREVIEW_PR_NUMBER)
    const [, baseSha, mergeParent] = execFileSync('git', ['rev-list', '--parents', '-n', '1', 'HEAD'], { encoding: 'utf8' }).trim().split(' ')
    if (!positiveInteger(prNumber) || mergeParent !== sourceSha || !SHA.test(baseSha ?? '')) throw new Error('Expected the PR merge commit and source head.')
    Object.assign(identity, { prNumber, mergeSha: buildSha, baseSha })
  } else if (buildSha !== sourceSha) throw new Error('Expected the production source commit.')
  const info = await inspectSite('dist', identity)
  const manifest = { ...identity, siteDigest: info.siteDigest }
  console.log(`${info.files} files. Largest static asset: ${info.largest} bytes.`)
  if (command === 'stamp') await writeFile('dist/deployment.json', `${JSON.stringify(manifest)}\n`, { flag: 'wx' })
  else {
    await verifySite('dist', manifest)
    await mkdir('cloudflare-build-artifact')
    await cp('dist', 'cloudflare-build-artifact/site', { recursive: true })
    await writeFile('cloudflare-build-artifact/build.json', `${JSON.stringify(manifest)}\n`)
    console.log(`Validated snapshot ${artifactName(manifest)}.`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main(process.argv.slice(2))
