import { campaigns, type CampaignResult } from '../../../../src/campaign/repository'
import { campaignDatabase } from '../../../../src/campaign/database'
import { encodeBackup } from '../../../../src/campaign/backup'
import { planSections } from '../../../../src/planning/snapshots'
import { byteLength, destination, fixture, prepareCopy, review } from './index'

function ok<T>(result: CampaignResult<T>) {
  if (result.status === 'error') throw new Error(result.message)
  return result.value
}

async function restore(text: string) {
  if (!campaignDatabase.startsWith('study-only:') || ok(await campaigns.list()).length) throw Error('Expected empty study database')
  const inspected = ok(await campaigns.inspect(text))
  const restored = ok(await inspected.commit())
  if (ok(await campaigns.export(restored.campaign.id)) !== text) throw Error('Restored document changed')
  return restored
}

export async function verify(text: string) {
  await restore(text)
  return (await indexedDB.databases()).map(row => row.name)
}

function summary([first, ...warm]: number[]) {
  warm.sort((a, b) => a - b)
  const n = warm.length
  return { first, n, median: (warm[n / 2 - 1]! + warm[n / 2]!) / 2, p95: warm[Math.ceil(n * .95) - 1] }
}

export async function measure(count: number) {
  const working = fixture()
  const base = await destination('Odyssey Δ', ['Duna'])
  base.missions[0]!.events = Array.from({ length: count }, (_, i) => ({
    id: crypto.randomUUID(), revision: crypto.randomUUID(), title: 'Review ' + (i + 1), notes: 'x'.repeat(160),
    status: 'planned', priority: 'normal', intervention: false, provenance: { kind: 'manual' },
  }))
  const series: Record<string, number[]> = {}
  async function time<T>(key: string, operation: () => Promise<T>) {
    const start = performance.now()
    const value = await operation()
    const elapsed = performance.now() - start
    const samples = series[key] ??= []
    samples.push(elapsed)
    return value
  }

  let saved = await restore(encodeBackup(base))
  let text = ''
  for (let run = 0; run < 21; run++) {
    const plan = await time('capture', () => prepareCopy('working', planSections, working))
    const { campaign } = saved
    const proposal = await time('review', () => review(campaign, 0, 'attach', plan))
    const owner = () => saved.campaign.missions[0]!
    const target = () => ({ missionId: owner().id, missionRevision: owner().revision })
    const attach = { ...target(), type: 'attach-snapshot' as const, plan }
    const stale = saved
    saved = ok(await time('attach', () => campaigns.update(saved, attach)))
    if (!run) {
      const rejected = await campaigns.update(stale, attach)
      if (rejected.status !== 'error' || rejected.code !== 'conflict') throw Error('Expected stale conflict')
    }
    const snapshot = owner().snapshot!
    saved = ok(await time('replace', () => campaigns.update(saved, {
      type: 'replace-snapshot', ...target(), snapshotId: snapshot.id, snapshotRevision: snapshot.revision, plan,
    })))
    const replaced = owner().snapshot!
    if (replaced.id !== snapshot.id || replaced.revision === snapshot.revision) throw Error('Unexpected association')
    text = ok(await time('export', () => campaigns.export(base.id)))
    if (byteLength(text) !== proposal.bytes) throw Error('Inconsistent sizes')
    saved = ok(await time('remove', () => campaigns.update(saved, {
      type: 'remove-snapshot', ...target(), snapshotId: replaced.id, snapshotRevision: replaced.revision,
    })))
    if (owner().snapshot || JSON.stringify(owner().events) !== JSON.stringify(base.missions[0]!.events)) {
      throw Error('Unexpected event or copy change')
    }
  }
  return { text, count, bytes: byteLength(text), timings: Object.fromEntries(
    Object.entries(series).map(([key, values]) => [key, summary(values)]),
  ) }
}
