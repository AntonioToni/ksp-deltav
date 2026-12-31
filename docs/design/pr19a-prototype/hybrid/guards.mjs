// Requires the local hybrid build at 4320. Each case uses a fresh browser context.
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ?? '/usr/bin/chromium' })
let failures = 0
async function probe(path, action) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => { if (!r.url().startsWith('http://127.0.0.1:4320/')) errors.push('Unexpected request') })
  const button = name => page.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const modal = page.locator('.study')
  const state = () => page.evaluate(() => JSON.stringify(window.study.read(), (_, v) => v instanceof Map ? [...v] : v))
  try {
    await page.goto('http://127.0.0.1:4320' + path)
    await page.waitForFunction(() => window.study?.read)
    const before = await state()
    await action({ page, button, click, modal, state })
    if (!path.includes('undated')) assert.equal(await state(), before)
    assert.deepEqual(await page.evaluate(async () => [localStorage.length,sessionStorage.length,(await indexedDB.databases()).length]), [0,0,0])
    assert.deepEqual(errors, [])
    console.log('PASS', path)
  } catch (e) {
    failures++
    console.error('FAIL', path, e.message.slice(0,600), errors, (await page.locator('body').innerText()).slice(-250))
  } finally { await page.close() }
}

try {
  await probe('/signals', async ({ page, button, click, modal }) => {
    const map = page.getByTestId('signal-orbit-map')
    const add = button('Add to Timeline')
    await expect(map).toBeVisible()
    await map.scrollIntoViewIfNeeded()
    const { x, y } = await map.evaluate(svg => {
      const r = svg.getBoundingClientRect()
      return { x:r.left + r.width / 2 + 54, y:r.top + r.height / 2 - 56 }
    })
    await page.mouse.click(x,y,{ button:'right' })
    await expect(page.getByRole('dialog',{ name:'Proposed relay' })).toBeVisible()
    await expect(modal).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(map).toBeFocused()
    await click('Place orbital relay')
    const radius = page.getByRole('textbox',{ name:'Orbital radius (Gm)' })
    await radius.fill('23.45')
    await expect(add).toBeDisabled()
    await expect(radius).toHaveValue('23.45')
    await button('Cancel').first().click()
    await expect(add).toBeEnabled()
    await add.click()
    await expect(modal.getByLabel('Signals',{exact:true})).toBeChecked()
    await click('Cancel')
    await expect(add).toBeFocused()
  })

  await probe('/timeline?empty', async ({ page, click, modal }) => {
    await page.locator('.campaign').click()
    await click('Manage missions & order')
    await click('1 · Untitled flight')
    await page.getByRole('dialog').getByRole('button',{name:'Attached plans'}).click()
    await expect(modal).toContainText('0 events')
    await expect(page.locator('[role=dialog], dialog[open]')).toHaveCount(1)
    await expect(modal.locator('option:checked')).toHaveText('First flight › Untitled flight')
    await click('Done')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  await probe('/timeline', async ({ page, click, modal }) => {
    await click('Add event')
    const title = page.getByLabel('Event title')
    await title.fill('Unfinished correction')
    await click('Attached plans')
    await expect(modal).toHaveCount(0)
    await expect(title).toHaveValue('Unfinished correction')
    const prompts = []
    page.on('dialog', async d => { prompts.push(d.type()); await d.dismiss() })
    await page.getByRole('link',{ name:'Mission',exact:true }).click()
    assert.deepEqual(prompts,['confirm'])
    await expect(title).toHaveValue('Unfinished correction')
    assert.equal(new URL(page.url()).pathname,'/timeline')
  })

  await probe('/?none', async ({page,click,modal,state})=>{
    const before = await state()
    await page.setViewportSize({width:390,height:844})
    await click('Show breakdown')
    await click('Add to Timeline')
    await modal.getByLabel('Campaign and mission').selectOption('new')
    const field = modal.getByLabel('New mission',{exact:true})
    await field.fill('Duna return')
    // Emulate only the visual height changing, without resizing the layout viewport.
    await page.evaluate(()=>{
      Object.defineProperty(visualViewport,'height',{value:380,configurable:true})
      visualViewport.dispatchEvent(new Event('resize'))
    })
    await expect.poll(async()=>modal.evaluate(el=>el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(380)
    const visible = locator=>locator.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.top >= 0 && r.bottom<=380 && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    })
    expect(await visible(field)).toBe(true)
    expect(await visible(modal.locator('footer button').first())).toBe(true)
    await click('Cancel')
    await expect(modal).toHaveCount(0)
    assert.equal(await state(),before)
  })

  for (const flag of ['playing','proposal','undated']) {
    await probe('/timeline?' + flag, async ({ page, click, modal, state }) => {
      const undated = flag === 'undated'
      if (undated) {
        await click('Attached plans')
        await click('Add plan')
        await modal.getByLabel('Mission route',{exact:true}).check()
        await modal.getByLabel('Signals',{exact:true}).check()
        await modal.getByLabel(/10 unscheduled maneuvers/).check()
        await click('Add plan & checklist')
        await click('Done')
        await page.locator('[data-mode=Checklist]').click()
      }
      const event = undated ? page.locator('[data-event]').first() : page.locator('[data-event]').filter({hasText:'Antenna check'})
      await event.click()
      const before = await state()
      await click('Inspect Signals')
      await expect(modal).toContainText(undated ? /unscheduled/i : /Pause playback|pending relay/i)
      await expect(modal.getByTestId('signal-orbit-map')).toHaveCount(0)
      await click('Return to Timeline')
      await expect(modal).toHaveCount(0)
      await expect(event).toHaveAttribute('aria-pressed','true')
      assert.equal(await state(),before)
    })
  }
} finally { await browser.close() }
if (failures) process.exitCode = 1
