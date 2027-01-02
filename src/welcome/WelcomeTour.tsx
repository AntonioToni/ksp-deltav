import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { finishWelcome, type Presentation } from './owner'
import TourDialog from './TourDialog'

// Mount outside the keyed workspace. Synchronous presentation gives the lock
// owner a definite result before any input, dismissal or image decode.
export function present(news: boolean, invoker: HTMLElement | undefined, valid: () => boolean): Presentation | undefined {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  let depth = 1
  let leaving = false
  function enter(layer: number) {
    history.pushState({ ...history.state, kspWelcome: layer }, '')
    depth = layer
  }
  function showChanges() {
    if (leaving || depth !== 1) return
    enter(2)
    draw()
  }
  function leave(all = false) {
    if (leaving) return
    leaving = true
    history.go(all ? -depth : -1)
  }
  function draw() {
    flushSync(() => root.render(<TourDialog news={news} changes={news || depth === 2} showChanges={showChanges} leave={leave} />))
  }
  function dispose(restore: boolean) {
    const dialog = host.querySelector('dialog')
    const owned = dialog?.contains(document.activeElement)
    dialog?.close()
    root.unmount()
    host.remove()
    if (restore && owned && document.activeElement === document.body) {
      const target = invoker?.isConnected ? invoker : document.querySelector<HTMLElement>('nav [aria-current="page"]')
      target?.focus({ preventScroll: true })
    }
  }
  try {
    draw()
    const dialog = host.querySelector('dialog')!
    if (valid()) {
      dialog.showModal()
      const primary = dialog.querySelector<HTMLButtonElement>('.primary')!
      primary.focus({ preventScroll: true })
      if (dialog.open && dialog.getBoundingClientRect().height && document.activeElement === primary && valid()) {
        enter(1)
        return { dispose, traverse(layer) {
          if (!layer) return finishWelcome(true)
          if (layer > depth) return history.back()
          if (layer === depth) return
          depth = layer
          leaving = false
          draw()
        } }
      }
    }
  } catch {
    // Includes failed showModal or unavailable history. Never consume a visit.
  }
  dispose(true)
}
