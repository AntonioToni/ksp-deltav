import assert from 'node:assert/strict'
import { test } from 'node:test'
import { requireRegression } from './regression-gate.mjs'
import { browserFilters, planMerge, selectRegression } from './regression-plan.mjs'

const changes = (...paths) => paths.map(path => `M\0${path}\0`).join('')
const baseline = ['e2e/header-links.spec.ts', 'e2e/seo.spec.ts']

test('existing prose and the social banner select the shared smoke coverage', () => {
  for (const path of ['README.md', 'docs/RELAYS.md', 'docs/assets/planner-preview.png']) {
    assert.deepEqual(selectRegression(changes(path)).specs, baseline)
  }
})

test('isolated browser spec edits are added to the smoke checks without duplicates', () => {
  const plan = selectRegression(changes('e2e/seo.spec.ts', 'e2e/pbc-radio-profiles.spec.ts', 'docs/DATA.md'))
  assert.equal(plan.mode, 'focused')
  assert.deepEqual(plan.specs, ['e2e/header-links.spec.ts', 'e2e/pbc-radio-profiles.spec.ts', 'e2e/seo.spec.ts'])
  for (const [index, filter] of browserFilters(plan.mode, plan.specs).entries()) {
    assert.match('/home/runner/work/repo/' + plan.specs[index], new RegExp(filter))
    assert.doesNotMatch('/home/runner/work/repo/e2e/unrelated.spec.ts', new RegExp(filter))
  }
})

test('app source, deployment, shared test infrastructure, config and unknown paths require full coverage', () => {
  for (const path of [
    'index.html', 'public/favicon.svg', 'vite.config.ts', 'package-lock.json', 'playwright.config.ts',
    '.github/workflows/legacy-pages.yml', '.github/scripts/cloudflare-ci.mjs', 'wrangler.jsonc',
    'src/components/mapLayout.ts', 'src/utils/mission.ts', 'src/data/commnet.ts',
    'src/data/kerbalismRates.ts', 'src/data/stockPhysics.ts', 'e2e/helpers/planner.ts', 'unknown',
  ]) {
    assert.equal(selectRegression(changes('README.md', path)).mode, 'full', path)
  }
})

test('unreliable, empty, added, deleted, renamed and type-changed diffs require full coverage', () => {
  for (const diff of [undefined, '', 'M\0README.md', 'M\0README.md\0M\0',
    'A\0README.md\0', 'D\0README.md\0', 'T\0README.md\0', 'R100\0a\0b\0']) {
    assert.equal(selectRegression(diff).mode, 'full')
  }
})

test('classification requires the exact event merge parents and a complete Git diff', () => {
  const [merge, base, head] = ['a', 'b', 'c'].map(char => char.repeat(40))
  const event = { merge, base, head, labels: [] }
  const parents = `${merge} ${base} ${head}\n`
  const git = args => {
    if (args[0] === 'rev-list') return parents
    assert.deepEqual(args, ['diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, merge, '--'])
    return changes('README.md')
  }
  assert.equal(planMerge(event, git).mode, 'focused')
  assert.equal(planMerge({ ...event, labels: [{ name: 'full-regression' }] }, git).mode, 'full')
  assert.equal(planMerge({ ...event, labels: undefined }, git).mode, 'full')
  assert.equal(planMerge({ ...event, head: undefined }, git).mode, 'full')
  assert.equal(planMerge({ ...event, head: base }, git).mode, 'full')
  assert.equal(planMerge(event, () => merge).mode, 'full')
  assert.equal(planMerge(event, args => {
    if (args[0] === 'rev-list') return parents
    throw new Error('missing parent object')
  }).mode, 'full')
})

function needs(mode) {
  return {
    build: { result: 'success', outputs: { artifact: '123', mode, specs: JSON.stringify(mode === 'full' ? [] : baseline) } },
    desktop_1: { result: 'success' },
    desktop_2: { result: mode === 'full' ? 'success' : 'skipped' },
    mobile_1: { result: 'success' },
    mobile_2: { result: mode === 'full' ? 'success' : 'skipped' },
  }
}

test('gate accepts four successes for full coverage and only the two planned skips for focused coverage', () => {
  assert.doesNotThrow(() => requireRegression(needs('full')))
  assert.doesNotThrow(() => requireRegression(needs('focused')))
  for (const mode of ['full', 'focused']) {
    const required = mode === 'full' ? ['desktop_1', 'desktop_2', 'mobile_1', 'mobile_2'] : ['desktop_1', 'mobile_1']
    for (const job of required) {
      for (const result of ['skipped', 'failure', 'cancelled', undefined]) {
        assert.throws(() => requireRegression({ ...needs(mode), [job]: { result } }), new RegExp(job))
      }
    }
  }
  assert.throws(() => requireRegression({ ...needs('focused'), desktop_2: { result: 'failure' } }), /desktop_2/)
})

test('gate fails closed for a missing job, unsuccessful build, invalid artifact or invalid selection', () => {
  for (const output of [
    {},
    { artifact: '', mode: 'full', specs: '[]' },
    { artifact: '123', mode: 'full', specs: JSON.stringify(baseline) },
    { artifact: '123', mode: 'focused', specs: '[]' },
    { artifact: '123', mode: 'unknown', specs: '[]' },
    { artifact: '123', mode: 'focused', specs: 'invalid' },
  ]) {
    assert.throws(() => requireRegression({ ...needs('full'), build: { result: 'success', outputs: output } }))
  }
  assert.throws(() => requireRegression({ ...needs('full'), build: { result: 'cancelled' } }), /build/)
  assert.throws(() => requireRegression({ ...needs('full'), mobile_2: undefined }), /mobile_2/)
})
