// Fixed inventories for the two portable viewers. Never take paths from the page or CLI.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const galleries = new Map([
  ['viewer', {
    root: new URL('../../assets/context-menu-review/refinement/', import.meta.url),
    scenarios: ['mission-desktop', 'mission-laptop', 'mission-phone',
      'signals-desktop', 'signals-laptop', 'signals-phone', 'signals-system'],
    variants: ['a', 'b', 'bplus'],
    count: 21,
  }],
  ['cursor-viewer', {
    root: new URL('../../assets/context-menu-review/cursor/', import.meta.url),
    scenarios: ['mission', 'path', 'system', 'laptop-mission', 'laptop-path', 'laptop-system'],
    variants: ['original', 'cursor'],
    count: 12,
  }],
])

export function encodeCapture(png, id) {
  // Check PNG signature, IHDR, dimensions and IEND before including the original bytes.
  assert.equal(png.subarray(0, 16).toString('hex'), '89504e470d0a1a0a0000000d49484452', id)
  assert.equal(png.subarray(-12).toString('hex'), '0000000049454e44ae426082', id)
  const size = id.endsWith('-phone') ? [390, 844] : id.includes('laptop') ? [1280, 720] : [1440, 900]
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], size, id)
  return png.toString('base64')
}

export async function buildViewer(viewer, output) {
  assert(galleries.has(viewer), 'Unknown viewer')
  assert(output?.endsWith('.html'), 'Provide a new .html output path')
  const { root, scenarios, variants, count } = galleries.get(viewer)
  const html = await readFile(new URL(viewer + '.html', import.meta.url), 'utf8')
  const pngs = Object.create(null)
  for (const id of scenarios) {
    for (const variant of variants) {
      const file = id + '-' + variant + '.png'
      pngs[file] = encodeCapture(await readFile(new URL(file, root)), id)
    }
  }
  assert.equal(Object.keys(pngs).length, count)
  await writeFile(output, portableHtml(html, pngs), { flag: 'wx' })
  console.log('Wrote', output, 'with', count, 'captures')
}

export function portableHtml(html, pngs) {
  // Base64 has no HTML delimiters. Also escape '<' for the inline script context.
  const slot = 'const pngs = null'
  assert.equal(html.split(slot).length, 2)
  const data = JSON.stringify(pngs).replaceAll('<', '\\u003c')
  const portable = html.replace(slot, () => 'const pngs = ' + data)
  const scripts = [...portable.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  assert.equal(scripts.length, 1)
  const script = scripts[0][1]
  const hash = createHash('sha256').update(script.replaceAll('\r\n', '\n')).digest('base64')
  return portable.replace("img-src 'self' file:", 'img-src data:')
    .replace("script-src 'unsafe-inline'", "script-src 'sha256-" + hash + "'")
}
