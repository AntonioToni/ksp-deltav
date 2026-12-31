import SatelliteAltRounded from '@mui/icons-material/SatelliteAltRounded'
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import CenterFocusStrongRounded from '@mui/icons-material/CenterFocusStrongRounded'
import RadioOutlined from '@mui/icons-material/RadioOutlined'
import EditOutlined from '@mui/icons-material/EditOutlined'
import UploadRounded from '@mui/icons-material/UploadRounded'
import DownloadRounded from '@mui/icons-material/DownloadRounded'
import type { ActionPage, Command } from '../contextActions/model'
import type { SignalChainNode } from './signalOrbitScene'
import type { SignalPlanning } from '../../planning/state'
import { MAX_SIGNAL_RELAYS } from '../../utils/signalPath'
import { orbitalRelayId } from '../../utils/orbitalRelay'

interface Controls {
  signals: SignalPlanning
  chain: SignalChainNode[]
  pending?: string
  placementProblem?: string
  canReverse: boolean
  body: (id: string) => Command
  eligible: (id: string) => boolean
  name: (id: string) => string
  antenna: (slot?: number | 'a' | 'b') => string
  distance: (value: number) => string
  validate: (ids: string[]) => string | undefined
  reverse: () => void
  change: (slot: 'a' | 'b', bodyId: string) => void
  add: (id: string) => void
  inspect: (id: number) => void
  edit: (id: number) => void
  configure: (id: number) => void
  remove: (id: number) => void
}

export function relayFor(signals: SignalPlanning, node: SignalChainNode) {
  const ref = node.reference
  if (ref.kind !== 'orbital-relay') return
  return signals.relays.find(row => row.kind === 'orbit' && node.id === 'relay:' + row.id && orbitalRelayId(row.id) === ref.orbitId)
}

export function signalActions(input: Controls, key: string): ActionPage | undefined {
  const { signals, chain, name, antenna, pending } = input
  const node = chain.find(item => item.id === key)
  const before = chain.map(item => item.label)
  const current = before.join(' → ')
  const review = (title: string, after: string[], detail: string, run: () => void, danger = false): ActionPage => ({
    title, detail: 'Before · ' + current + '\nAfter · ' + after.join(' → '), description: detail, review: true,
    commands: [{ key: 'apply', label: 'Apply', danger, run }],
  })
  if (node?.reference.kind === 'orbital-relay') {
    const row = relayFor(signals, node)
    if (row?.kind !== 'orbit') return
    const { id, orbit } = row
    const detail = 'Circular · ' + input.distance(orbit.radiusM) + ' from ' + name(orbit.parentId) + ' · ' + antenna(id)
    return {
      title: node.label, detail,
      commands: [
        { key: 'inspect', label: 'Inspect', icon: CenterFocusStrongRounded, run: () => input.inspect(id) },
        { key: 'edit', label: 'Edit orbit', icon: EditOutlined, disabled: pending ?? input.placementProblem, run: () => input.edit(id) },
        { key: 'antenna', label: 'Change antenna', icon: RadioOutlined, disabled: pending, run: () => input.configure(id) },
        { key: 'remove', label: 'Remove relay', icon: DeleteOutlineRounded, danger: true, disabled: pending,
          next: () => review('Remove ' + node.label, chain.filter(item => item !== node).map(item => item.label),
            detail + '. Its antenna assignment will also be removed.', () => input.remove(id), true) },
      ],
    }
  }

  if (node && node.reference.kind !== 'body') return
  const bodyId = node?.reference.kind === 'body' ? node.reference.bodyId : key
  if (!input.eligible(bodyId)) return
  const title = name(bodyId)
  const receiving = signals.receivingEndpoint
  const sending = receiving === 'a' ? 'b' : 'a'
  const used = chain.some(item => item.reference.kind === 'body' && item.reference.bodyId === bodyId)
  const bodies = chain.flatMap(item => item.reference.kind === 'body' ? [item.reference.bodyId] : [])
  const duplicate = used ? 'Already in this route.' : undefined
  function endpoint(transmit: boolean): Command {
    const slot = transmit ? sending : receiving
    const index = transmit ? 0 : before.length - 1
    const label = transmit ? 'Set transmitter' : 'Set receiver'
    const draft = slot === 'a' ? signals.savedADraft : signals.savedBDraft
    const changed = bodies.with(transmit ? 0 : -1, bodyId)
    return {
      key: slot, label, icon: transmit ? UploadRounded : DownloadRounded,
      disabled: pending ?? duplicate ?? (draft.selection.startsWith('dsn:') ? 'Change the DSN in Setup first.' : input.validate(changed)),
      next: () => review(label + ' · ' + title, before.with(index, title),
        antenna(slot) + ' stays with endpoint ' + slot.toUpperCase() + '.', () => input.change(slot, bodyId)),
    }
  }
  const commands: Command[] = [endpoint(true), endpoint(false)]
  if (node && node.role !== 'relay') commands.push({
    key: 'reverse', label: 'Reverse route', icon: SwapHorizRounded,
    disabled: pending ?? (!input.canReverse ? 'Review DSN and receiver capability in Setup.' : undefined),
    next: () => review('Reverse route', before.toReversed(),
      'Antenna assignments stay with their nodes.\n' + before[0] + ' · ' + antenna(sending) + '\n' +
      before.at(-1) + ' · ' + antenna(receiving), input.reverse),
  })
  commands.push({
    key: 'add', label: 'Add body relay', icon: SatelliteAltRounded,
    disabled: pending ?? (signals.relays.length >= MAX_SIGNAL_RELAYS ? 'All three relay slots are in use.' :
      duplicate ?? input.validate(bodies.toSpliced(-1, 0, bodyId))),
    next: () => review('Add body relay · ' + title, before.toSpliced(-1, 0, title),
      'Before the receiver · ' + antenna(), () => input.add(bodyId)),
  }, input.body(bodyId))
  return { title, detail: node?.role === 'transmitter' ? 'Transmitter · ' + antenna(sending) :
    node?.role === 'receiver' ? 'Receiver · ' + antenna(receiving) : undefined, description: 'Current route · ' + current, commands }
}
