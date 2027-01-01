// Compare clean production builds from the same path and build environment.
// Neither server includes the study adapter or the capture fixture.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const base = resolve(process.argv[2])
const candidate = resolve('dist')
assert.notEqual(base, candidate)
async function manifest(root) {
  const result = {}
  for (const file of await readdir(root, { recursive:true, withFileTypes:true })) {
    if (!file.isFile()) continue
    const path = join(file.parentPath, file.name)
    const bytes = await readFile(path)
    if (/\.(css|js|html)$/.test(path)) {
      assert.doesNotMatch(bytes.toString(), /pr19g-tour|welcome:v2|Welcome tour|\/art\/desktop-/)
    }
    result[path.slice(root.length+1)] = createHash('sha256').update(bytes).digest('hex')
  }
  return result
}
const files = await manifest(base)
assert.deepEqual(await manifest(candidate), files)
console.log(Object.keys(files).length, 'matching production paths and hashes')
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
async function requests(outDir, mobile) {
  const server = await preview({
    configFile: false, publicDir:false, build:{ outDir },
    preview:{ host:'127.0.0.1', port:4220, strictPort:true },
  })
  const page = await browser.newPage({ isMobile:mobile, hasTouch:mobile,
    viewport: mobile ? {width:390,height:844} : {width:1440,height:900} })
  const seen = []
  try {
    page.on('request', request => seen.push(new URL(request.url()).pathname))
    await page.goto('http://127.0.0.1:4220/')
    await expect(page.getByRole('group',{ name:'Mission actions' })).toBeVisible()
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map(img => img.decode()))
    })
    await expect(page.locator('.tour')).toHaveCount(0)
    assert.doesNotMatch(seen.join('\n'), /pr19g|\/art\/|\/lab\/|tour\.css|Timeline-|Signals-/)
    return seen.sort()
  } finally {
    await page.close()
    await server.close()
  }
}
try {
  for (const mobile of [false,true]) {
    const expected = await requests(base, mobile)
    assert.deepEqual(await requests(candidate, mobile), expected)
    console.log(mobile ? 'phone' : 'desktop', expected.length, 'matching Mission requests')
  }
} finally { await browser.close() }
