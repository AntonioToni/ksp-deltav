import { isRecord } from '../planning/snapshotInputs'
import { CampaignError } from './errors'
import { validateCampaign, type Campaign } from './model'

const kind = 'ksp-deltav-campaign'
const version = 1
export const backupLimits = {
  bytes: 2 * 1024 * 1024, planBytes: 512 * 1024, depth: 32, nodes: 100_000, text: 16_384,
} as const

function invalid(message: string): never {
  throw new CampaignError('invalid', message)
}

function checkSize(text: string, limit: number) {
  if (typeof text !== 'string' || text.length > limit || new TextEncoder().encode(text).length > limit) {
    invalid('Campaign backup or embedded plan exceeds its UTF-8 byte limit.')
  }
}

// JSON.parse can produce Infinity from an exponent. Reject it before any stringify,
// including in optional planning fields where a coerced null could mean "unset".
function checkTree(input: unknown) {
  let nodes = 0
  function visit(value: unknown, depth: number) {
    if (++nodes > backupLimits.nodes || depth > backupLimits.depth) invalid('Too many values or nesting levels.')
    if (typeof value === 'string') {
      if (value.length > backupLimits.text) invalid('Text too long.')
    } else if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1)
    } else if (isRecord(value)) {
      for (const [key, item] of Object.entries(value)) {
        if (key.length > backupLimits.text || ['__proto__', 'prototype', 'constructor'].includes(key)) invalid('Unsafe key.')
        visit(item, depth + 1)
      }
    } else if (value !== null && typeof value !== 'boolean' && !Number.isFinite(value)) {
      invalid('Expected a finite JSON value.')
    }
  }
  visit(input, 1)
}

function parseDocument(input: unknown): Campaign {
  checkTree(input)
  if (!isRecord(input) || input.kind !== kind || !Number.isSafeInteger(input.version)) invalid('Expected a campaign backup.')
  if (input.version !== version) throw new CampaignError('unsupported', 'Use a client supporting this campaign document version.')
  if (Object.keys(input).length !== 3) invalid('Unexpected document fields.')
  validateCampaign(input.campaign)
  for (const mission of input.campaign.missions) {
    if (mission.snapshot) checkSize(JSON.stringify(mission.snapshot.plan), backupLimits.planBytes)
  }
  return input.campaign
}

/** Structural codec only. The repository also verifies system and embedded plan compatibility. */
export function decodeBackup(text: string): Campaign {
  checkSize(text, backupLimits.bytes)
  let input: unknown
  try { input = JSON.parse(text) } catch { invalid('Malformed campaign JSON.') }
  return parseDocument(input)
}

export function encodeBackup(campaign: Campaign): string {
  const document = { kind, version, campaign }
  parseDocument(document)
  const text = JSON.stringify(document)
  checkSize(text, backupLimits.bytes)
  return text
}

/** Report projected space even when a proposal is too large to encode as a valid backup. */
export function projectedBytes(campaign: Campaign): number {
  return new TextEncoder().encode(JSON.stringify({ kind, version, campaign })).byteLength
}
