import type { Connect, Connection } from './client'
import { IncompatibleSystem, type CompatibilityIssue } from '../../../src/telemetry/krpc/profiles'
import { fixtureLimits, gameLimits, clientName, InvalidTelemetry, requireTelemetry } from '../../../src/telemetry/krpc/policy'
import { sharedNow, transit } from '../../../src/telemetry/krpc/timing'
import { BatchCancelled, GroupUnavailable, type ConnectionLoss } from '../../../src/telemetry/provider'
import type { MetadataIssue, Reply, Request } from '../../../src/telemetry/krpc/provider'
import { checkMeasurement } from '../../../src/telemetry/krpc/measurement'
import { discover, observe } from './flight'
import { guardWorkerSocket } from './wire'

declare const FIXTURE: boolean
export function startWorker(protocol: 2 | 3, connect: Connect) {
  const reply = (data: Reply) => self.postMessage(data)
  let connection: Connection | undefined
  let catalog: Awaited<ReturnType<typeof discover>> | undefined
  let generation = 0
  let previous: number | undefined
  let closing = false
  let busy = false
  let cancelled = false
  const limits = FIXTURE ? fixtureLimits : gameLimits

  async function close() {
    if (closing) return
    closing = true
    socket.stop()
    try {
      await connection?.close()
    } finally {
      socket.close()
      reply({ kind: 'closed' })
    }
  }

  function fail(reason: ConnectionLoss, issue?: CompatibilityIssue, metadata?: MetadataIssue) {
    if (closing) return
    reply({ kind: 'failure', reason, issue, metadata })
    void close()
  }

  const socket = guardWorkerSocket(FIXTURE, protocol, phase => reply({ kind: 'progress', phase }),
    (reason, metadata) => fail(reason, undefined, metadata))
  self.addEventListener('securitypolicyviolation', () => fail('refused'))
  self.onmessage = async ({ data }: MessageEvent<Request>) => {
    if (closing) return
    if (data.kind === 'close') return close()
    if (data.kind === 'cancel') {
      if (busy && catalog) cancelled = true
      return
    }
    if (busy) return fail('invalid')
    cancelled = false
    busy = true
    try {
      if (data.kind === 'open' && !connection) {
        // A server restart between page load and Connect must never switch targets.
        requireTelemetry(data.fixture === FIXTURE && data.protocol === protocol, 'refused')
        const start = performance.now()
        connection = await connect({ address: '127.0.0.1', port: FIXTURE ? 50011 : 50001,
          name: clientName, handshakeTimeout: 25000 })
        if (closing) return connection.close()
        catalog = await discover(connection, start, socket.count, limits, protocol, data.expectedSystemId, socket.permitInventory, socket.peak)
        if (!closing) reply({ kind: 'inventory', inventory: catalog.inventory })
      } else {
        requireTelemetry(connection && catalog && data.kind === 'observe'
          && (data.ids === null || Array.isArray(data.ids)))
        const request = data.intent
        requireTelemetry(request && request.generation > generation && request.mode === data.mode && request.ids === data.ids)
        generation = request.generation
        socket.beginBatch(catalog.inventory, request)
        const sample = await observe(connection, catalog, request.ids, previous, request.mode, () => cancelled || closing,
          socket.peak, transit(data.sentAt), socket.decoded, request)
        socket.complete()
        checkMeasurement(catalog.inventory, request, sample)
        previous = sample.utS
        if (!closing) reply({ kind: 'sample', sample, sentAt: sharedNow() })
      }
    } catch (error) {
      if (error instanceof BatchCancelled) {
        previous = error.lastUT
        if (!closing) reply({ kind: 'cancelled' })
        return
      }
      if (error instanceof GroupUnavailable) {
        if (data.kind !== 'observe' || !data.intent || !catalog) return fail('invalid')
        try { checkMeasurement(catalog.inventory, data.intent, error.report, 'rejected') } catch { return fail('invalid') }
        previous = error.report.utS
        if (!closing) reply({ kind: 'rejected', sentAt: sharedNow(), report: { ...error.report, peak: socket.peak() } })
        return
      }
      fail(error instanceof InvalidTelemetry ? error.reason : 'provider-error',
        error instanceof IncompatibleSystem ? error.issue : undefined)
    } finally {
      busy = false
    }
  }
}
