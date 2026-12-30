// Embed the matched PNG pairs in a new, standalone review file.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'

const output = process.argv[2]
assert(output?.endsWith('.html'), 'Usage: node build-cursor.mjs /tmp/PR18C-cursor.html')
const source = new URL('cursor-viewer.html', import.meta.url)
const html = await readFile(source, 'utf8')
const manifest = html.match(/<script type="application\/json" id="images">(.+?)<\/script>/)[1]
const base = new URL(JSON.parse(manifest).base, source)
const images = {}
for (const [, id] of html.matchAll(/<option value="([a-z-]+)"/g)) {
  for (const variant of ['original', 'cursor']) {
    const name = id + '-' + variant + '.png'
    const png = await readFile(new URL(name, base))
    const size = [png.readUInt32BE(16), png.readUInt32BE(20)]
    assert.deepEqual(size, id.startsWith('laptop-') ? [1280, 720] : [1440, 900], name)
    images[name] = 'data:image/png;base64,' + png.toString('base64')
  }
}
assert.equal(Object.keys(images).length, 12)
const portable = html.replace(manifest, JSON.stringify(images)).replace("img-src 'self' file: data:", 'img-src data:')
await writeFile(output, portable, { flag: 'wx' })
console.log('Wrote', output, 'with six pairs of annotated screenshots')
