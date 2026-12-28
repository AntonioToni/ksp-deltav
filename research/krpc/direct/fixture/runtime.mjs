import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { chromium } from '@playwright/test'

export const launch = () => chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ?? (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})

function server(command, args, cwd, ready, startupMs = 20000) {
  const child = spawn(command, args, { cwd, stdio: ['pipe', 'pipe', 'inherit'] })
  child.calls = child.motions = 0
  createInterface({ input: child.stdout }).on('line', line => {
    const row = /^Counts (\d+) (\d+)$/.exec(line)
    if (row) {
      child.calls = Number(row[1])
      child.motions = Number(row[2])
    }
  })
  child.prompts = 0
  child.inventories = 0
  child.ready = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Local fixture startup timed out')), startupMs)
    child.stdout.on('data', data => {
      const line = data.toString()
      if (line.includes('Approval requested')) child.prompts++
      if (line.includes('Inventory requested')) child.inventories++
      if (line.includes(ready)) {
        clearTimeout(timeout)
        resolve()
      }
    })
    child.on('error', reject)
    child.on('exit', () => {
      clearTimeout(timeout)
      reject(new Error('Local fixture unavailable'))
    })
  })
  return child
}

export const diagnostics = (cwd = '.') => server(process.execPath, ['serve.mjs', '--provider'], cwd, '127.0.0.1:4179')
export const fixture = (protocol, count, ...flags) => server('dotnet',
  ['bin/p' + protocol + '/Stock.dll', '--vessels', String(count), ...flags], 'direct/fixture', 'Synthetic ')

export function catalogFixture(protocol, variant, ...flags) {
  if (![2, 3].includes(protocol) || !['large', 'mods', 'limit', 'signature'].includes(variant)) throw Error('Fixture')
  return server('dotnet', ['bin/' + variant + '-p' + protocol + '/Stock.dll', '--vessels', '50', '--trace', ...flags],
    // Scanning thousands of generated C# declarations precedes any connection.
    'direct/fixture', 'Synthetic ', 90000)
}

export async function stop(child) {
  if (child.pid && child.exitCode === null && child.signalCode === null) {
    const done = once(child, 'exit')
    child.kill()
    await done
  }
}
