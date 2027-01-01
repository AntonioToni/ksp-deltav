const slides = [
  ['Welcome to KSP Mission Planner',
    'Plan a trip to Duna, check communications and track each maneuver.',
    'A highlighted Mission route runs from Kerbin via the Mun to Duna.'],
  ['Plan your route',
    'Choose a destination in Mission, add stops and open Maneuvers for your delta-v budget.',
    'Kerbin to Duna with one Mun stop and 10% reserve needs 4,345 m/s.'],
  ['Stay connected',
    'Plan relay coverage in Network & Deployment and check the separate path home in Signals.',
    'Three satellites around Duna. A separate direct Duna to Kerbin link has 98.65% strength.'],
  ['Bring it into Timeline',
    'Save a separate copy, then schedule releases and inspect Signals at each saved time.',
    'Choose Add to Timeline. On Duna release 1, Inspect Signals estimates 98.65% at its saved start.'],
  ['Start planning',
    'Explore worlds in Bodies, switch systems in the header or save and share with Plans.',
    'Duna in the Body library. The Stock system selector is beside Plans.'],
]

const changes = [
  ['Looking for Relays?', 'Network & Deployment and Signals now have their own workspaces. Your CommNet bookmark still works.'],
  ['Timeline', 'Copy a plan to a mission. Leave tasks undated or schedule releases and inspect Signals at an event.'],
  ['Bodies', 'Find a moon, check its orbit and follow the link to its parent.'],
  ['Map actions', 'Right-click a Mission or Signals marker, press Shift+F10 or tap the actions menu.'],
  ['Signals', 'Preview an orbital relay on the map before adding it to your path.'],
]
function node(parent, tag, className, text = '') {
  const child = document.createElement(tag)
  child.className = className
  child.textContent = text
  parent.append(child)
  return child
}

export async function present({ design, blind, long, news, target }) {
  if (document.querySelector('.tour')) return false
  const dialog = node(document.body, 'dialog', 'tour')
  dialog.setAttribute('aria-modal','true')
  dialog.setAttribute('aria-labelledby','tour-title')
  const header = node(dialog, 'div', 'tour-top')
  node(header, 'span', 'brand', 'v2.0.0 — Mission Control')
  const skip = node(header, 'button', '', 'Skip tour')
  const close = node(header, 'button', 'close', '×')
  close.setAttribute('aria-label','Close')
  const main = node(dialog, 'div', 'reading')
  main.setAttribute('role','region')
  main.setAttribute('aria-label','Tour content')
  const overflow = new ResizeObserver(() => {
    main.tabIndex = main.scrollHeight > main.clientHeight ? 0 : -1
  })
  overflow.observe(main)
  const picture = node(main, 'figure', '')
  const caption = node(main, 'div', 'caption')
  overflow.observe(caption)
  const heading = node(caption, 'h2', '', '')
  heading.id = 'tour-title'
  const body = node(caption, 'p', '')
  const summary = node(main, 'dl', '')
  const note = node(caption, 'div', 'note', 'Replay from ')
  node(note,'span','overflow-path','More options → ')
  note.append('About → Welcome tour')
  const footer = node(dialog, 'div', 'tour-bottom')
  const more = node(footer, 'button', 'more', 'What’s new')
  const progress = node(footer, 'div', 'steps')
  progress.setAttribute('role','img')
  const marks = slides.map(() => node(progress, 'span', ''))
  const prev = node(footer, 'button', 'previous', 'Back')
  const next = node(footer, 'button', 'primary')
  next.autofocus = true
  const live = node(dialog, 'div', 'sr')
  live.setAttribute('role','status')
  live.setAttribute('aria-atomic','true')
  const compact = matchMedia('(max-width: 599px)')
  let step = 0
  let changesOpen = !!news
  let leaving = false
  let depth = 1
  const url = location.href
  const lifetime = new AbortController()
  const listen = (element, type, fn) => element.addEventListener(type, fn, { signal: lifetime.signal })
  function illustrate() {
    const variant = design === 'h' ? ['c','c','h','h','b'][step] : design
    const name = changesOpen ? 'news' : variant + '-' + (step + 1)
    const description = changesOpen ? 'The five workspace links, from Mission to Bodies.' : slides[step][2]
    picture.replaceChildren()
    const img = node(picture, 'img', '')
    img.alt = description
    img.draggable = false
    img.onerror = () => {
      if (img.isConnected) picture.replaceChildren(document.createTextNode(description))
    }
    img.src = '/art/' + (compact.matches ? 'phone-' : 'desktop-') + name + '.webp'
  }
  function render() {
    const last = step === slides.length - 1
    const [title, sentence] = slides[step]
    dialog.classList.toggle('changes', changesOpen)
    dialog.classList.toggle('blind', !!blind && !changesOpen)
    heading.textContent = changesOpen ? 'What’s new in v2.0.0' : title
    body.textContent = changesOpen ? 'Switch workspaces at the top or, on a phone, along the bottom.' : sentence
    summary.hidden = !changesOpen
    summary.replaceChildren()
    if (changesOpen) for (const [label, detail] of changes.slice(0, long ? 5 : 3)) {
      node(summary, 'dt', '', label)
      node(summary, 'dd', '', detail)
    }
    note.hidden = !last || changesOpen
    skip.hidden = !!news
    progress.hidden = changesOpen
    const count = 'Step ' + (step + 1) + ' of 5'
    progress.setAttribute('aria-label', count)
    marks.forEach((mark, i) => mark.className = i === step ? 'active' : '')
    prev.hidden = changesOpen || !step
    more.hidden = changesOpen || (step !== 0 && !last)
    next.textContent = changesOpen ? news ? 'Done' : 'Back to tour' : last ? 'Start planning' : step ? 'Next' : 'Show me around'
    live.textContent = changesOpen ? heading.textContent : count + '. ' + title + '. ' + sentence
    illustrate()
    main.scrollTop = 0
    if (dialog.open && !dialog.contains(document.activeElement.closest('button:not([hidden])'))) {
      next.focus({ preventScroll: true })
    }
  }
  const push = () => history.pushState({ ...history.state, studyDepth: depth }, '')
  function finish() {
    lifetime.abort()
    overflow.disconnect()
    dialog.close()
    dialog.remove()
    if (location.href === url && document.activeElement === document.body) target()?.focus({ preventScroll: true })
  }
  function leave() {
    if (leaving) return
    leaving = true
    history.go(-depth)
  }
  function move(delta) {
    if (changesOpen || leaving || step + delta < 0 || step + delta >= slides.length) return
    step += delta
    render()
    if (design === 'b' && delta > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      picture.animate([{ transform:'translateX(10px)' }, { transform:'none' }], { duration:180, easing:'ease-out' })
    }
  }
  next.onclick = () => {
    if (leaving) return
    if (depth === 2) {
      leaving = true
      history.back()
    } else if (changesOpen || step === 4) leave()
    else move(1)
  }
  prev.onclick = () => move(-1)
  more.onclick = () => {
    if (changesOpen || leaving) return
    changesOpen = true
    depth = 2
    push()
    render()
  }
  close.onclick = skip.onclick = leave
  listen(dialog, 'cancel', event => { event.preventDefault(); leave() })
  listen(window, 'popstate', event => {
    if (location.href !== url) return finish()
    event.stopImmediatePropagation()
    if (depth === 2 && event.state?.studyDepth === 1) {
      depth = 1
      leaving = changesOpen = false
      render()
      more.focus({ preventScroll: true })
    } else finish()
  })
  listen(window, 'pagehide', finish)
  listen(compact, 'change', illustrate)
  listen(dialog, 'keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Tab') {
      const buttons = [...dialog.querySelectorAll('button:not([hidden])')]
      const first = buttons[0], last = buttons.at(-1)
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    if (!changesOpen && ['ArrowLeft','ArrowRight'].includes(event.key)) {
      event.preventDefault()
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }
  })
  let start
  listen(picture, 'touchstart', event => {
    const touch = event.touches[0]
    start = event.touches.length === 1 && touch.clientX > 32 && touch.clientX < innerWidth - 32 ? touch : null
  })
  listen(picture, 'touchcancel', () => { start = null })
  listen(picture, 'touchmove', event => {
    if (start && (event.touches.length !== 1 || Math.abs(event.touches[0].clientY - start.clientY) > 30)) start = null
  })
  listen(picture, 'touchend', event => {
    if (!start) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - start.clientX
    if (Math.abs(dx) > 64 && Math.abs(touch.clientY - start.clientY) < 30) move(Math.sign(-dx))
    start = null
  })
  render()
  try {
    dialog.showModal()
    push()
  } catch {
    finish()
    return false
  }
  return new Promise(resolve => {
    const visible = () => resolve(dialog.open && !document.hidden && dialog.getBoundingClientRect().height > 0)
    // A very fast dismissal may precede the second paint opportunity.
    for (const type of ['pointerdown','keydown','cancel']) listen(dialog,type,visible)
    window.addEventListener('pagehide', () => resolve(false), { once:true, signal:lifetime.signal, capture:true })
    requestAnimationFrame(() => requestAnimationFrame(visible))
  })
}
