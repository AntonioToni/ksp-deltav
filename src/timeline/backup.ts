import { backupLimits, campaigns } from '../campaign'

export async function inspectFile(file: Blob) {
  if (file.size > backupLimits.bytes) throw Error('This backup exceeds 2 MiB.')
  const bytes = await file.arrayBuffer()
  let text
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
  catch { throw Error('Choose a valid UTF-8 JSON backup.') }
  return campaigns.inspect(text)
}

export async function download(id: string, recovery = false) {
  if (!window.confirm(recovery ? 'Download unvalidated recovery text? Treat it as private, untrusted data.'
    : 'This backup can contain private notes, sources and plans. Download JSON?')) return
  const result = recovery ? await campaigns.recover(id) : await campaigns.export(id)
  if (result.status === 'error') return result.message
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([result.value], { type: recovery ? 'text/plain' : 'application/json' }))
  a.download = recovery ? 'campaign-unvalidated.txt' : 'campaign.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
