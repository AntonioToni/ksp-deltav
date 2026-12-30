// Run with Node 24 and the existing Playwright Chromium. Serve only local fixtures in memory.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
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
      assert(document.includes("img-src data:;") && document.includes("script-src 'sha256-"))
      await page.setContent(document)
      await expect(page.locator('script')).toHaveCount(1)
      await expect(page.getByRole('alert')).toBeVisible()
      await expect(page.locator('img[src]')).toHaveCount(0)
      await page.close()
    }
    assert.deepEqual(errors, [])
  })

  test(viewer + ' requires one unambiguous inline viewer script', () => {
    const slot = 'const pngs = null'
    for (const extra of ['<ScRiPt></sCrIpT>', '<SCRIPT></SCRIPT>', '<script></script>',
      '<script type="module"></script>', '<script src="unused.js"></script>']) {
      assert.throws(() => portableHtml(html.replace('</body>', extra + '</body>'), {}), /script/i, extra)
    }
    for (const tag of ['<script src="unused.js">', '<script type="module">', '<script defer>']) {
      assert.throws(() => portableHtml(html.replace('<script>', tag), {}), /script/i, tag)
    }
    const noScript = html.slice(0, html.indexOf('<script>')) + '</body></html>'
    const truncated = html.slice(0, html.indexOf('</script>'))
    for (const bad of [noScript, truncated,
      html.replace('<body>', '<body onload="">'), html.replace(slot, 'const pngs = nullable'),
      html.replace(slot, '').replace('</main>', slot + '</main>'),
      html.replace(slot, ''), html.replace(slot, slot + '\n    ' + slot)]) {
      assert.throws(() => portableHtml(bad, {}), /script|payload/i)
    }
  })

  test(viewer + ' fails closed on a missing, duplicated or changed policy', () => {
    const meta = html.split('\n').find(line => line.includes('http-equiv="Content-Security-Policy"'))
    assert(meta)
    for (const bad of [html.replace(meta, ''), html.replace(meta, meta + meta),
      html.replace("img-src 'self' file:", 'img-src invalid'),
      html.replace("script-src 'unsafe-inline'", 'script-src invalid'),
      html.replace('base-uri', 'unexpected')]) {
      assert.throws(() => portableHtml(bad, {}), /policy/i)
    }
  })

  test(viewer + ' pins the exact browser script across tag case, Unicode and line endings', async t => {
    const context = await browser.newContext({ offline: true })
    t.after(() => context.close())
    const errors = []
    context.on('request', request => errors.push(request.url()))
    const source = html.replaceAll('\r\n', '\n').replace('const scenarios', '// Kerbin → Mün 🌒\n    const scenarios')
    const manifest = { sample: '</ScRiPt> & < > $&' }
    const expected = portableHtml(source, manifest)
    for (const [open, close, eol] of [['<script>', '</script>', '\n'], ['<SCRIPT>', '</SCRIPT>', '\r\n'],
      ['<ScRiPt>', '</sCrIpT>', '\r']]) {
      const fixture = source.replace('<script>', open).replace('</script>', close).replaceAll('\n', eol)
      const document = portableHtml(fixture, manifest)
      const page = await context.newPage()
      page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
      page.on('pageerror', e => errors.push(e.message))
      await page.setContent(document)
      await expect(page.getByRole('alert')).toBeVisible() // Script ran with the intentionally empty inventory.
      const script = page.locator('script')
      await expect(script).toHaveCount(1)
      const text = await script.textContent()
      assert(text.includes('Kerbin → Mün 🌒'))
      assert.deepEqual(await page.evaluate(() => pngs), manifest)
      assert(!text.includes('\r'))
      const hash = createHash('sha256').update(text, 'utf8').digest('base64')
      const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')
      assert.equal(policy, "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-" +
        hash + "'; base-uri 'none'; form-action 'none'")
      assert(expected.includes(hash))
      await page.close()
    }
    assert.deepEqual(errors, [])

    // A one-character change must prevent execution, even if it only alters a comment.
    const tampered = await context.newPage()
    const blocked = tampered.waitForEvent('console', m => m.type() === 'error' && m.text().includes('script-src'))
    await tampered.setContent(expected.replace('Mün', 'Mun'))
    await blocked
    await expect(tampered.getByRole('alert')).toHaveCount(0)
    assert.deepEqual(errors, [])
  })
}
