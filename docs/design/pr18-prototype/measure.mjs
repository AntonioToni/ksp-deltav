// Run on capture.mjs's guarded Chromium page against the local development build.
export async function measure(page) {
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const [fixture, events] of [['default', 18], ['dense', 500], ['large', 2000]]) {
    await page.goto('http://127.0.0.1:4248/timeline?study=hybrid&case=' + fixture)
    await page.locator('.campaign').waitFor()
    const result = await page.evaluate(async events => {
      const $ = selector => document.querySelector(selector)
      const frame = () => new Promise(done => requestAnimationFrame(done))
      const idle = () => new Promise(done => requestIdleCallback(done))
      const mode = name => '[data-mode=' + name + ']'
      function verifyMode(name) {
        if ($(mode(name))?.getAttribute('aria-pressed') !== 'true') throw Error('Expected ' + name)
      }
      function median(values) {
        const sorted = [...values].sort((a, b) => a - b)
        const mid = (sorted.length - 1) / 2
        return (sorted[Math.floor(mid)] + sorted[Math.ceil(mid)]) / 2
      }
      function summary([first, ...warm]) {
        return { first, warm, warmMedian: median(warm) }
      }
      // Match the earlier selection probe. Exclude target lookup and settling from the timer.
      async function timeClick(selector) {
        await idle()
        const target = $(selector)
        const start = performance.now()
        target.click()
        await frame()
        await frame()
        return Math.round(performance.now() - start)
      }

      if (Number($('.frame').dataset.items) !== events) throw Error('Expected ' + events + ' events')
      if ($(mode('Agenda')).getAttribute('aria-pressed') === 'true') $(mode('Timeline')).click()
      await frame()
      verifyMode('Timeline')
      await document.fonts.ready
      await Promise.all([...document.images].map(img => img.decode()))
      await frame()
      await frame()

      const selection = [], toAgenda = [], toTimeline = []
      for (let i = 0; i < 6; i++) {
        selection.push(await timeClick('[data-marker=correction]'))
        if ($('.detail h2')?.textContent !== 'Course correction') throw Error('Wrong selection')
        $('[aria-label="Close event details"]').click()
        await frame()
        await frame()
        if ($('.detail h2')) throw Error('Details still open')
      }
      for (let i = 0; i < 6; i++) {
        toAgenda.push(await timeClick(mode('Agenda')))
        verifyMode('Agenda')
        toTimeline.push(await timeClick(mode('Timeline')))
        verifyMode('Timeline')
      }

      // One button action per animation callback. Gaps describe this browser run only.
      let panZoom
      if (events <= 500) {
        const buttons = ['Next window', 'Next window', 'Previous window', 'Previous window',
          'Zoom in', 'Zoom in', 'Zoom out', 'Zoom out']
        const gaps = []
        await idle()
        let previous = await frame()
        for (const label of buttons) {
          const range = $('.range').textContent
          $('[aria-label="' + label + '"]').click()
          const next = await frame()
          gaps.push(Math.round(next - previous))
          previous = next
          if ($('.range').textContent === range) throw Error('Unchanged range after ' + label)
        }
        panZoom = { buttons, gaps, median: median(gaps) }
      }
      return { selection: summary(selection), toAgenda: summary(toAgenda), toTimeline: summary(toTimeline), panZoom }
    }, events)
    console.log(JSON.stringify({ study: 'hybrid', fixture, events, unit: 'ms', ...result }))
  }
}
