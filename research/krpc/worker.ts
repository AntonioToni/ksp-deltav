import { connect, ConnectionError, type Connection } from '@krpc-org/krpc'
import { enumerate, InvalidObservation, sample } from './telemetry.ts'

// Replaced at build time by the local server. No endpoint or RPC from the page.
declare const ADDRESS: string
declare const PORT: number

let connection: Connection | undefined
let catalog: Awaited<ReturnType<typeof enumerate>> | undefined
let previous: number | undefined
let closing = false

async function close() {
  closing = true
  await connection?.close()
  self.postMessage({ closed: true })
}

self.addEventListener('securitypolicyviolation', event => {
  if (event.effectiveDirective === 'connect-src') {
    self.postMessage({ fault: 'Blocked by connect-src', disconnected: true })
    void close()
  }
})

self.onmessage = async ({ data }) => {
  if (data.close) return close()
  if (closing) return
  try {
    if (!connection) {
      const start = performance.now()
      connection = await connect({ name: 'Planner research', address: ADDRESS, port: PORT, handshakeTimeout: 20000 })
      if (closing) return close()
      const connectMs = performance.now() - start
      catalog = await enumerate(connection)
      self.postMessage({ inventory: catalog.inventory, connectMs })
      return
    }
    if (!catalog || closing) return
    const observation = await sample(connection, catalog, data.id, previous)
    previous = observation.utS
    if (!closing) self.postMessage({ observation })
  } catch (error) {
    if (closing) return
    // Do not display server-supplied exception text or stack traces.
    const fault = error instanceof InvalidObservation ? error.message :
      error instanceof ConnectionError ? error.status || error.reason || 'Connection failed or lost' :
        'Read failed or incomplete telemetry'
    self.postMessage({ fault, disconnected: error instanceof ConnectionError })
    await close()
  }
}
