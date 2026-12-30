// Run with Node 24 and the existing Playwright Chromium. Serve only local fixtures in memory.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { after, before, test } from 'node:test'
import { chromium, expect } from '@playwright/test'
import { buildViewer, encodeCapture, portableHtml } from './build-images.mjs'

let browser
before(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM }) })
after(async () => { await browser?.close() })

test('rejects unknown galleries, non-PNG bytes, truncated captures and wrong dimensions', async () => {
  await assert.rejects(buildViewer('constructor', 'unused.html'), /Unknown viewer/)
  const png = await readFile(new URL('../../assets/context-menu-review/cursor/mission-cursor.png', import.meta.url))
  assert.throws(() => encodeCapture(Buffer.from('not a PNG'), 'mission'))
  assert.throws(() => encodeCapture(png.subarray(0, -1), 'mission'))
  assert.throws(() => encodeCapture(png, 'laptop-mission'))
  assert.deepEqual(Buffer.from(encodeCapture(png, 'mission'), 'base64'), png)
})

for (const [viewer, folder, attribute, ids, variants] of [
  ['viewer', 'refinement', 'design', ['mission-desktop', 'mission-laptop', 'mission-phone',
    'signals-desktop', 'signals-laptop', 'signals-phone', 'signals-system'], ['a', 'b', 'bplus']],
  ['cursor-viewer', 'cursor', 'placement', ['mission', 'path', 'system',
    'laptop-mission', 'laptop-path', 'laptop-system'], ['original', 'cursor']],
]) {
  const entry = 'http://127.0.0.1/docs/design/pr18c-prototype/' + viewer + '.html'
  const root = '../../assets/context-menu-review/' + folder + '/'
  const html = readFileSync(new URL(viewer + '.html', import.meta.url), 'utf8')
  const files = new Map()
  for (const id of ids) for (const variant of variants) {
    const path = root + id + '-' + variant + '.png'
    files.set(new URL(path, entry).href, new URL(path, import.meta.url))
  }

  test(viewer + ' loads only known relative PNGs and recovers after invalid selections or missing data', async t => {
    const page = await browser.newPage({ offline: true })
    t.after(() => page.close())
    const errors = []
    const loaded = new Set()
    const missing = new URL(root + ids[0] + '-' + variants[0] + '.png', entry).href
    let delivered = false
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.route('**/*', async route => {
      const url = route.request().url()
      if (url === entry) return route.fulfill({ contentType: 'text/html', body: html })
      if (!files.has(url)) {
        errors.push(url)
        return route.abort()
      }
      // Fail the first read, before Chromium has any decoded copy to reuse.
      if (url === missing && !delivered) {
        delivered = true
        return route.fulfill({ contentType: 'image/png', body: Buffer.alloc(0) })
      }
      loaded.add(url)
      return route.fulfill({ contentType: 'image/png', body: await readFile(files.get(url)) })
    })
    await page.goto(entry)
    const scenario = page.getByRole('combobox')
    const warning = page.getByRole('alert')
    assert(delivered)
    await expect(page.locator('img[src]')).toHaveCount(variants.length)
    await expect(warning).toBeVisible()
    await scenario.selectOption(ids[1])
    await expect(warning).toHaveCount(0)
    for (const id of ids) {
      await scenario.selectOption(id)
      const names = await page.locator('img').evaluateAll(async images => {
        await Promise.all(images.map(image => image.decode()))
        return images.map(image => image.src)
      })
      assert.deepEqual(names, variants.map(v => new URL(root + id + '-' + v + '.png', entry).href))
      await expect(warning).toHaveCount(0)
    }
    assert.deepEqual(loaded, new Set(files.keys()))
    await scenario.evaluate(el => el.add(new Option('Unknown', '../other')))
    await scenario.selectOption('../other')
    await expect(warning).toBeVisible()
    await expect(page.locator('img[src]')).toHaveCount(0)
    await scenario.selectOption(ids[1])
    await expect(warning).toHaveCount(0)
    const figure = page.locator('figure').first()
    await figure.evaluate((el, key) => { el.dataset[key] = 'constructor' }, attribute)
    await scenario.selectOption(ids[0])
    await expect(warning).toBeVisible()
    await expect(page.locator('img[src]')).toHaveCount(0)
    await figure.evaluate((el, [key, value]) => { el.dataset[key] = value }, [attribute, variants[0]])
    await scenario.selectOption(ids[2])
    await page.locator('img').first().evaluate(img => img.decode())
    await expect(warning).toHaveCount(0)
    assert.deepEqual(errors, [])
  })

  test(viewer + ' rejects missing or invalid offline entries without fallback requests', async t => {
    const name = ids[0] + '-' + variants[0] + '.png'
    const png = await readFile(new URL(root + name, import.meta.url))
    const row = Object.fromEntries(variants.map(v => [ids[0] + '-' + v + '.png', png.toString('base64')]))
    const errors = []
    const context = await browser.newContext({ offline: true })
    t.after(() => context.close())
    context.on('request', request => errors.push(request.url()))
    for (const value of [undefined, null, {}, 'https://example.invalid/', 'data:image/svg+xml;base64,AAAA',
      'AAAA', 'iVBORw0KGgo!</script>']) {
      const page = await context.newPage()
      page.on('pageerror', e => errors.push(e.message))
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
      const document = portableHtml(html, { ...row, [name]: value })
      assert.equal(document.split('</script>').length, 2)
      assert(document.includes("img-src data:;") && document.includes("script-src 'sha256-"))
      await page.setContent(document)
      await expect(page.getByRole('alert')).toBeVisible()
      await expect(page.locator('img[src]')).toHaveCount(0)
      await page.close()
    }
    assert.deepEqual(errors, [])
  })
}
