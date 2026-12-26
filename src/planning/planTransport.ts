import type { DeploymentContext } from '../build/deployment'
import type { PortablePlanningPlan } from './snapshots'

export const preferredUrlLength = 2000
export const maxUrlLength = 4096
export const maxFragmentBytes = 128 * 1024
export const maxPlanBytes = 1536 * 1024
export const planPrefix = '#plan='

const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })

function base64url(bytes: Uint8Array) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

async function inflate(bytes: Uint8Array<ArrayBuffer>) {
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot decompress links. Ask for the JSON file.')
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
  const output = new Uint8Array(maxFragmentBytes)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return output.subarray(0, length)
      if (length + value.length > maxFragmentBytes) throw new Error('Oversized plan')
      output.set(value, length)
      length += value.length
    }
  } catch {
    await reader.cancel().catch(() => undefined)
    throw new Error('Invalid or oversized compressed plan. Ask for the JSON file.')
  } finally { reader.releaseLock() }
}

function parse(bytes: Uint8Array): unknown {
  try { return JSON.parse(decoder.decode(bytes)) }
  catch { throw new Error('Expected a UTF-8 plan file containing valid JSON.') }
}

export async function readPlanFile(file: Blob) {
  if (file.size > maxPlanBytes) throw new Error('Plan files must be at most 1.5 MiB.')
  return parse(new Uint8Array(await file.arrayBuffer()))
}

export async function decodeFragment(fragment: string) {
  if (fragment.length > maxUrlLength) throw new Error('Plan link too long. Ask for a JSON file.')
  const match = /^#plan=(1|2)\.(gz|raw)\.([A-Za-z0-9_-]+)$/.exec(fragment)
  if (!match) throw new Error('Invalid or unsupported plan link. Check that the entire link was copied.')
  const payload = match[3]!
  let bytes
  try {
    bytes = Uint8Array.from(atob(payload.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))
    if (base64url(bytes) !== payload) throw new Error()
  } catch { throw new Error('Invalid plan link encoding.') }
  const plan = parse(match[2] === 'gz' ? await inflate(bytes) : bytes)
  if (match[1] === '2' && (typeof plan !== 'object' || plan === null || !('version' in plan) || plan.version !== 2)
    || match[1] === '1' && typeof plan === 'object' && plan !== null && 'version' in plan && plan.version === 2) {
    throw new Error('Plan link and payload versions do not match.')
  }
  return plan
}

export interface PlanExport {
  json: string
  url?: string
  note?: string
}

export async function encodePlan(plan: PortablePlanningPlan, deployment: DeploymentContext, origin: string): Promise<PlanExport> {
  const json = JSON.stringify(plan)
  const bytes = encoder.encode(json)
  if (bytes.length > maxPlanBytes) throw new Error('Plan exceeds 1.5 MiB. Select fewer sections.')
  if (plan.customPack) return { json, note: 'Custom systems require a JSON file that includes the planet pack.' }
  const tooLarge = { json, note: 'Too large for a link. Export JSON or select fewer sections.' }
  if (bytes.length > maxFragmentBytes) return tooLarge
  let payload = bytes
  let codec = 'raw'
  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
      payload = new Uint8Array(await new Response(stream).arrayBuffer())
      codec = 'gz'
    } catch { /* The raw codec remains available within the same URL budget. */ }
  }
  const base = deployment.isPreview ? new URL(deployment.basePath, origin).href : deployment.canonicalUrl
  const prefix = base + planPrefix + plan.version + '.' + codec + '.'
  if (prefix.length + Math.ceil(payload.length * 4 / 3) > maxUrlLength) return tooLarge
  const url = prefix + base64url(payload)
  return { json, url, note: url.length > preferredUrlLength ? 'Some apps shorten long links. Use JSON if needed.' : undefined }
}
