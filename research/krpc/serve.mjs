// Fixed local assets only. No filesystem routing, proxy, telemetry or logging.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createServer as createTLS } from 'node:https'
import { parseArgs } from 'node:util'
import { build } from 'esbuild'

const { values } = parseArgs({ options: {
  provider: { type: 'boolean' }, game: { type: 'boolean' }, ipv6: { type: 'boolean' },
  cert: { type: 'string' }, key: { type: 'string' }, policy: { type: 'string' },
} })
if (!!values.cert !== !!values.key) throw Error('Provide both --cert and --key')
if (values.provider && values.game && values.cert) throw Error('Game diagnostics require http://127.0.0.1:4179')
if (values.ipv6 && (values.game || values.provider)) throw Error('IPv6 is a fixture-only experiment')
const host = '127.0.0.1'
const pagePort = values.cert ? 4180 : 4179
const address = values.ipv6 ? '::1' : host
const port = values.game ? 50001 : 50011
const endpoint = 'ws://' + (values.ipv6 ? '[::1]' : host) + ':' + port
const policy = values.policy ?? 'test'
if (!['test', 'self', 'none'].includes(policy)) throw Error('Use test, self or none')
const connect = policy === 'test' ? endpoint : "'" + policy + "'"
const csp = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; " +
  "base-uri 'none'; frame-ancestors 'none'; form-action 'none'; connect-src " + connect
const html = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Local kRPC research</title><link rel="stylesheet" href="/style.css">
<main>
<h1>Local kRPC research</h1>
<p><strong>${values.game ? 'Disposable game only' : 'Synthetic fixture'}</strong> · ${endpoint}/ · policy ${policy}</p>
<p>Approved connections can control the game. Use only a trusted local server and a disposable save.
This probe requests reads only. Keep the game in flight.</p>
<button id="connect">Connect</button> <button id="disconnect" disabled>Disconnect</button>
<label>Vessel <select disabled><option value="">UT only</option></select></label>
<h2 role="status" id="state">disconnected</h2>
<p id="detail"></p><p id="age"></p>
<h3>Observation · UT in seconds</h3><pre id="data"></pre>
<h3>Inventory at connection</h3><pre id="inventory"></pre>
</main><script type="module" src="/page.js"></script></html>`
const css = `body {color-scheme:dark; background:#101a23; color:#e7edf4; font:16px/1.5 system-ui}
main {max-width:48rem; margin:auto; padding:1rem}
button,select {font:inherit; padding:.55rem; margin:.25rem}
h2 {color:#81dace} pre {white-space:pre-wrap; overflow-wrap:anywhere; background:#182836; padding:1rem}`
const result = await build({
  entryPoints: values.provider ? ['direct/diagnostics.ts', 'direct/direct-worker.ts', 'direct/direct-worker-v3.ts'] : ['page.ts', 'worker.ts'], bundle: true, write: false, format: 'esm',
  outdir: 'memory', define: { FIXTURE: String(!values.game), ADDRESS: JSON.stringify(address), PORT: String(port) },
})
const assets = new Map([['/', ['text/html', html]], ['/style.css', ['text/css', css]]])
if (values.provider) {
  assets.set('/', ['text/html', readFileSync('direct/index.html')])
  assets.set('/style.css', ['text/css', readFileSync('direct/style.css')])
}
for (const file of result.outputFiles) {
  assets.set('/' + file.path.split(/[\\/]/).pop(), ['text/javascript', file.contents])
}
const handler = (req, res) => {
  const asset = assets.get(req.url)
  if (req.method !== 'GET' || req.headers.host !== host + ':' + pagePort || !asset) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    'Content-Type': asset[0] + '; charset=utf-8', 'Content-Security-Policy': csp,
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin',
  }).end(asset[1])
}
const server = values.cert
  ? createTLS({ cert: readFileSync(values.cert), key: readFileSync(values.key) }, handler)
  : createServer(handler)
server.listen(pagePort, host, () => console.log((values.cert ? 'https://' : 'http://') + host + ':' + pagePort))
