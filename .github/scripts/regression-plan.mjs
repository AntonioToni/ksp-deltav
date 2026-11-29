import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { SHA } from './deployment-core.mjs'

const docs = /^(?:README\.md|CONTRIBUTING\.md|CHANGELOG\.md|docs\/[A-Z_]+\.md)$/
const leafSpec = /^e2e\/[a-z0-9-]+\.spec\.ts$/
const smoke = ['e2e/header-links.spec.ts', 'e2e/seo.spec.ts']
const full = reason => ({ mode: 'full', specs: [], reason })

export function selectRegression(changes) {
  // The caller disables rename detection. Deletions, additions, type changes,
  // and incomplete input cover more than a verified edit to an existing file.
  if (typeof changes !== 'string' || !changes.endsWith('\0')) return full('Missing change list')
  const fields = changes.slice(0, -1).split('\0')
  if (fields.length % 2 !== 0) return full('Malformed change list')
  const specs = new Set(smoke)
  for (let i = 0; i < fields.length; i += 2) {
    const [status, path] = fields.slice(i, i + 2)
    if (status !== 'M') return full('Changes other than edits to existing files')
    if (leafSpec.test(path)) specs.add(path)
    else if (!docs.test(path) && path !== 'docs/assets/planner-preview.png') {
      return full('Application, shared, configuration, or unclassified change')
    }
  }
  return { mode: 'focused', specs: [...specs].sort(), reason: 'Documentation, social banner, or individual browser spec edits' }
}

export function planMerge({ merge, base, head, labels }, git) {
  if (!Array.isArray(labels) || labels.some(label => typeof label?.name !== 'string')) return full('Missing PR labels')
  if (labels.some(label => label.name === 'full-regression')) return full('Full regression requested')
  if (![merge, base, head].every(sha => SHA.test(sha ?? ''))) return full('Missing merge identity')
  try {
    const parents = git(['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(' ')
    if (parents.join(' ') !== [merge, base, head].join(' ')) return full('Unexpected checkout or merge parents')
    return selectRegression(git(['diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, merge, '--']))
  } catch {
    return full('Could not verify the merge diff')
  }
}

export function browserFilters(mode, specs) {
  if (mode === 'full' && Array.isArray(specs) && specs.length === 0) return []
  if (mode !== 'focused' || !Array.isArray(specs) || !smoke.every(path => specs.includes(path))
    || !specs.every(path => typeof path === 'string' && leafSpec.test(path))) {
    throw new Error('Invalid browser regression selection.')
  }
  // Playwright treats positional arguments as regular expressions matched
  // against the absolute spec path.
  return specs.map(path => '/' + path.replaceAll('.', '\\.') + '$')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const git = args => execFileSync('git', args, { encoding: 'utf8' })
  let plan
  try {
    const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'))
    plan = planMerge({ merge: process.env.GITHUB_SHA, base: pr?.base?.sha, head: pr?.head?.sha, labels: pr?.labels }, git)
  } catch {
    plan = full('Could not read PR event')
  }
  console.log(`${plan.mode}: ${plan.reason}`)
  appendFileSync(process.env.GITHUB_OUTPUT, `mode=${plan.mode}\nspecs=${JSON.stringify(plan.specs)}\n`)
}
