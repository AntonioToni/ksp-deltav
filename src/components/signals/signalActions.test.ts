import { expect, test, vi } from 'vitest'
import { defaultSignals } from '../../planning/state'
import { orbitalRelayId, relayPlane } from '../../utils/orbitalRelay'
import { relayFor, signalActions } from './signalActions'
import type { SignalChainNode } from './signalOrbitScene'

function fixture() {
  const signals = defaultSignals([], undefined, null)
  signals.aId = 'home'
  signals.bId = 'other'
  signals.receivingEndpoint = 'a'
  signals.relays = [3, 1].map(id => ({
    kind: 'orbit', id, orbit: { systemId: 'stock', parentId: 'stock:sun', plane: relayPlane, radiusM: 17e9, phaseRad: id, epochS: 0 },
  }))
  const relay: SignalChainNode = {
    id: 'relay:3', label: 'Orbital relay 1', reference: { kind: 'orbital-relay', orbitId: orbitalRelayId(3) }, role: 'relay',
  }
  const input: Parameters<typeof signalActions>[0] = {
    signals, chain: [
      { id: 'b', label: 'Other', reference: { kind: 'body', bodyId: 'other' }, role: 'transmitter' },
      relay,
      { id: 'relay:1', label: 'Orbital relay 2', reference: { kind: 'orbital-relay', orbitId: orbitalRelayId(1) }, role: 'relay' },
      { id: 'a', label: 'Home', reference: { kind: 'body', bodyId: 'home' }, role: 'receiver' },
    ],
    canReverse: true, eligible: id => ['home', 'other', 'outer'].includes(id),
    body: id => ({ key: 'body', label: id }), name: String, antenna: String, distance: String,
    change: vi.fn(), add: vi.fn(), inspect: vi.fn(), configure: vi.fn(), remove: vi.fn(), edit: vi.fn(),
    validate: vi.fn(), reverse: vi.fn(),
  }
  const command = (key: string, label: string) => signalActions(input, key)!.commands.find(item => item.label === label)!
  return { signals, relay, input, command }
}

test('relay identity must agree with the orbit and authored ID even after reversal or deletion', () => {
  const { signals, relay, command, input } = fixture()
  expect(relayFor(signals, relay)).toBe(signals.relays[0])
  expect(relayFor(signals, { ...relay, id: 'relay:1' })).toBeUndefined()
  const removal = command('relay:3', 'Remove relay').next!()
  expect(input.remove).not.toHaveBeenCalled()
  removal.commands[0]!.run!({} as HTMLButtonElement)
  expect(input.remove).toHaveBeenCalledExactlyOnceWith(3)
  signals.relays.shift()
  expect(signalActions(input, 'relay:3')).toBeUndefined()
  expect(signalActions(input, 'Orbital relay 1')).toBeUndefined()
})

test('reversed receiver targets slot A and validates the ordered bodies before Apply', () => {
  const { input, command } = fixture()
  const review = command('outer', 'Set receiver').next!()
  expect(input.validate).toHaveBeenCalledWith(['other', 'outer'])
  expect(input.validate).toHaveBeenCalledWith(['other', 'outer', 'home'])
  expect(input.change).not.toHaveBeenCalled()
  review.commands[0]!.run!({} as HTMLButtonElement)
  expect(input.change).toHaveBeenCalledExactlyOnceWith('a', 'outer')
})

test('DSN, duplicate, frame, antenna and existing preview guards explain unavailable commands', () => {
  const { input, signals, command } = fixture()
  signals.savedADraft.selection = 'dsn:3'
  input.canReverse = false
  expect(command('outer', 'Set receiver').disabled).toContain('DSN')
  expect(command('a', 'Reverse route').disabled).toContain('Setup')
  expect(command('a', 'Add body relay').disabled).toContain('Already')
  input.validate = () => 'Invalid frame'
  expect(command('outer', 'Set transmitter').disabled).toBe('Invalid frame')
  input.pending = 'Finish preview'
  for (const label of ['Remove relay', 'Edit orbit', 'Change antenna']) {
    expect(command('relay:3', label).disabled).toBe('Finish preview')
  }
  expect(command('relay:3', 'Inspect').disabled).toBeUndefined()
})
