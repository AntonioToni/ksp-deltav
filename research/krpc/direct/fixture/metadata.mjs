// From research/krpc, with a clean b4ed9a6 archive and both released cores.
// Only the synthetic fixture is read. Log counts and timings, never catalogs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect } from '@playwright/test'
import { fromBinary } from '@bufbuild/protobuf'
import { ServicesSchema } from '../../node_modules/krpc-v3/src/schema/krpc_pb.js'
import { preflightCatalog, validateServices } from '../services.ts'
import { guardProtocol } from '../wire.ts'
import { readCatalog } from './wire-check.mjs'
import { diagnostics, catalogFixture, launch, stop } from './runtime.mjs'
import { target } from './release.mjs'

const baseline = 'b4ed9a65b49e1ec9c774d8d3357b25cbc1aa5939'
const archive = resolve(process.argv[2])
const git = args => execFileSync('git', args, { cwd: '../..', maxBuffer: 8e6 }).toString().trim().split('\n')
const tree = format => git(['ls-tree','-r',format,baseline,'src','research/krpc'])
const paths = tree('--name-only').map(name => join(archive, name))
assert.deepEqual(git(['hash-object','--',...paths]), tree('--format=%(objectname)'))
const base = join(archive, 'research/krpc')
const old = await import(pathToFileURL(join(base, 'direct/services.ts')))
const browser = await launch()
const log = row => console.log(JSON.stringify(row))
const summary = values => {
  const sorted = [...values].sort((a,b) => a - b)
  const rank = q => sorted[Math.ceil(q * sorted.length) - 1]
  return { n: sorted.length, median: rank(.5), p95: rank(.95) }
}

function countMods({ services }) {
  const counts = { methods: 0, accessors: 0 }
  const strings = member => member?.requiredMods.flatMap(r => r.mods).length ?? 0
  for (const service of services) for (const group of [service, ...service.classes]) {
    for (const m of group.procedures ?? [...group.methods, ...group.staticMethods]) counts.methods += strings(m)
    for (const p of group.properties) counts.accessors += strings(p.getter) + strings(p.setter)
  }
  return counts
}

async function parse(page, protocol, variant) {
  const sample = await readCatalog(page, protocol)
  const { hello, approval, discovery, catalog, value, bytes, encode } = sample
  const counts = preflightCatalog(bytes, protocol)
  const mods = protocol === 3 ? countMods(fromBinary(ServicesSchema, bytes)) : { methods: 0, accessors: 0 }
  log({ protocol, variant, envelope: catalog.byteLength, bytes: bytes.length, ...counts, mods })
  assert.equal(counts.services, 15)
  assert.equal(counts.methods, 3412)
  assert.equal(mods.methods + mods.accessors, variant === 'mods' ? 927 : 0)
  if (variant === 'mods') assert(mods.methods && mods.accessors)
  const guard = guardProtocol(() => {}, protocol)
  guard.send(hello)
  guard.receive(approval)
  guard.send(discovery)
  guard.receive(catalog)
  assert.throws(() => guard.send(encode('request', {
    id: 2n, calls: [{ service: 'SyntheticPanel0', procedure: 'get_SyntheticOffset' }],
  })), { reason: 'protocol' })
  assert.equal(guard.count(), 1)
  const times = { baseline: [], fixed: [] }
  if (variant === 'mods') assert.throws(() => old.validateServices(value, protocol), { reason: 'protocol' })
  for (let i = -3; i < 21; i++) {
    for (const key of i % 2 ? ['baseline', 'fixed'] : ['fixed', 'baseline']) {
      if (key === 'baseline' && variant === 'mods') continue
      const validate = key === 'baseline' ? old.validateServices : validateServices
      const start = performance.now()
      validate(value, protocol)
      if (i >= 0) times[key].push(performance.now() - start)
    }
  }
  log({ protocol, variant, parseMs: {
    baseline: times.baseline.length ? summary(times.baseline) : 'rejected', fixed: summary(times.fixed),
  } })
}

async function hybrid(page, core, protocol, region) {
  const at = id => page.locator('#' + id)
  const inventories = core.inventories
  for (const [mode, calls] of region === 'duna' ? [['model', 7], ['coherent', 208]] : [['coherent', 220]]) {
    await at('mode').selectOption(mode)
    await at('region').selectOption(region === 'duna' ? 'path' : 'cross')
    await at('checks').selectOption('off')
    await at('view').selectOption(mode === 'model' ? 'system' : 'path')
    if (mode === 'coherent') await at('size').fill('10')
    await at('duration').selectOption('cadence')
    const before = core.calls, motion = core.motions
    await at('run').click()
    await expect(at('stop')).toBeDisabled({ timeout: 48000 })
    await expect(at('state')).toHaveText('Connected · idle')
    const { primary } = JSON.parse(await at('metrics').getAttribute('data-summary'))
    const { accepted, n, peak, skew } = primary
    await expect.poll(() => core.calls - before).toBe((n + 1) * calls)
    log({ protocol, mode, region, n, accepted, skew, peak, calls: primary.calls, wire: core.calls - before,
      motion: core.motions - motion })
    assert.equal(primary.calls, calls)
    assert.equal(n, 4)
    assert.equal(accepted, n)
    assert(peak <= 16)
    if (mode === 'model') assert.equal(core.motions, motion)
    assert.equal(core.inventories, inventories)
  }
}

async function measure(protocol, variant, region = 'duna') {
  const cross = region === 'legacy'
  const core = catalogFixture(protocol, variant, '--profile', target, '--region', region, '--warp', '1')
  try {
    await core.ready
    for (const strategy of cross ? ['fixed'] : ['baseline', 'fixed']) {
      const app = diagnostics(strategy === 'baseline' ? base : '.')
      const page = await browser.newPage()
      const at = id => page.locator('#' + id)
      try {
        await app.ready
        await page.goto('http://127.0.0.1:4179/')
        await expect(at('target')).toHaveText('ws://127.0.0.1:50011/')
        await expect(at('source')).toHaveText('Synthetic fixture')
        await at('version').selectOption(String(protocol))
        if (strategy === 'baseline') await parse(page, protocol, variant)
        const rejected = strategy === 'baseline' && variant === 'mods'
        const samples = []
        const trials = rejected || cross ? 1 : 6
        for (let i = 0; i < trials; i++) {
          const wire = core.calls, inventories = core.inventories, prompts = core.prompts
          await at('connect').click()
          if (rejected) {
            await expect(at('state')).toContainText('mismatch', { timeout: 35000 })
            assert.equal(core.inventories, inventories)
            assert.equal(core.calls - wire, 1)
            log({ protocol, variant, strategy, discovery: 'rejected' })
            break
          }
          await expect(at('state')).toHaveText('Connected · idle', { timeout: 35000 })
          const stats = JSON.parse(await at('stats').getAttribute('data-discovery'))
          assert.equal(stats.calls, 1148)
          await expect.poll(() => core.calls - wire).toBe(stats.calls)
          assert.equal(core.inventories - inventories, 1)
          assert.equal(core.prompts - prompts, 1)
          if (i) samples.push(stats.durationMs)
          if (i === trials - 1 && strategy === 'fixed' && (protocol === 2 || variant === 'mods')) {
            await hybrid(page, core, protocol, region)
          }
          await at('disconnect').click()
          await expect(at('connect')).toBeEnabled()
        }
        if (samples.length) log({ protocol, variant, strategy, discoveryMs: summary(samples), calls: 1148 })
      } finally {
        await page.close()
        await stop(app)
      }
    }
  } finally { await stop(core) }
}

try {
  log({ node: process.version, browser: browser.version() })
  for (const protocol of [2,3]) {
    await measure(protocol, 'large')
    if (protocol === 3) await measure(protocol, 'mods')
    await measure(protocol, protocol === 2 ? 'large' : 'mods', 'legacy')
  }
} finally { await browser.close() }
