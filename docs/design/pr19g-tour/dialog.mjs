import { sequences, story, original, changes, updates, trace, calendarTopics, calendarHints, phoneTips, actionRow } from './story.mjs'

function node(parent, tag, className, text = '') {
  const child = document.createElement(tag)
  child.className = className
  child.textContent = text
  parent.append(child)
  return child
}

export async function present({ design, blind, long, motion, cue, news, target, input, hints, size }) {
  if (document.querySelector('.tour')) return false
  const dialog = node(document.body, 'dialog', 'tour')
  const calendar = ['ta','tb','tc'].includes(design)
  dialog.classList.toggle('calendar', calendar)
  dialog.classList.toggle('wide', calendar && size !== 'original')
  const refined = calendar || ['5','6','7'].includes(design)
  const slides = refined ? sequences[design].map(key => story[key]) : original
  dialog.classList.toggle('refined',refined)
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
  const tip = calendar && node(caption, 'div', 'tip')
  const summary = node(main, 'dl', '')
  const note = node(caption, 'div', 'note', 'Replay from ')
  node(note,'span','overflow-path','More options → ')
  note.append('About → Welcome tour')
  if (refined) note.replaceChildren('Replay via ',note.querySelector('span'),'About')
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
  let savedScroll = 0
  let traced = false
  let running
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const moving = () => refined && !calendar && motion !== 'off' && !reduce.matches
  const stop = () => running?.cancel()
  listen(reduce, 'change', stop)

  function drawTrace(img) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox', compact.matches ? '0 0 342 502' : '0 0 800 394')
    svg.setAttribute('aria-hidden','true')
    const line = document.createElementNS(svg.namespaceURI,'path')
    line.setAttribute('d',trace[compact.matches ? 'phone' : 'desktop'])
    line.setAttribute('pathLength','1')
    line.setAttribute('fill','none')
    line.setAttribute('stroke','#fff0ad')
    line.setAttribute('stroke-width','3')
    line.setAttribute('stroke-dasharray','1')
    line.style.opacity = '0'
    svg.append(line)
    img.after(svg)
    running = line.animate([
      { strokeDashoffset:1, opacity:1 },
      { strokeDashoffset:0, opacity:1, offset:.8 },
      { strokeDashoffset:0, opacity:0 },
    ],560)
  }

  // A narrow mouse window still has a mouse. The illustration, independently,
  // determines whether a lane is already visible or Agenda needs a bridge.
  const fine = matchMedia('(any-pointer: fine)')
  const coarse = matchMedia('(any-pointer: coarse)')
  function mode() {
    if (Object.hasOwn(calendarHints,input)) return input
    const touch = coarse.matches || navigator.maxTouchPoints > 0
    return fine.matches ? touch ? 'hybrid' : 'mouse' : touch ? 'touch' : 'keyboard'
  }
  function adapt() {
    if (!calendar) return
    const device = mode()
    const topic = sequences[design][step]
    const agenda = compact.matches && calendarTopics.includes(topic)
    const line = agenda ? phoneTips[device] : calendarHints[device][topic]
    tip.hidden = changesOpen || !line || hints === 'none' || (hints === 'mission' && topic !== 'route')
    tip.textContent = tip.hidden ? '' : line
    if (!changesOpen) return
    summary.querySelector('div:last-child dd').textContent = actionRow[device][1]
    const menu = summary.querySelector('div:last-child img')
    const src = '/art/' + (device === 'touch' ? 'phone' : 'desktop') + '-update-4.webp'
    if (menu.getAttribute('src') !== src) {
      menu.hidden = false
      menu.src = src
    }
  }
  if (calendar) for (const media of [fine,coarse]) listen(media, 'change', adapt)

  function illustrate() {
    adapt()
    stop()
    const layout = compact.matches ? 'phone-' : 'desktop-'
    picture.replaceChildren()
    if (changesOpen && refined) {
      summary.querySelectorAll('img').forEach((img,i) => {
        if (i === 3) return
        img.hidden = false
        img.src = '/art/'+layout+'update-'+(i+1)+'.webp'
      })
      return
    }
    const variant = design === 'h' ? ['c','c','h','h','b'][step] : design
    const name = changesOpen ? 'news' : refined ? sequences[design][step] : variant + '-' + (step + 1)
    const description = changesOpen ? 'The five workspace links, from Mission to Bodies.' : slides[step][2]
    const img = node(picture, 'img', '')
    img.alt = description
    img.draggable = false
    img.onerror = () => {
      if (img.isConnected) picture.replaceChildren(document.createTextNode(description))
    }
    img.src = '/art/' + (calendar && !compact.matches ? 'desktop-wide-' : layout) + name + '.webp'
    if (name === 'welcome' && !traced) {
      traced = true
      if (moving()) img.decode().then(() => {
        if (img.isConnected && !leaving && moving()) drawTrace(img)
      }, () => {}) // onerror provides the text alternative.
    }
    if (!calendar && ['gold','number'].includes(cue) && ['network','signals','timeline'].includes(name)) {
      const pair = node(picture,'div','cue '+cue+' '+name)
      pair.setAttribute('aria-hidden','true')
      node(pair,'span','')
      node(pair,'span','')
    }
  }
  function render() {
    const last = step === slides.length - 1
    const [title, sentence] = slides[step]
    dialog.classList.toggle('changes', changesOpen)
    dialog.classList.toggle('blind', !!blind && !changesOpen)
    heading.textContent = changesOpen ? 'What’s new in v2.0.0' : title
    body.textContent = changesOpen ? 'Switch workspaces at the top or, on a phone, along the bottom.' : sentence
    body.hidden = picture.hidden = changesOpen && refined
    summary.hidden = !changesOpen
    summary.replaceChildren()
    const rows = calendar ? [...updates,actionRow[mode()]] : refined ? updates : changes.slice(0, long ? 5 : 3)
    if (changesOpen) for (const [label, detail] of rows) {
      const parent = refined ? node(summary,'div','') : summary
      const title = node(parent,'dt','',label)
      if (refined) {
        const thumb = node(title,'img','')
        thumb.alt = ''
        thumb.draggable = false
        thumb.onerror = () => { thumb.hidden = true }
      }
      node(parent,'dd','',detail)
    }
    note.hidden = !last || changesOpen
    skip.hidden = !!news
    progress.hidden = changesOpen
    const count = 'Step ' + (step + 1) + ' of ' + slides.length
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
    stop()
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
    if (moving()) {
      running = picture.animate([
        { transform:'translateX('+delta*6+'px)', opacity:.75 },
        { transform:'none', opacity:1 },
      ], { duration:180, easing:'ease-out' })
    }
    if (design === 'b' && delta > 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      picture.animate([{ transform:'translateX(10px)' }, { transform:'none' }], { duration:180, easing:'ease-out' })
    }
  }
  next.onclick = () => {
    if (leaving) return
    if (depth === 2) {
      leaving = true
      history.back()
    } else if (changesOpen || step === slides.length - 1) leave()
    else move(1)
  }
  prev.onclick = () => move(-1)
  more.onclick = () => {
    if (changesOpen || leaving) return
    savedScroll = main.scrollTop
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
    if (depth === 1 && event.state?.studyDepth === 2) {
      history.back()
      return
    }
    if (depth === 1 && event.state?.studyDepth === 1) return
    if (depth === 2 && event.state?.studyDepth === 1) {
      depth = 1
      leaving = changesOpen = false
      render()
      main.scrollTop = savedScroll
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
