import { decodeBackup, encodeBackup } from '../../../../src/campaign/backup'
import { campaignDatabase } from '../../../../src/campaign/database'
import { campaigns, type CampaignResult } from '../../../../src/campaign/repository'
import { checkSystem } from '../../../../src/campaign/system'
import { saveCustomPacks } from '../../../../src/utils/customPacks'
import { byteLength } from '../plans'
import { attach, scenario, type Profile } from './model'

function ok<T>(result: CampaignResult<T>) {
  if (result.status === 'error') throw Error(result.message)
  return result.value
}

// Only the first measurement per action is separate. Summarize the 20 remaining cycles.
function times([first, ...values]: number[]) {
  values.sort((a, b) => a - b)
  return [first!, (values[9]! + values[10]!) / 2, values[18]!].map(n => Math.round(n * 100) / 100)
}

export async function measure(profile: Profile) {
  if (campaignDatabase !== 'study-only:ksp-deltav:campaigns') throw Error('Expected study namespace.')
  const { base, plans, installed } = await scenario(profile)
  if (profile === 'Atlas' && saveCustomPacks(localStorage, [...installed()])) throw Error('Pack setup failed.')
  let full = base
  for (let i = 0; i < 8; i++) full = attach(full, i, plans[i % plans.length]!)
  const text = encodeBackup(full)
  const validation: number[] = []
  const restore: number[] = []
  const download: number[] = []
  for (let run = 0; run < 21; run++) {
    const start = performance.now()
    const parsed = decodeBackup(text)
    const copies = parsed.missions.flatMap(m => m.snapshot ? [m.snapshot.plan] : [])
    if (!(await checkSystem(parsed.system, copies, installed))()) throw Error('Changed pack')
    const validated = performance.now()
    const review = ok(await campaigns.inspect(text))
    const record = ok(await review.commit())
    const restored = performance.now()
    const result = ok(await campaigns.export(base.id))
    const exported = performance.now()
    if (result !== text) throw Error('Round trip failed.')
    validation.push(validated - start)
    restore.push(restored - validated)
    download.push(exported - restored)
    ok(await campaigns.delete(record))
  }
  return { profile, bytes: byteLength(text), validation: times(validation), restore: times(restore), export: times(download) }
}
