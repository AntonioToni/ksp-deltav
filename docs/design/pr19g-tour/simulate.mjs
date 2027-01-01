import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { chromium } from 'playwright'
import { createWelcome, launchGate, markerKey } from './eligibility.mjs'

const key = markerKey()
const denied = () => { throw new Error('Denied') }
function fixture() {
  const calls = []
  function store(name) {
    const values = new Map()
    return () => ({
      getItem(k) {
        calls.push([name, 'read', k])
        return values.get(k) ?? null
      },
      setItem(k, value) {
        calls.push([name, 'write', k, value])
        values.set(k, value)
      },
    })
  }
  const options = {
    storage: store('durable'), session: store('session'), locks: null,
    show: async () => { calls.push(['visible', 1]); return true },
  }
  return { calls, options, writes: () => calls.filter(c => c[1] === 'write') }
}

test('first ordinary launch never consults a previous version, cookies or plans', async () => {
  const { calls, options, writes } = fixture()
  assert.equal(await createWelcome()(options), 'shown')
  assert.deepEqual(calls, [
    ['durable', 'read', key], ['session', 'read', key], ['visible', 1], ['durable', 'write', key, '1'],
  ])
  // New document after refresh, patch update, or normal changes to plans.
  assert.equal(await createWelcome()(options), 'suppressed')
  assert.equal(await createWelcome()({ ...options, scope: 'different-deployment' }), 'shown')
  assert.deepEqual(writes().map(c => c[2]), [key, markerKey('different-deployment')])
})

test('the first URL or a startup blocker vetoes the launch before storage access', async () => {
  const { calls, options } = fixture()
  const welcome = createWelcome()
  for (const route of ['/network-deployment', '/timeline', '/signals', '/bodies', '/commnet',
    '/#plan=opaque', '/#body=duna', '/?intent=other', '/unknown']) {
    assert.equal(await welcome({ ...options, route }), 'deferred')
  }
  assert.equal(await welcome({ ...options, blocked: true }), 'deferred')
  assert.equal(await welcome({ ...options, canShow: () => false }), 'deferred')
  assert.deepEqual(calls, [])
  assert.equal(await createWelcome()({ ...options, route: '/index.html' }), 'shown')
})

test('new and restored working plans wait for the same shell and both start on step one', async () => {
  for (const working of ['ready', 'saved']) {
    const gate = launchGate()
    const { options, calls } = fixture()
    const state = { route: '/', working }
    assert.equal(gate({ ...state, working: 'loading' }), 'waiting')
    assert.equal(gate(state), 'waiting')
    assert.equal(gate({ ...state, mounted: true }), 'eligible')
    assert.equal(await createWelcome()(options), 'shown')
    assert.deepEqual(calls.filter(c => c[0] === 'visible'), [['visible', 1]])
  }
})

test('interrupted launches stay deferred through dismissal, navigation and bfcache', () => {
  const ordinary = { route: '/', working: 'ready', mounted: true }
  for (const state of [
    { route: '/#plan=opaque', working: 'loading' }, { route: '/commnet' }, { route: '/timeline' },
    ...['warning', 'conflict', 'recovery', 'pending'].map(working => ({ working })),
    ...['incoming', 'unsaved', 'replacing', 'migrating', 'warning', 'overlay', 'interacted',
      'hidden', 'pagehide', 'restored', 'error'].map(k => ({ [k]: true })),
  ]) {
    const gate = launchGate()
    assert.equal(gate({ ...ordinary, ...state }), 'deferred')
    assert.equal(gate(ordinary), 'deferred')
    assert.equal(launchGate()(ordinary), 'eligible')
  }
})

test('delayed readiness and competing launches recheck ownership under the lock', async () => {
  const { options, calls, writes } = fixture()
  let allowed = true
  const locks = { request: async (_, enter) => { allowed = false; return enter() } }
  assert.equal(await createWelcome()({ ...options, locks, canShow: () => allowed }), 'deferred')
  assert.deepEqual(calls, [])
  const stale = { request: async (_, enter) => { options.storage().setItem(key, '1'); return enter() } }
  assert.equal(await createWelcome()({ ...options, locks: stale }), 'suppressed')
  assert.equal(writes().length, 1)
  assert.equal(calls.some(c => c[0] === 'visible'), false)
})

test('only visible mounts count, including double effects and interrupted mounts', async () => {
  const { options, writes } = fixture()
  const welcome = createWelcome()
  assert.equal(await welcome({ ...options, show: denied }), 'failed')
  assert.equal(await welcome({ ...options, show: async () => false }), 'failed')
  assert.equal(await welcome({ ...options, locks: { request: denied } }), 'failed')
  assert.deepEqual(writes(), [])
  const visible = Promise.withResolvers()
  const started = Promise.withResolvers()
  const first = welcome({ ...options, show: () => { started.resolve(); return visible.promise } })
  await started.promise
  const second = welcome(options)
  assert.deepEqual(writes(), [])
  visible.resolve(true)
  assert.deepEqual(await Promise.all([first, second]), ['shown', 'suppressed'])
  assert.equal(writes().length, 1)
})

test('read denial, quota, private sessions and total storage failure', async () => {
  for (const storage of [denied, () => ({ getItem: () => null, setItem: denied })]) {
    const { options, writes } = fixture()
    assert.equal(await createWelcome()({ ...options, storage }), 'shown')
    assert.equal(await createWelcome()({ ...options, storage }), 'suppressed')
    assert.deepEqual(writes(), [['session', 'write', key, '1']])
  }
  const { options, calls } = fixture()
  const welcome = createWelcome()
  assert.equal(await welcome({ ...options, storage: denied, session: denied }), 'deferred')
  assert.deepEqual(calls, [])
  const full = () => ({ getItem: () => null, setItem: denied })
  const exhausted = { ...options, session: full, storage: full }
  assert.equal(await welcome(exhausted), 'shown')
  assert.equal(await welcome(exhausted), 'suppressed')
  // An entirely new document can't know that both writes failed.
  assert.equal(await createWelcome()(exhausted), 'shown')
})

test('replay neither consumes eligibility nor resets it', async () => {
  const { options, calls, writes } = fixture()
  const welcome = createWelcome()
  const replay = { ...options, route: '/signals', manual: true }
  assert.equal(await welcome(replay), 'manual')
  assert.deepEqual(calls, [['visible', 1]])
  assert.equal(await welcome(options), 'shown')
  assert.equal(await welcome(replay), 'manual')
  assert.equal(await createWelcome()(options), 'suppressed')
  assert.deepEqual(writes(), [['durable', 'write', key, '1']])
})

test('without locks simultaneous documents can both open, later visits still suppress', async () => {
  const { options, writes } = fixture()
  assert.deepEqual(await Promise.all([createWelcome()(options), createWelcome()(options)]), ['shown', 'shown'])
  assert.deepEqual(writes().map(c => c.slice(2)), [[key, '1'], [key, '1']])
  assert.equal(await createWelcome()(options), 'suppressed')
})

test('two actual tabs serialize the first mount and refresh suppresses it', async () => {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
  const browser = await chromium.launch({ executablePath })
  const context = await browser.newContext()
  try {
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true })
    const script = readFileSync(new URL('./eligibility.mjs', import.meta.url))
    // Fresh Chromium context. All requests fulfilled from memory.
    await context.route('**/*', route => route.fulfill(route.request().url().endsWith('/eligibility.mjs')
      ? { contentType: 'text/javascript', body: script }
      : { contentType: 'text/html', body: '<!doctype html><title>Study</title><dialog>Step 1</dialog>' }))
    const tabs = await Promise.all([context.newPage(), context.newPage()])
    await Promise.all(tabs.map(tab => tab.goto('http://127.0.0.1/')))
    const open = page => page.evaluate(async () => {
      const { welcome } = await import('/eligibility.mjs')
      if (!navigator.locks) throw new Error('No Web Locks')
      return welcome({ show: async () => {
        const dialog = document.querySelector('dialog')
        dialog.showModal()
        return dialog.matches(':modal') && dialog.getBoundingClientRect().width > 0
      } })
    })
    assert.deepEqual((await Promise.all(tabs.map(open))).sort(), ['shown', 'suppressed'])
    const shown = await Promise.all(tabs.map(t => t.locator('dialog').isVisible()))
    assert.equal(shown.filter(Boolean).length, 1)
    const winner = tabs[shown.indexOf(true)]
    assert.deepEqual(await winner.evaluate(() => Object.entries(localStorage)), [[key, '1']])
    await winner.reload()
    assert.equal(await open(winner), 'suppressed')
    await context.tracing.stop()
  } catch (error) {
    await context.tracing.stop({ path: `${process.env.TMPDIR ?? '/tmp'}/pr19g-tabs-${process.pid}.zip` })
    throw error
  } finally {
    await browser.close()
  }
})
