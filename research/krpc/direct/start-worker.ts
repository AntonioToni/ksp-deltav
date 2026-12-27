import type { Connect, Connection } from './client'
import { batchBudget, fixtureLimits, gameLimits, clientName, InvalidTelemetry, requireTelemetry } from '../../../src/telemetry/krpc/policy'
import { GroupUnavailable, type ConnectionLoss } from '../../../src/telemetry/provider'
import type { Reply, Request } from '../../../src/telemetry/krpc/provider'
import { discover, observe } from './flight'
import { guardWorkerSocket } from './wire'

declare const FIXTURE: boolean
export function startWorker(protocol: 2 | 3, connect: Connect) {
  const reply = (data: Reply) => self.postMessage(data)
  let connection: Connection | undefined
  let catalog: Awaited<ReturnType<typeof discover>> | undefined
  let previous: number | undefined
  let closing = false
  let busy = false
  let cancelled = false
  const limits = FIXTURE ? fixtureLimits : gameLimits

  async function close() {
    if (closing) return
    closing = true
    try {
      await connection?.close()
    } finally {
      socket.close()
      reply({ kind: 'closed' })
    }
  }

  function fail(reason: ConnectionLoss) {
    if (closing) return
    reply({ kind: 'failure', reason })
    void close()
  }

  const socket = guardWorkerSocket(FIXTURE, protocol, phase => reply({ kind: 'progress', phase }), fail)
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
        catalog = await discover(connection, start, socket.count, limits, protocol)
        if (!closing) reply({ kind: 'inventory', inventory: catalog.inventory })
      } else {
        requireTelemetry(connection && catalog && data.kind === 'observe'
          && (data.ids === null || Array.isArray(data.ids)))
        const mode = data.mode ?? 'detailed'
        requireTelemetry(Object.hasOwn(limits, mode) && (!data.ids || data.ids.length <= limits[mode]), 'inventory')
        socket.beginBatch(data.ids ? batchBudget(mode === 'background', data.ids.length) : 7)
        const sample = await observe(connection, catalog, data.ids, previous, mode, () => cancelled, socket.peak)
        previous = sample.utS
        if (!closing) reply({ kind: 'sample', sample })
      }
    } catch (error) {
      if (error instanceof GroupUnavailable) {
        previous = error.report.utS
        if (!closing) reply({ kind: 'rejected', report: { ...error.report, peak: socket.peak() } })
        return
      }
      fail(error instanceof InvalidTelemetry ? error.reason : 'provider-error')
    } finally {
      busy = false
    }
  }
}
