// Bundle the fixed review set with PR 18C's checked template and script hash.
// The bundle is a download. Keep it outside the repository and dist.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { portableHtml } from '../pr18c-prototype/build-images.mjs'

const output = process.argv[2]
assert(output?.endsWith('.html'), 'Provide a new .html path outside the repository')
const gallery = new URL('../../assets/pr19g/', import.meta.url)
const captures = Object.create(null)
const variants = ['a', 'b', 'c']
const steps = [1, 2, 3, 4, 5]
const sizes = { desktop: [1440, 900], phone: [390, 844] }
for (const size of Object.keys(sizes)) {
  for (const scene of [...variants.flatMap(v => steps.map(n => v + '-' + n)), 'news', 'h-3', 'h-4']) {
    const id = size + '-' + scene
    const bytes = await readFile(new URL(id + '.webp', gallery))
    assert.equal(bytes.toString('latin1', 0, 4), 'RIFF', id)
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, id)
    assert.equal(bytes.toString('latin1', 8, 12), 'WEBP', id)
    captures[id] = bytes.toString('base64')
  }
}

const template = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Welcome tour · KSP Mission Planner · Design review</title>
  <style>
    * { box-sizing: border-box }
    :root { color-scheme: dark; --line: #40536b; --panel: #151f30; --accent: #92cdff }
    body {
      margin: 0; height: 100vh; height: 100dvh; display: flex; flex-direction: column;
      background: #090f19; color: #eef4fe; font: .9375rem/1.35 system-ui, sans-serif;
    }
    header, footer, [role=group], label {
      display: flex; align-items: center; justify-content: center; flex-wrap: wrap;
    }
    header, footer { padding: .65rem; gap: .6rem; background: var(--panel); border-block: 1px solid #25354b }
    h1 { margin: 0 1rem 0 0; font-size: 1.15rem }
    [role=group], button, select {
      background: #0e1624; border: 1px solid var(--line); border-radius: .65rem;
      font: inherit; color: inherit; font-weight: 600; max-width: 100%;
    }
    button, select, label { min-width: 44px; min-height: 44px; padding: 0 .8rem; cursor: pointer }
    label { position: relative; border-radius: .55rem; flex: auto }
    input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer }
    button:enabled:hover, label:hover { background: #213c58 }
    label:has(:checked), button[aria-pressed=true] { background: var(--accent); color: #0c2036 }
    label:has(:focus-visible), :focus-visible { outline: 3px solid #ffdc96; outline-offset: 3px }
    button:disabled { opacity: .48; cursor: default }
    main { flex: 1; min-height: 15rem; display: flex; gap: .75rem; padding: .75rem }
    figure { flex: 1; display: flex; flex-direction: column; min-width: 0; margin: 0 }
    figcaption { text-align: center; margin-bottom: .6rem; color: var(--accent); font-weight: 600 }
    section { flex: 1; min-height: 0; overflow: auto; display: flex }
    img { flex: none; margin: auto; max-width: 100%; max-height: 100%; width: auto; height: auto }
    .actual img { max-width: none; max-height: none }
    [hidden] { display: none }
    @media (min-width: 52rem) {
      .compare:not(.actual):not(.phone) figure { margin: auto 0; height: min(100%, 20vw + 2rem) }
    }
    @media (max-width: 52rem) {
      body { font-size: .875rem }
      header, footer { padding: .4rem; gap: .4rem }
      h1 { margin: 0; font-size: 1rem }
      main { padding: .4rem }
      main.compare { flex-direction: column; overflow: auto; gap: 1.75rem; scroll-snap-type: y proximity }
      .compare figure { flex: none; scroll-snap-align: start }
      .compare section { flex: none; height: max(12rem, 100dvh - 14rem) }
      .compare:not(.actual):not(.phone) section { height: 62vw }
      button, select, label { padding: 0 .55rem }
    }
    @media (max-width: 33rem) {
      h1 { display: none }
      [role=group] { flex: 1 1 auto }
      [role=group]:first-of-type { width: 100% }
      select { flex: 1 }
    }
  </style>
</head>
<body>
  <header>
    <h1>Welcome tour</h1>
    <div role="group" aria-label="Design">
      <label><input type="radio" name="design" value="a">A</label>
      <label><input type="radio" name="design" value="b">B</label>
      <label><input type="radio" name="design" value="c" checked>C</label>
      <label><input type="radio" name="design" value="h">Hybrid</label>
      <label><input type="radio" name="design" value="all">Compare</label>
    </div>
    <div role="group" aria-label="Screen">
      <label><input type="radio" name="screen" value="desktop" checked>Desktop</label>
      <label><input type="radio" name="screen" value="phone">Phone</label>
    </div>
    <button id="scale" aria-pressed="false" aria-label="Full size">1:1</button>
    <button id="news" aria-pressed="false">What’s new</button>
  </header>
  <!-- Stock portraits from the planner. Credits to KSP Wiki contributors and Feinbube’s Delta-V Planner. Individual reuse terms unconfirmed. See docs/ARTWORK.md in AntonioToni/ksp-deltav. -->
  <noscript>Enable JavaScript to compare the offline captures.</noscript>
  <main>
    <figure><figcaption>A · Showcase</figcaption><section aria-label="Showcase"><img alt=""></section></figure>
    <figure><figcaption>B · Close-ups</figcaption><section aria-label="Close-ups"><img alt=""></section></figure>
    <figure><figcaption>C · One mission</figcaption><section aria-label="One mission"><img alt=""></section></figure>
    <figure><figcaption>Hybrid · Recommended</figcaption><section aria-label="Hybrid"><img alt=""></section></figure>
    <figure><figcaption>What’s new · All designs</figcaption><section aria-label="What’s new"><img alt=""></section></figure>
  </main>
  <footer>
    <button id="back">Back</button>
    <select aria-label="Tour step">
      <option value="1">1 · Welcome</option>
      <option value="2">2 · Route</option>
      <option value="3">3 · Signals</option>
      <option value="4">4 · Timeline</option>
      <option value="5">5 · Start</option>
    </select>
    <button id="next">Next</button>
  </footer>
  <script>
    const pngs = null
    const stage = document.querySelector('main')
    const panes = [...stage.querySelectorAll('section')]
    const step = document.querySelector('select')
    const news = document.querySelector('#news')
    const scale = document.querySelector('#scale')
    const back = document.querySelector('#back')
    const next = document.querySelector('#next')
    const phone = document.querySelector('[value=phone]')
    phone.checked = matchMedia('(max-width: 52rem)').matches
    function render() {
      const current = panes.find(pane => !pane.parentElement.hidden)
      const x = current.scrollLeft
      const y = current.scrollTop
      const design = document.querySelector('[name=design]:checked').value
      const screen = document.querySelector('[name=screen]:checked').value
      const changes = news.ariaPressed === 'true'
      const compare = !changes && design === 'all'
      const actual = scale.ariaPressed === 'true'
      stage.classList.toggle('compare', compare)
      stage.classList.toggle('actual', actual)
      stage.classList.toggle('phone', phone.checked)
      back.disabled = step.value === '1'
      next.disabled = step.value === '5'
      document.querySelector('footer').hidden = changes
      news.textContent = changes ? 'Back to tour' : 'What’s new'
      panes.forEach((pane, i) => {
        const key = ['a', 'b', 'c', 'h', 'news'][i]
        const figure = pane.parentElement
        figure.hidden = changes ? key !== 'news' : compare ? i >= 3 : key !== design
        if (figure.hidden) return
        const asset = key === 'h' ? ['c','c','h','h','b'][step.selectedIndex] : key
        const id = screen + '-' + asset + (changes ? '' : '-' + step.value)
        const img = pane.querySelector('img')
        img.src = 'data:image/webp;base64,' + pngs[id]
        img.alt = figure.querySelector('figcaption').textContent + ' · ' + screen +
          (changes ? '' : ' · ' + step.selectedOptions[0].text)
        pane.tabIndex = actual ? 0 : -1
        pane.scrollTo(actual ? x : 0, actual ? y : 0)
      })
    }
    for (const toggle of [scale, news]) toggle.onclick = () => {
      toggle.ariaPressed = String(toggle.ariaPressed !== 'true')
      render()
    }
    back.onclick = () => { step.selectedIndex--; render() }
    next.onclick = () => { step.selectedIndex++; render() }
    document.onchange = render
    render()
  </script>
</body>
</html>`
await writeFile(output, portableHtml(template, captures), { flag: 'wx' })

// Exercise the actual file offline, including decoding and checking every WebP.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  for (const [width, height] of [...Object.values(sizes), [320, 568]]) {
    const phone = width < 500
    const page = await browser.newPage({ viewport: { width, height }, offline: true, isMobile: phone, hasTouch: phone })
    const errors = []
    const url = pathToFileURL(output).href
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('request', r => { if (r.url() !== url && !r.url().startsWith('data:')) errors.push(r.url()) })
    // Managed Chromium can prohibit file navigation. Exercise the same offline bytes in about:blank.
    if (process.argv.includes('--memory')) await page.setContent(await readFile(output, 'utf8'))
    else await page.goto(url)
    const images = page.locator('img:visible')
    const press = selector => phone ? page.locator(selector).tap() : page.locator(selector).click()
    const screen = phone ? 'phone' : 'desktop'
    const verify = async (scene, i = 0) => {
      const id = screen + '-' + scene
      const dimensions = await images.nth(i).evaluate(async (img, bytes) => {
        await img.decode()
        return [img.naturalWidth, img.naturalHeight, img.src === 'data:image/webp;base64,' + bytes, !!img.alt]
      }, captures[id])
      assert.deepEqual(dimensions, [...sizes[screen], true, true], id)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await expect(images).toHaveCount(1)
    await verify('c-1')
    await press('[value=all]')
    for (const n of steps) {
      if (n > 1) await press('#next')
      await expect(images).toHaveCount(3)
      for (const [i, v] of variants.entries()) await verify(v + '-' + n, i)
      if (!phone) {
        const boxes = await Promise.all((await images.all()).map(img => img.boundingBox()))
        assert(boxes.slice(1).every((b, i) => boxes[i].x + boxes[i].width <= b.x && b.y === boxes[i].y))
      }
    }
    await press('#back')
    await press('[value=a]')
    await press('#news')
    await verify('news')
    await press('#news')
    await verify('a-4')
    await press('[value=h]')
    await verify('h-4')
    await press('#back')
    await verify('h-3')
    await press('#next')
    await press('[value=b]')
    await verify('b-4')
    await press('#scale')
    const { width: w, height: h } = await images.boundingBox()
    assert.deepEqual([w, h], sizes[screen])
    await press(phone ? '[value=desktop]' : '[value=phone]')
    await expect(images).toHaveAttribute('alt', new RegExp(phone ? 'desktop' : 'phone'))
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Offline comparison passed', width, height)
  }
} finally {
  await browser.close()
}
