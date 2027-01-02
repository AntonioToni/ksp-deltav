import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useMediaQuery } from '@mui/material'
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

export default function TourDialog({ news, changes, showChanges, leave }: Controls) {
  const [step, setStep] = useState(0)
  const [topic, heading, sentence, alt] = steps[step]!
  const compact = useMediaQuery('(max-width: 599px)')
  const shortLandscape = useMediaQuery('(max-width: 1023px) and (max-height: 545px)')
  const compactFooter = compact || shortLandscape
  // Match useTouchActions here. Sharing that tiny lazy hook would split
  // an extra request out of the ordinary Mission bundle on every visit.
  const touch = useMediaQuery('(any-pointer: coarse)') || navigator.maxTouchPoints > 0
  const mouse = useMediaQuery('(any-pointer: fine)')
  const [keyboardHints, setKeyboardHints] = useState(false)
  const tips = keyboardHints ? hints.keyboard : hints[mouse ? touch ? 'hybrid' : 'mouse' : touch ? 'touch' : 'keyboard']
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
      setKeyboardHints(true)
      const first = event.currentTarget.querySelector('button')
      const wrap = event.shiftKey ? event.target === first : event.target === primary.current
      if (wrap) {
        event.preventDefault()
        if (event.shiftKey) primary.current?.focus()
        else first?.focus()
      }
    } else if (!event.shiftKey && (event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement) {
      setKeyboardHints(true)
    } else if (!changes && !event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault()
      setKeyboardHints(true)
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }

  const whatsNew = (step === 0 || last) && <button key="more" className="more" ref={more} onClick={() => {
    detour.current = reading.current!.scrollTop
    showChanges()
  }}>What’s new</button>

  return <dialog className={changes ? 'tour changes' : 'tour'} aria-modal="true" aria-labelledby="tour-title"
    onPointerDown={event => {
      // Keyboard activation also dispatches click. Only a pointer press returns to device hints.
      if (event.isPrimary && event.button === 0) setKeyboardHints(false)
    }}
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
    <div className={compactFooter ? 'tour-bottom compact' : 'tour-bottom'}>
      {!changes && <>
        {!compactFooter && whatsNew}
        <div className="steps" role="img" aria-label={progress}>
          {steps.map(([id], i) => <span key={id} className={i === step ? 'active' : ''} />)}
        </div>
        {step > 0 && <button className="previous" onClick={() => move(-1)}>Back</button>}
        {compactFooter && whatsNew}
      </>}
      <button ref={primary} className="primary" onClick={() => changes || last ? leave() : move(1)}>
        {changes ? news ? 'Done' : 'Back to tour' : last ? 'Start planning' : step ? 'Next' : 'Show me around'}
      </button>
    </div>
    <span className="sr" role="status">{changes ? title : progress + '. ' + title + '. ' + sentence}</span>
  </dialog>
}
