// Bundle only the matched, reviewed captures. Keep this download outside dist and Git.
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { encodeCapture, portableHtml } from '../pr18c-prototype/build-images.mjs'

const output = process.argv[2]
assert(output?.endsWith('.html'), 'Provide a new .html output path')
const template = await readFile(new URL('viewer.html', import.meta.url), 'utf8')
const root = new URL('../../assets/spatial-relay-review/', import.meta.url)
const pngs = Object.create(null)
for (const scene of ['system', 'path', 'phone']) {
  for (const option of ['control', 'a', 'b']) {
    const file = scene + '-' + option + '.png'
    // The shared inventory validator recognizes 390 × 844 by its "-phone" suffix.
    pngs[file] = encodeCapture(await readFile(new URL(file, root)), 'signals-' + scene)
  }
}
await writeFile(output, portableHtml(template, pngs), { flag: 'wx' })
console.log('Wrote', output, 'with', Object.keys(pngs).length, 'captures')
