// Write a single portable copy outside the checkout. The repository keeps only the source and PNGs.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'

const output = process.argv[2]
assert(output?.endsWith('.html'), 'Usage: node build-viewer.mjs /tmp/PR18C.html')
const source = new URL('viewer.html', import.meta.url)
const html = await readFile(source, 'utf8')
const manifest = html.match(/<script type="application\/json" id="images">(.+?)<\/script>/)[1]
const base = new URL(JSON.parse(manifest).base, source)
const captures = {}
for (const [, scenario] of html.matchAll(/<option value="([a-z-]+)"/g)) {
  for (const [, design] of html.matchAll(/<figure data-design="([a-z]+)"/g)) {
    const name = scenario + '-' + design + '.png'
    const png = await readFile(new URL(name, base))
    captures[name] = 'data:image/png;base64,' + png.toString('base64')
  }
}
assert.equal(Object.keys(captures).length, 21)
const portable = html.replace(manifest, JSON.stringify(captures)).replace("img-src 'self' file: data:", 'img-src data:')
await writeFile(output, portable, { flag: 'wx' })
console.log('Wrote', output, 'with', Object.keys(captures).length, 'captures')
