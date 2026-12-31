// Same isolation boundary as ../plans/storage.mjs, separate experiment and no application server.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const result = await build({
  configFile: false, logLevel: 'silent',
  plugins: [{
    name: 'study-namespace',
    transform(code, id) {
      if (id.endsWith('/src/build/runtime.ts')) return code.replace('deployment.storagePrefix', '"study-only:"')
    },
  }],
  build: { write: false, lib: {
    entry: fileURLToPath(new URL('./probe.ts', import.meta.url)), name: 'Capacity', formats: ['iife'],
  } },
})
const content = (Array.isArray(result) ? result[0] : result).output.find(entry => entry.type === 'chunk').code
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
const browser = await chromium.launch({ executablePath })

try {
  console.log(browser.version())
  for (const profile of ['Combined', 'OPM', 'Atlas', 'Dense']) {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    try {
      const url = 'http://127.0.0.1/__capacity'
      await page.route('**/*', route => route.request().url() === url
        ? route.fulfill({ contentType: 'text/html', body: '<!doctype html>' })
        : route.abort())
      await page.goto(url)
      await page.addScriptTag({ content })
      console.log(await page.evaluate(name => window.Capacity.measure(name), profile))
    } finally { await page.close() }
  }
} finally { await browser.close() }
