// Fixed inventories for the two portable viewers. Never take paths from the page or CLI.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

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

const inspector = fileURLToPath(new URL('viewer-template.py', import.meta.url))
const templatePolicy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' file:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`

function substitute(source, slot, value, label) {
  const parts = source.split(slot)
  assert.equal(parts.length, 2, 'Expected exactly one ' + label)
  return parts[0] + value + parts[1]
}

export function portableHtml(html, pngs) {
  // Normalize the input as HTML does, before measuring or hashing script text.
  const template = html.replaceAll('\r\n', '\n').replaceAll('\r', '\n')
  assert(!template.includes('\0'), 'Unexpected null character in viewer template')
  const { policy, script } = JSON.parse(execFileSync('python3', ['-I', inspector], {
    input: template, encoding: 'utf8', stdio: 'pipe',
  }))
  assert.equal(policy, templatePolicy, 'Unexpected viewer policy')
  const slot = 'const pngs = null'
  assert.equal(template.split(slot).length, 2, 'Expected exactly one image payload slot')
  assert(script.split('\n').some(line => line.trim() === slot) && script.trim() !== slot,
    'Missing viewer script or image payload declaration')

  // Base64 has no HTML delimiters. Also escape '<' for the inline script context.
  const data = JSON.stringify(pngs).replaceAll('<', '\\u003c')
  const payload = substitute(script, slot, 'const pngs = ' + data, 'image payload in the script')
  const hash = createHash('sha256').update(payload, 'utf8').digest('base64')
  const locked = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; base-uri 'none'; form-action 'none'">`
  const shell = substitute(template, policy, locked, 'viewer policy')
  return substitute(shell, script, payload, 'viewer script')
}
