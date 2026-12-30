// Run with the standalone file from build-viewer.mjs. No server or planner build required.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

assert(process.argv[2], 'Usage: node check-viewer.mjs /tmp/PR18C.html')
const portable = pathToFileURL(process.argv[2])
const source = new URL('viewer.html', import.meta.url)
const assets = new URL('../../assets/context-menu-review/refinement/', source)
const scenarios = ['mission-desktop', 'signals-desktop', 'signals-system', 'mission-phone',
  'signals-phone', 'mission-laptop', 'signals-laptop']
const variants = ['a', 'b', 'bplus']
// An offline runner may forbid file: navigation. Fulfil only these local fixtures,
// and render the standalone document itself with no origin or server.
const memory = process.argv.includes('--memory')
const relative = new URL('http://127.0.0.1/docs/design/pr18c-prototype/viewer.html')
const folder = new URL('../../assets/context-menu-review/refinement/',relative)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM })

async function check(file, phone) {
  const viewport = phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const page = await browser.newPage({ viewport, hasTouch: phone, isMobile: phone, offline: true })
  const errors = []
  const entry = memory && file === source ? relative : file
  const images = memory ? folder : assets
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', request => {
    const url = request.url()
    if (url === entry.href || url.startsWith('data:')) return
    if (file === source && url.startsWith(images.href)) return
    errors.push(url)
  })
  if (memory && file === source) {
    await page.route(entry.href, async route=>route.fulfill({ contentType:'text/html', body:await readFile(source) }))
    await page.route(folder.href+'*', async route=>{
      const name=route.request().url().slice(folder.href.length)
      assert(scenarios.some(id=>variants.some(v=>name===id+'-'+v+'.png')))
      await route.fulfill({contentType:'image/png',body:await readFile(new URL(name,assets))})
    })
  }
  if (memory && file === portable) await page.setContent(await readFile(file,'utf8'))
  else await page.goto(entry.href)
  const scenario = page.getByRole('combobox', { name: 'Scenario' })
  const stage = page.getByRole('region', { name: 'Screenshots' })
  const visible = stage.locator('img:visible')
  const radio = value => page.locator('input[value="' + value + '"]')
  const activate = value => phone ? radio(value).tap() : radio(value).click()
  const noOverflow = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert(await stage.evaluate(s => s.scrollWidth <= s.clientWidth + 1 && s.scrollHeight <= s.clientHeight + 1))
  }
  await expect(scenario).toHaveValue(phone ? 'mission-phone' : 'mission-desktop')
  await expect(radio('bplus')).toBeChecked()
  await expect(visible).toHaveCount(1)
  await noOverflow()
  await activate('all')
  for (const id of scenarios) {
    await scenario.selectOption(id)
    await expect(visible).toHaveCount(3)
    const expected = id.endsWith('phone') ? [390, 844] : id.endsWith('laptop') ? [1280, 720] : [1440, 900]
    let previous
    for (const variant of variants) {
      const image = stage.locator('[data-design="' + variant + '"] img')
      const name = id + '-' + variant + '.png'
      const png = new URL(name, assets)
      const src = file === source ? new URL(name, images).href : 'data:image/png;base64,' + (await readFile(png)).toString('base64')
      const dimensions = await image.evaluate(async (img, url) => {
        await img.decode()
        return [img.naturalWidth, img.naturalHeight, img.src === url, Boolean(img.alt)]
      }, src)
      assert.deepEqual(dimensions, [...expected, true, true], name)
      const box = await image.boundingBox()
      if (previous) assert(previous.x + previous.width <= box.x && previous.y === box.y, name)
      previous = box
    }
    await noOverflow()
  }
  await scenario.selectOption('mission-desktop')
  await activate('a')
  const fit = await visible.boundingBox()
  if (phone) await activate('b')
  else await page.keyboard.press('ArrowRight')
  await expect(radio('b')).toBeChecked()
  assert.deepEqual(await visible.boundingBox(), fit)
  await activate('actual')
  const original = await visible.boundingBox()
  assert.deepEqual([original.width, original.height], [1440, 900])
  await stage.evaluate(s => s.scrollTo(120, 80))
  const offset = await visible.boundingBox()
  assert(offset.y < original.y)
  await activate('bplus')
  assert.deepEqual(await visible.boundingBox(), offset)
  await activate('fit')
  await noOverflow()
  await expect(page.getByRole('alert')).toHaveCount(0)
  assert.deepEqual(errors, [])
  await page.close()
  console.log(file === source ? 'Relative' : 'Standalone', viewport, 'verified all 21 captures offline')
}

try {
  await check(source, false)
  await check(portable, false)
  await check(portable, true)
} finally {
  await browser.close()
}
