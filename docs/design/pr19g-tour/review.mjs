// Download only. The reviewed assets, copy and script are fixed, including for file: use.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { portableHtml } from '../pr18c-prototype/build-images.mjs'
import { sequences, story, original, changes, updates, trace, calendarTopics, calendarHints, phoneTips, actionRow } from './story.mjs'

const output = process.argv[2]
assert(output?.endsWith('.html'), 'Provide a new .html path outside the repository')
const destination = relative(resolve(import.meta.dirname, '../../..'), await realpath(dirname(output)))
assert(destination === '..' || destination.startsWith('..' + sep), 'Keep the viewer outside the repository')

const calendar = process.argv.includes('--calendar')
const recommended = calendar ? 'tb' : '6'
const labels = {
  welcome: 'Welcome', route: 'Route', comms: 'Communications', network: 'Network', signals: 'Signals',
  timeline: 'Timeline', schedule: 'Schedule', inspect: 'Inspect', finish: 'Finish',
}
if (calendar) Object.assign(labels, {
  selected: 'Timeline', overview: 'Timeline', inset: 'Timeline', connect: 'Connect plans',
})
const hybrid = ['c-1', 'c-2', 'h-3', 'h-4', 'b-5']
const images = Object.create(null)
const dimensions = {}
for (const device of ['desktop', 'phone']) {
  const phone = device === 'phone'
  const tour = [...new Set(['ta','tb','tc'].flatMap(key => sequences[key]))]
  const inventory = calendar ? [
    [sequences[6], phone ? [684, 1004] : [1600, 788]],
    [phone ? tour.filter(id => !sequences[6].includes(id)) : tour.map(id => 'wide-' + id),
      phone ? [684, 1004] : [2000, 808]],
    [['update-1', 'update-2', 'update-3', 'update-4'], phone ? [268, 168] : [444, 208]],
  ] : [
    [hybrid, phone ? [684, 852] : [1600, 760]],
    [['news'], phone ? [684, 232] : [1600, 244]],
    [Object.keys(labels), phone ? [684, 1004] : [1600, 788]],
    [['update-1', 'update-2', 'update-3'], phone ? [268, 168] : [444, 208]],
  ]
  for (const [names, size] of inventory) for (const name of names) {
    const id = device + '-' + name
    const bytes = await readFile(new URL('./art/' + id + '.webp', import.meta.url))
    assert.equal(bytes.toString('latin1', 0, 4), 'RIFF', id)
    assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, id)
    assert.equal(bytes.toString('latin1', 8, 12), 'WEBP', id)
    images[id] = bytes.toString('base64')
    dimensions[id] = size
  }
}

// The study's breakpoints apply to each preview, independently of the review toolbar.
const css = (await readFile(new URL('tour.css', import.meta.url), 'utf8'))
  .replaceAll('@media (', '@container preview (')
  .replaceAll('dvh', 'cqh').replaceAll('vw', 'cqw')
const template = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>Welcome tour · Mission Control · Offline review</title>
  <style>
    ${css}
    * {box-sizing:border-box}
    [hidden] {display:none !important}
    body {
      color-scheme:dark; margin:0; height:100vh; height:100dvh; display:flex; flex-direction:column;
      background:#080d16; color:#e7ebf3; font: .9375rem/1.35 system-ui,sans-serif;
    }
    header, #tools, header label {display:flex; align-items:center; justify-content:center; flex-wrap:wrap; gap:8px}
    header {padding:8px; background:#1b1e25; border-bottom:1px solid #3b414c; overflow:auto; flex:none; max-height:55dvh}
    h1 {font-size:1rem; margin:0 10px 0 0; color:#f6d794}
    button,select {
      min-width:44px; min-height:44px; max-width:100%; padding:0 11px; font:inherit; font-weight:550;
      color:inherit; border:1px solid #555e6d; background:#242832; border-radius:8px; cursor:pointer;
    }
    header label {min-height:44px; padding:0 4px; cursor:pointer}
    input {accent-color:#f6d794; width:18px; height:18px; margin:0}
    button:enabled:hover, select:enabled:hover {border-color:#f6d794}
    button[aria-pressed=true] {background:#f6d794; border-color:#f6d794; color:#201b11}
    :disabled {opacity:.55; cursor:default}
    :focus-visible {outline:3px solid #f6d794; outline-offset:2px}
    #options {display:none}
    main {display:flex; flex:1; min-height:0; padding:14px; gap:16px; overflow:auto}
    section {flex:1; min-width:0; display:flex; flex-direction:column}
    .name {display:flex; align-items:center; justify-content:center; font-weight:600; color:#f6d794; margin:0 0 10px}
    .jump {display:none}
    .frame {container:preview / size; flex:1; min-height:290px; display:grid; place-items:center}
    .phone .frame {width:min(390px,100%); max-height:844px; align-self:center; margin:auto}
    .tour {display:grid; grid-template-rows:auto minmax(0,1fr) auto; max-width:100%; margin:auto; font-family:Roboto,Arial,sans-serif}
    .tour svg {position:absolute; inset:0; width:100%; height:100%; pointer-events:none}
    .tour path {stroke:#fff0ad; stroke-width:3; stroke-dasharray:1; fill:none; opacity:0}
    .pair .reading {overscroll-behavior:auto}
    @container preview (max-width:599px) {
      main:not(.phone) .tour:not(.changes) figure {aspect-ratio:800/380; max-width:100%}
      main:not(.phone) .tour.refined:not(.changes) figure {aspect-ratio:800/394}
      main:not(.phone) .tour.changes figure {aspect-ratio:800/122}
    }
    @container preview (max-width:599px) and (max-height:600px) {
      .phone .tour:not(.changes) figure {max-width:max(164px,calc((100cqh - 274px) * .68))}
      .phone .tour:not(.changes) .caption {min-height:0; margin-top:8px}
      .tour .reading {padding-bottom:6px}
      .tour.refined.changes dl > div {padding-block:10px; min-height:110px}
    }
    @container preview (min-width:600px) and (max-height:660px) {
      .tour.refined.changes dl > div {padding-block:10px; min-height:116px}
      .tour.refined.changes .caption {margin:4px 0 10px}
    }
    .calendar-review main:not(.pair) {padding:0}
    @container preview (max-width:599px) {
      main:not(.phone) .tour.calendar:not(.changes) figure {aspect-ratio:1000/404; max-width:100%}
    }
    @container preview (min-width:600px) and (max-height:660px) {
      .tour.calendar.changes dl > div {min-height:110px}
      .tour.calendar.changes .reading {padding-bottom:6px}
    }
    .pixels {overflow:auto; min-height:220px; flex:1; border:1px solid #394355; background:#080f21}
    .pixels img {display:block; margin:0 auto}
    #end {margin:auto; padding:24px; text-align:center}
    #end h2 {margin-top:0}
    @media (min-width:54rem) and (max-width:76rem) {
      #tools {display:contents}
      header {font-size:.875rem; gap:6px}
      header button,header select {padding:0 6px}
    }
    @media (max-width: 54rem) {
      body {font-size:.875rem}
      header {gap:6px; justify-content:space-between; padding:6px}
      h1 {margin:0 4px; font-size:.9375rem}
      #design {flex:1; max-width:16rem}
      #options {display:block}
      #options[aria-expanded=false] + #tools {display:none}
      #tools {width:100%; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); padding:4px 0}
      button,select {padding:0 6px}
      main {padding:0; flex-direction:column}
      main.pair section {flex:none; min-height:max(490px,100dvh - 60px)}
      .name {margin:4px 8px; justify-content:space-between}
      .pair .jump {display:block}
    }
    @media (max-width: 24rem) {h1 span {display:none}}
    @media (min-width:54.01rem) and (max-width:92rem) {
      .calendar-review h1 {display:none}
      .calendar-review header, .calendar-review #tools {font-size:.875rem; gap:6px}
      .calendar-review #tools {display:contents}
      .calendar-review header button, .calendar-review header select {padding:0 6px}
    }
    @media (max-width:54rem) {
      .calendar-review #tools select {width:100%}
    }
  </style>
</head>
<body class="${calendar ? 'calendar-review' : ''}">
  <header aria-label="Review controls">
    <h1><span>Tour </span>Review</h1>
    <select id="design" aria-label="Design" title="★ Recommended"></select>
    <button id="options" aria-expanded="false" aria-controls="tools">Options ▾</button>
    <div id="tools">
      <select id="compare" aria-label="Compare with"><option value="">Compare…</option></select>
      <select id="screen" aria-label="Screen"><option value="desktop">Desktop</option><option value="phone">Phone</option></select>
      <select id="topic" aria-label="Jump to topic"></select>
      ${calendar ? `
      <select id="size" aria-label="Desktop width">
        <option value="wide">Responsive</option>
        <option value="original">858 px</option>
      </select>
      <select id="input" aria-label="Input mode">
        <option value="auto">Auto input</option>
        <option value="mouse">Mouse</option>
        <option value="touch">Touch</option>
        <option value="keyboard">Keyboard</option>
        <option value="hybrid">Hybrid</option>
      </select>
      <select id="tips" aria-label="Hints">
        <option value="all">All hints</option>
        <option value="mission">Mission hint</option>
        <option value="none">No hints</option>
      </select>` : ''}
      <button id="scale" aria-pressed="false" title="Inspect full-resolution illustrations">1:1 art</button>
      <label><input id="captions" type="checkbox" checked>Captions</label>
      ${calendar ? '' : '<label><input id="motion" type="checkbox">Motion</label>'}
      <button id="news" aria-pressed="false">What’s new</button>
      <button id="replay">Replay tour</button>
    </div>
  </header>
  <!-- Stock portraits from the planner. KSP Wiki contributors and Feinbube’s Delta-V Planner.
       Individual reuse terms unconfirmed. See docs/ARTWORK.md in AntonioToni/ksp-deltav. -->
  <noscript>Enable JavaScript to review the offline illustrations.</noscript>
  <main></main>
  <div id="end" hidden><h2>Tour closed</h2><button>Replay tour</button></div>
  <template>
    <section>
      <div class="name"><span></span><button class="jump"></button></div>
      <div class="frame">
        <article class="tour">
          <div class="tour-top">
            <span class="brand">v2.0.0 — Mission Control</span>
            <button class="skip">Skip tour</button><button class="close" aria-label="Close">×</button>
          </div>
          <div class="reading" role="region" aria-label="Tour content" tabindex="0">
            <figure>
              <img alt="" draggable="false">
              <svg aria-hidden="true"><path pathLength="1"></path></svg>
            </figure>
            <div class="caption"><h2></h2><p></p><div class="note"></div></div>
            <dl></dl>
          </div>
          <div class="sr" role="status" aria-atomic="true"></div>
          <div class="tour-bottom">
            <button class="more">What’s new</button>
            <div class="steps" role="img"></div>
            <button class="previous">Back</button>
            <button class="primary">Next</button>
          </div>
        </article>
      </div>
      <div class="pixels" role="region" aria-label="Full resolution artwork" tabindex="0" hidden></div>
    </section>
  </template>
  <script>
    const pngs = null
    ;(${review})(pngs)
  </script>
</body>
</html>`

function review({ recommended, labels, sequences, hybrid, story, original, changes, updates, trace, images, calendar }) {
  const $ = selector => document.querySelector(selector)
  const stage = $('main'), design = $('#design'), compare = $('#compare'), screen = $('#screen'), topic = $('#topic')
  const scale = $('#scale'), news = $('#news'), motion = $('#motion'), options = $('#options')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const size = $('#size'), input = $('#input'), tips = $('#tips')
  const coarse = matchMedia('(any-pointer: coarse)')
  const fine = matchMedia('(any-pointer: fine)')
  function inputMode() {
    if (input.value !== 'auto') return input.value
    const touch = coarse.matches || navigator.maxTouchPoints > 0
    return fine.matches ? touch ? 'hybrid' : 'mouse' : touch ? 'touch' : 'keyboard'
  }
  const calendarNames = { 6:'Reviewed 6', ta:'Timeline A', tb:'Timeline B', tc:'Timeline C' }
  const name = key => calendar ? calendarNames[key] : key === 'h' ? 'Original' : 'Refined ' + key
  const image = key => 'data:image/webp;base64,' + images[screen.value + '-' + key]
  let selected = 'welcome', previous = recommended
  for (const key of calendar ? Object.keys(calendarNames) : ['h', '5', '6', '7']) {
    design.add(new Option(name(key) + (key === recommended ? ' ★' : ''), key))
    compare.add(new Option('vs ' + name(key), key))
  }
  design.value = recommended
  if (matchMedia('(max-width: 599px)').matches) screen.value = 'phone'
  function preference() {
    motion.disabled = reduced.matches
    if (reduced.matches) motion.checked = false
    if (reduced.matches) document.getAnimations().forEach(a => a.cancel())
  }
  if (calendar) {
    // Reviewer override, independent of screen width. No browser or platform sniffing.
    coarse.onchange = fine.onchange = () => {
      if (input.value === 'auto' && !stage.hidden) render()
    }
    input.onchange = tips.onchange = size.onchange = () => render()
  } else {
    preference()
    reduced.onchange = preference
    motion.onchange = () => render()
  }

  // Keep the precise topic even while showing a design with a combined slide.
  function match(sequence) {
    if (sequence.includes(selected)) return selected
    // Keep the connection topic when a single Timeline picture combines both.
    if (calendar) return sequence[4]
    if (['comms','network','signals'].includes(selected)) return sequence.includes('comms') ? 'comms' : 'network'
    return sequence.includes('timeline') ? 'timeline' : 'schedule'
  }
  let detour
  function toggleNews(invoker) {
    if (news.ariaPressed === 'false') {
      detour = { invoker, offsets:panels.map(panel => panel.querySelector('.reading').scrollTop) }
      news.ariaPressed = 'true'
      render()
      invoker.closest('.tour')?.querySelector('.primary').focus({ preventScroll:true })
    } else {
      go(selected)
      panels.forEach((panel,i) => { panel.querySelector('.reading').scrollTop = detour.offsets[i] })
      if (detour.invoker.offsetWidth) detour.invoker.focus({ preventScroll:true })
      detour = null
    }
  }
  function dismiss() {
    stage.hidden = true
    $('#end').hidden = false
    $('#end button').focus()
  }
  function go(slug, effect) {
    if (!slug) return
    selected = slug
    news.ariaPressed = 'false'
    render(effect)
  }
  function replay() {
    scale.ariaPressed = 'false'
    if (options.ariaExpanded === 'true') options.click()
    go('welcome', 'open')
    $('.primary').focus()
  }
  function animate(panel, effect, key, slug) {
    if (!motion || !effect || key === 'h' || !motion.checked || reduced.matches) return
    const img = panel.querySelector('figure img')
    const source = img.src
    img.decode().then(() => {
      if (img.src !== source || !img.offsetWidth || !motion.checked) return
      if (effect === 'open' && slug === 'welcome') {
        const svg = panel.querySelector('svg')
        svg.setAttribute('viewBox', screen.value === 'phone' ? '0 0 342 502' : '0 0 800 394')
        const line = svg.querySelector('path')
        line.setAttribute('d', trace[screen.value])
        line.animate([{ strokeDashoffset:1, opacity:1 }, { offset:.8, strokeDashoffset:0, opacity:1 },
          { strokeDashoffset:0, opacity:0 }], 560)
      } else if (effect === 1 || effect === -1) {
        img.animate([{ opacity:.75, transform:'translateX(' + effect*6 + 'px)' }, { opacity:1, transform:'none' }],
          { duration:180, easing:'ease-out' })
      }
    }, () => {}) // A later step can interrupt decode.
  }
  function paint(panel, key, effect) {
    const get = selector => panel.querySelector(selector)
    const sequence = sequences[key], slug = match(sequence), step = sequence.indexOf(slug)
    const old = key === 'h', last = step === sequence.length - 1
    const candidate = calendar && key !== '6'
    const mode = candidate && inputMode()
    const phone = screen.value === 'phone'
    const changesOpen = news.ariaPressed === 'true', actual = scale.ariaPressed === 'true'
    const [title, body, alt] = old ? original[step] : story[slug]
    const count = 'Step ' + (step + 1) + ' of ' + sequence.length
    const label = name(key) + ' · ' + (changesOpen ? 'What’s new' : count)
    panel.ariaLabel = label
    get('.name span').textContent = label
    get('.name').hidden = !compare.value && !actual
    get('.frame').hidden = actual
    get('.pixels').hidden = !actual
    const tour = get('.tour')
    tour.classList.toggle('refined', !old)
    tour.classList.toggle('calendar', !!candidate)
    tour.classList.toggle('wide', !!candidate && !phone && size.value === 'wide')
    tour.classList.toggle('changes', changesOpen)
    tour.classList.toggle('blind', !changesOpen && !$('#captions').checked)
    get('h2').textContent = changesOpen ? 'What’s new in v2.0.0' : title
    get('.sr').textContent = label + (changesOpen || !$('#captions').checked ? '' : '. ' + title)
    get('p').textContent = changesOpen ? 'Switch workspaces at the top or, on a phone, along the bottom.' : body
    get('p').hidden = get('figure').hidden = changesOpen && !old
    if (!get('figure').hidden) {
      const img = get('figure img')
      const art = candidate && !phone ? 'wide-' + slug : slug
      const source = image(changesOpen ? 'news' : old ? hybrid[step] : art)
      if (img.src !== source) img.src = source
      img.alt = changesOpen ? 'The five workspace links, from Mission to Bodies.' : alt
    }
    get('.tip')?.remove()
    if (candidate && !changesOpen && (tips.value === 'all' || (tips.value === 'mission' && slug === 'route'))) {
      const hint = phone && calendar.topics.includes(slug) ? calendar.phoneTips[mode] : calendar.hints[mode][slug]
      if (hint) {
        const tip = document.createElement('div')
        tip.className = 'tip'
        tip.textContent = hint
        get('.note').before(tip)
      }
    }
    get('.note').hidden = changesOpen || !last
    const overflow = document.createElement('span')
    overflow.className = 'overflow-path'
    overflow.textContent = 'More options → '
    get('.note').replaceChildren(old ? 'Replay from ' : 'Replay via ', overflow, old ? 'About → Welcome tour' : 'About')
    const list = get('dl')
    list.hidden = !changesOpen
    list.replaceChildren()
    const rows = candidate ? [...updates, calendar.actionRow[mode]] : old ? changes.slice(0,3) : updates
    if (changesOpen) rows.forEach(([title, detail], i) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd')
      let parent = list
      if (!old) {
        const thumb = new Image()
        thumb.src = i === 3
          ? 'data:image/webp;base64,' + images[(mode === 'touch' ? 'phone' : 'desktop') + '-update-4']
          : image('update-' + (i + 1))
        thumb.alt = ''
        dt.append(thumb)
        parent = document.createElement('div')
        list.append(parent)
      }
      dt.append(title)
      dd.textContent = detail
      parent.append(dt,dd)
    })
    const pixels = get('.pixels')
    pixels.replaceChildren()
    if (actual) for (const img of panel.querySelectorAll('figure:not([hidden]) img, dl img')) pixels.append(img.cloneNode())
    const steps = get('.steps')
    steps.hidden = changesOpen
    steps.ariaLabel = count
    steps.replaceChildren(...sequence.map((_, i) => {
      const mark = document.createElement('span')
      if (i === step) mark.className = 'active'
      return mark
    }))
    get('.previous').hidden = changesOpen || !step
    get('.more').hidden = changesOpen || (step !== 0 && !last)
    get('.primary').textContent = changesOpen ? 'Back to tour' : last ? 'Start planning' : step ? 'Next' : 'Show me around'
    get('.skip').onclick = get('.close').onclick = dismiss
    get('.previous').onclick = () => go(sequence[step-1], -1)
    get('.primary').onclick = () => {
      if (changesOpen) toggleNews()
      else if (last) dismiss()
      else go(sequence[step+1], 1)
    }
    get('.more').onclick = () => toggleNews(get('.more'))
    get('.reading').scrollTop = 0
    if (!actual && !changesOpen) animate(panel, effect, key, slug)
  }
  const panels = [0,1].map(i => {
    const panel = $('template').content.firstElementChild.cloneNode(true)
    panel.querySelector('.jump').onclick = () => {
      const other = panels[1-i]
      other.scrollIntoView({ block:'start' })
      other.querySelector('.jump').focus({ preventScroll:true })
    }
    stage.append(panel)
    return panel
  })
  function render(effect) {
    document.getAnimations().forEach(a => a.cancel())
    stage.hidden = false
    $('#end').hidden = true
    stage.classList.toggle('phone', screen.value === 'phone')
    stage.classList.toggle('pair', !!compare.value)
    compare.options[0].text = compare.value ? 'Single view' : 'Compare…'
    $('#captions').disabled = news.ariaPressed === 'true' || scale.ariaPressed === 'true'
    for (const option of compare.options) option.disabled = option.value === design.value
    const keys = [design.value, compare.value].filter(Boolean)
    const sequence = keys.map(key => sequences[key]).sort((a,b) => b.length - a.length)[0]
    topic.replaceChildren(...sequence.map((id,i) => new Option(
      $('#captions').checked ? (i+1) + ' · ' + labels[id] : 'Step ' + (i+1), id)))
    topic.value = match(sequence)
    panels[1].hidden = !compare.value
    keys.forEach((key,i) => {
      if (compare.value) panels[i].querySelector('.jump').textContent = name(keys[1-i]) + (i ? ' ↑' : ' ↓')
      paint(panels[i], key, effect)
    })
    if (calendar) {
      const fixed = keys.every(key => key === '6')
      size.disabled = fixed || screen.value === 'phone' || scale.ariaPressed === 'true'
      input.disabled = fixed
      tips.disabled = fixed || !$('#captions').checked || $('#captions').disabled
    }
    if (document.activeElement.closest('[hidden]')) $('.primary').focus()
  }
  design.onchange = () => {
    if (design.value === compare.value) compare.value = previous
    previous = design.value
    render()
  }
  topic.onchange = () => go(topic.value)
  screen.onchange = compare.onchange = $('#captions').onchange = () => render()
  options.onclick = () => {
    options.ariaExpanded = String(options.ariaExpanded !== 'true')
    options.textContent = options.ariaExpanded === 'true' ? 'Done ▴' : 'Options ▾'
  }
  news.onclick = () => toggleNews(news)
  scale.onclick = () => {
    scale.ariaPressed = String(scale.ariaPressed !== 'true')
    render()
  }
  $('#replay').onclick = $('#end button').onclick = replay
  document.onkeydown = e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select,input')) return
    if (e.key === 'Escape') {
      if (scale.ariaPressed === 'true') scale.click()
      else if (news.ariaPressed === 'true') news.click()
      else dismiss()
    }
    if (stage.hidden || news.ariaPressed === 'true' || scale.ariaPressed === 'true') return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const direction = e.key === 'ArrowRight' ? 1 : -1
      go(topic.options[topic.selectedIndex + direction]?.value, direction)
    }
  }
  render('open')
}

const html = portableHtml(template, {
  recommended, labels, sequences, hybrid, story, original, changes, updates, trace, images,
  calendar: calendar ? { topics:calendarTopics, hints:calendarHints, phoneTips, actionRow } : null,
})
await writeFile(output, html, { flag:'wx' })

// Exercise the saved bytes in offline Chromium, including every embedded WebP.
const saved = await readFile(output,'utf8')
assert.equal(saved, html)
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })
try {
  for (const [width, height] of [[1440,900], [390,844], [320,568]]) {
    const phone = width < 500
    const device = phone ? 'phone' : 'desktop'
    const page = await browser.newPage({
      viewport:{ width,height }, offline:true, isMobile:phone, hasTouch:phone, reducedMotion:'no-preference',
    })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    page.on('request', r => { if (!r.url().startsWith('data:')) errors.push(r.url()) })
    await page.setContent(saved)
    const press = selector => phone ? page.locator(selector).first().tap() : page.locator(selector).first().click()
    const verify = async (...ids) => {
      const shown = page.locator('img:visible')
      await expect(shown).toHaveCount(ids.length)
      for (const [i,id] of ids.entries()) {
        const size = await shown.nth(i).evaluate(async (img,id) => {
          await img.decode()
          if (img.src !== 'data:image/webp;base64,' + pngs.images[id]) return 'Unexpected artwork'
          if (img.closest('.pixels')) return [img.width,img.height]
          return [img.naturalWidth,img.naturalHeight]
        }, id)
        assert.deepEqual(size, dimensions[id], id)
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    }
    await expect(page.locator('#design')).toHaveValue(recommended)
    await verify(device + (calendar && !phone ? '-wide-welcome' : '-welcome'))
    if (!phone) {
      const decoded = await page.evaluate(async () => {
        const result = {}
        for (const [id,data] of Object.entries(pngs.images)) {
          const img = new Image()
          img.src = 'data:image/webp;base64,' + data
          await img.decode()
          result[id] = [img.naturalWidth,img.naturalHeight]
        }
        return result
      })
      assert.deepEqual(decoded, dimensions)
    }
    if (calendar) {
      await verifyCalendar({ page, phone, device, press, verify })
      assert.deepEqual(errors, [])
      await page.close()
      console.log('Offline Timeline review passed', width,height)
      continue
    }
    const play = selector => page.evaluate(async selector => {
      document.querySelector(selector).click()
      await document.querySelector('figure img').decode()
      return document.getAnimations().map(a => [a.effect.target.localName, a.effect.getTiming().duration])
    }, selector)
    await expect(page.locator('#motion')).not.toBeChecked()
    assert.deepEqual(await play('#replay'), [])
    if (phone) await press('#options')
    await press('#motion')
    assert.deepEqual(await play('#replay'), [['path',560]])
    assert.deepEqual(await play('.primary'), [['img',180]])
    await verify(device + '-route')
    await press('.previous')
    await press('.more')
    await verify(...[1,2,3].map(i => device + '-update-' + i))
    await press('.primary')
    if (phone) await press('#options')
    await page.selectOption('#design','7')
    await page.selectOption('#topic','inspect')
    await page.selectOption('#compare','h')
    await verify(device + '-inspect',device + '-h-4')
    if (!phone) {
      const [a,b] = await page.locator('figure').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()))
      assert(a.right <= b.left)
    } else {
      await press('#options')
      await press('.jump')
      assert(await page.locator('main').evaluate(el => el.scrollTop > 0))
      await page.locator('.jump').last().tap()
      await press('#options')
    }
    await page.selectOption('#design','5')
    await verify(device + '-timeline',device + '-h-4')
    await page.selectOption('#design','7')
    await verify(device + '-inspect',device + '-h-4')
    await page.selectOption('#topic','signals')
    await page.selectOption('#design','6')
    await verify(device + '-signals',device + '-h-3')
    await press('#captions')
    await expect(page.locator('.caption').first()).toBeHidden()
    await press('#captions')
    await press('#scale')
    await verify(device + '-signals',device + '-h-3')
    await page.selectOption('#screen', phone ? 'desktop' : 'phone')
    const other = phone ? 'desktop' : 'phone'
    await verify(other + '-signals',other + '-h-3')
    await press('#news')
    await verify(...[1,2,3].map(i => other + '-update-' + i),other + '-news')
    await press('#news')
    await page.selectOption('#compare','')
    await press('#motion')
    await press('#replay')
    await verify(other + '-welcome')
    assert.equal(await page.evaluate(() => document.getAnimations().length),0)
    await press('.skip')
    await press('#end button')
    await verify(other + '-welcome')
    await press('.primary')
    await verify(other + '-route')
    await page.emulateMedia({ reducedMotion:'reduce' })
    await expect(page.locator('#motion')).toBeDisabled()
    assert.deepEqual(await play('#replay'), [])
    for (const slug of sequences[recommended].slice(1)) {
      await press('.primary')
      await verify(other + '-' + slug)
    }
    await press('.primary')
    await expect(page.locator('#end')).toBeVisible()
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Offline review passed', width,height)
  }
  console.log('Embedded', Object.keys(images).length, 'WebPs in', Buffer.byteLength(saved), 'bytes')
} finally {
  await browser.close()
}

async function verifyCalendar({ page, phone, device, press, verify }) {
  const panel = page.locator('section').first()
  const main = slug => (phone ? 'phone-' : 'desktop-wide-') + slug
  const select = (name, value) => page.selectOption('#'+name,value)
  const hint = panel.locator('.tip')
  const rows = [1,2,3].map(i => device+'-update-'+i)
  const options = async visible => {
    if (phone && await page.locator('#options').getAttribute('aria-expanded') !== String(visible)) await press('#options')
  }
  await expect(page.locator('#motion')).toHaveCount(0)
  await options(true)
  await select('topic','overview')
  await verify(main('overview'))
  if (!phone) {
    const wide = await panel.locator('.tour').boundingBox()
    await select('size','original')
    const original = await panel.locator('.tour').boundingBox()
    assert(original.width <= 858 && original.width < wide.width)
    await select('size','wide')
  }
  for (const mode of ['mouse','touch','keyboard','hybrid']) {
    await select('input',mode)
    await expect(hint).toHaveText(phone ? phoneTips[mode] : calendarHints[mode].overview)
    assert(await panel.evaluate(el => {
      const text = el.querySelector('.tip').getBoundingClientRect()
      const picture = el.querySelector('figure').getBoundingClientRect()
      return text.bottom <= picture.top || text.top >= picture.bottom
    }))
    await press('#news')
    await verify(...rows, (mode === 'touch' ? 'phone-' : 'desktop-')+'update-4')
    await expect(panel.locator('dd').last()).toHaveText(actionRow[mode][1])
    await press('#news')
  }
  await select('tips','mission')
  await expect(hint).toHaveCount(0)
  await select('topic','route')
  await expect(hint).toHaveText(calendarHints.hybrid.route)
  await select('tips','none')
  await expect(hint).toHaveCount(0)
  await select('tips','all')
  await select('topic','connect')
  await expect(hint).toHaveCount(0)
  await select('compare','6')
  await verify(main('connect'), device+'-timeline')
  await press('#news')
  await verify(...rows,'desktop-update-4',...rows)
  await press('#news')
  if (phone) {
    await options(false)
    await press('.jump')
    assert(await page.locator('main').evaluate(el => el.scrollTop > 0))
    await page.locator('.jump').last().tap()
    await options(true)
  } else {
    const [a,b] = await page.locator('figure').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()))
    assert(a.right <= b.left)
  }
  await select('design','ta')
  await verify(main('selected'), device+'-timeline')
  await select('design','tc')
  await verify(main('inset'), device+'-timeline')
  await select('design','tb')
  await verify(main('connect'), device+'-timeline')
  await press('#captions')
  await expect(panel.locator('.caption')).toBeHidden()
  await press('#captions')
  await press('#scale')
  await verify(main('connect'), device+'-timeline')
  await select('screen',phone ? 'desktop' : 'phone')
  await verify((phone ? 'desktop-wide-' : 'phone-')+'connect', (phone ? 'desktop-' : 'phone-')+'timeline')
  await press('#scale')
  await select('screen',device)
  await select('compare','')
  await press('#replay')
  await press('.skip')
  await press('#end button')
  for (const slug of sequences[recommended]) {
    await verify(main(slug))
    assert.equal(await page.evaluate(() => document.getAnimations().length),0)
    if (slug === 'finish') {
      const reading = panel.locator('.reading')
      const top = await reading.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop })
      await press('.more')
      await press('.primary')
      await expect(panel.locator('.more')).toBeFocused()
      await expect(reading).toHaveJSProperty('scrollTop',top)
    }
    await press('.primary')
  }
  await expect(page.locator('#end')).toBeVisible()
}
