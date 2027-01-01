import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { useMediaQuery } from '@mui/material'
import { useTouchActions } from '../components/contextActions/useTouchActions'
import { finishWelcome, type Presentation } from './owner'
import { hints, steps, updates } from './story'
import './tour.css'

// Resolve filenames only. Even small optional thumbnails stay out of the chunk.
const images = import.meta.glob<string>('./art/*.webp', { eager: true, query: '?no-inline', import: 'default' })

function Art({ file, alt = '' }: { file: string, alt?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return alt && <span>{alt}</span>
  return <img draggable={false} src={images['./art/' + file + '.webp']} alt={alt} onError={() => setFailed(true)} />
}

interface Controls {
  news: boolean
  changes: boolean
  showChanges: () => void
  leave: (all?: boolean) => void
}

function WelcomeTour({ news, changes, showChanges, leave }: Controls) {
  const [step, setStep] = useState(0)
  const [topic, heading, sentence, alt] = steps[step]!
  const compact = useMediaQuery('(max-width: 599px)')
  const touch = useTouchActions()
  const mouse = useMediaQuery('(any-pointer: fine)')
  const tips = hints[mouse ? touch ? 'hybrid' : 'mouse' : touch ? 'touch' : 'keyboard']
  const tip = topic === 'overview' ? compact ? tips.agenda : tips.overview
    : topic === 'route' || topic === 'signals' ? tips[topic] : null
  const file = (compact ? 'phone-' : 'desktop-wide-') + topic
  const title = changes ? 'What’s new in v2.0.0' : heading
  const progress = `Step ${step + 1} of ${steps.length}`
  const last = step === steps.length - 1
  const reading = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const detour = useRef<number | null>(null)
  const swipe = useRef<{ x: number, y: number } | null>(null)

  useLayoutEffect(() => {
    const panel = reading.current!
    swipe.current = null
    if (!changes && detour.current !== null) {
      panel.scrollTop = detour.current
      detour.current = null
      more.current?.focus({ preventScroll: true })
    } else {
      panel.scrollTop = 0
      if (changes || document.activeElement === document.body) primary.current?.focus({ preventScroll: true })
    }
    const observer = new ResizeObserver(() => {
      panel.tabIndex = panel.scrollHeight > panel.clientHeight ? 0 : -1
    })
    observer.observe(panel)
    Array.from(panel.children).forEach(child => observer.observe(child))
    return () => observer.disconnect()
  }, [step, changes])

  function move(delta: number) {
    setStep(previous => Math.max(0, Math.min(steps.length - 1, previous + delta)))
  }

  function keyboard(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return
    if (event.key === 'Tab') {
      const first = event.currentTarget.querySelector('button')
      const wrap = event.shiftKey ? event.target === first : event.target === primary.current
      if (wrap) {
        event.preventDefault()
        if (event.shiftKey) primary.current?.focus()
        else first?.focus()
      }
    } else if (!changes && !event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault()
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  return <dialog className={changes ? 'tour changes' : 'tour'} aria-modal="true" aria-labelledby="tour-title"
    onKeyDown={keyboard} onCancel={event => { event.preventDefault(); leave() }}>
    <div className="tour-top">
      <span className="brand">v2.0.0 — Mission Control</span>
      {!news && <button onClick={() => leave(true)}>Skip tour</button>}
      <button className="close" aria-label="Close" onClick={() => leave(true)}>×</button>
    </div>
    <div ref={reading} className="reading" role="region" aria-label="Tour content"
      onTouchStart={({ touches }) => {
        const point = touches[0]!
        swipe.current = !changes && touches.length === 1 && point.clientX > 32 && point.clientX < innerWidth - 32
          ? { x: point.clientX, y: point.clientY } : null
      }}
      onTouchMove={({ touches }) => {
        if (touches.length !== 1 || (swipe.current && Math.abs(touches[0]!.clientY - swipe.current.y) > 30)) swipe.current = null
      }}
      onTouchCancel={() => { swipe.current = null }}
      onTouchEnd={({ changedTouches }) => {
        const start = swipe.current
        swipe.current = null
        const point = changedTouches[0]!
        if (start && Math.abs(start.y - point.clientY) <= 30 && Math.abs(start.x - point.clientX) >= 64)
          move(start.x > point.clientX ? 1 : -1)
      }}>
      {!changes && <figure><Art key={file} file={file} alt={alt} /></figure>}
      <div className="caption">
        <h2 id="tour-title">{title}</h2>
        {!changes && <>
          <p>{sentence}</p>
          {tip && <div className="tip">{tip}</div>}
          {last && <div className="note">Replay via <span className="overflow-path">More options → </span>About</div>}
        </>}
      </div>
      {changes && <dl>{[...updates, ['Contextual actions', tips.actions]].map(([label, detail], i) => {
        const crop = ((i === 3 ? touch && !mouse : compact) ? 'phone' : 'desktop') + '-update-' + (i + 1)
        return <div key={label}><dt><Art key={crop} file={crop} />{label}</dt><dd>{detail}</dd></div>
      })}</dl>}
    </div>
    <div className="tour-bottom">
      {!changes && <>
        {(step === 0 || last) && <button className="more" ref={more} onClick={() => {
          detour.current = reading.current!.scrollTop
          showChanges()
        }}>What’s new</button>}
        <div className="steps" role="img" aria-label={progress}>
          {steps.map(([id], i) => <span key={id} className={i === step ? 'active' : ''} />)}
        </div>
        {step > 0 && <button className="previous" onClick={() => move(-1)}>Back</button>}
      </>}
      <button ref={primary} className="primary" onClick={() => changes || last ? leave() : move(1)}>
        {changes ? news ? 'Done' : 'Back to tour' : last ? 'Start planning' : step ? 'Next' : 'Show me around'}
      </button>
    </div>
    <span className="sr" role="status">{changes ? title : progress + '. ' + title + '. ' + sentence}</span>
  </dialog>
}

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
    flushSync(() => root.render(<WelcomeTour news={news} changes={news || depth === 2} showChanges={showChanges} leave={leave} />))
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
