import { markerKey, welcome } from './eligibility.mjs'

const controls = 'pr19g-tour:controls'
const marker = markerKey()
const reset = () => {
  localStorage.removeItem(marker)
  sessionStorage.removeItem(marker)
}

function lab(form) {
  form.querySelector('[type=button]').onclick = () => {
    reset()
    form.querySelector('output').value = 'Welcome marker removed.'
  }
  form.onsubmit = event => {
    event.preventDefault()
    const { visit, route, ...settings } = Object.fromEntries(new FormData(form))
    if (['new','upgrade','suppressed','deferred'].includes(visit)) reset()
    if (visit === 'suppressed') localStorage.setItem(marker, '1')
    sessionStorage.setItem(controls, JSON.stringify({ ...settings, visit }))
    location.assign(route)
  }
}

function planner() {
  const { visit, option, blind, long, motion, cue } = JSON.parse(sessionStorage.getItem(controls) || '{}')
  const design = ['a','b','c','h','5','6','7'].includes(option) ? option : 'c'
  // Apply the chosen scenario on launch only. A reload is an ordinary visit.
  if (visit && visit !== 'repeat' && visit !== 'denied') {
    sessionStorage.setItem(controls, JSON.stringify({ option, blind, long, motion, cue, visit:'repeat' }))
  }
  const initial = location.href
  // Forward and refresh can encounter an expired, same-document entry.
  // Unwind just its own depth, without remounting the tour or changing the URL.
  function expired() {
    const depth = history.state?.studyDepth
    if ((depth === 1 || depth === 2) && !document.querySelector('dialog.tour')) {
      history.go(-depth)
      return true
    }
    return false
  }
  window.addEventListener('popstate', expired)
  expired()
  const launcher = () => document.querySelector('header button:is([aria-label="More options"], [aria-label="About"])')
  const current = () => document.querySelector('nav [aria-current=page]')
  let interrupted = false
  const input = new AbortController()
  for (const event of ['pointerdown','keydown','wheel','pagehide','hashchange']) {
    window.addEventListener(event, () => { interrupted = true }, { capture: true, signal: input.signal })
  }
  const available = () => !document.hidden && !document.querySelector('[role=dialog],dialog[open],[role=menu]')
  window.addEventListener('popstate', () => { if (location.href !== initial) interrupted = true }, { signal: input.signal })
  window.addEventListener('visibilitychange', () => { if (document.hidden) interrupted = true }, { signal: input.signal })
  const ready = () => available() && !interrupted && initial === location.href && !document.querySelector('[role=alert]')
  const open = (manual, news, canShow, target) => welcome({
    route: location.pathname + location.search + location.hash,
    manual, blocked: !manual && visit === 'deferred', canShow,
    storage: visit === 'denied' ? () => { throw Error('Simulated denial') } : undefined,
    async show() {
      const { present } = await import('./dialog.mjs')
      return canShow() && present({ design, blind, long, motion, cue, news, target })
    },
  })

  // Isolated adapter only. Use the existing About lifetime and close button.
  let pending
  let started = false
  const observer = new MutationObserver(sync)
  function sync() {
    const about = document.querySelector('[aria-labelledby=model-info-heading]')
    if (about && !about.querySelector('.replays') && about.querySelector('a[href^="/commnet"]')) {
      const links = document.createElement('div')
      links.className = 'replays'
      for (const text of ['Welcome tour', 'What’s new']) {
        const button = document.createElement('button')
        button.textContent = text
        button.onclick = () => {
          if (pending) return
          pending = { news: text !== 'Welcome tour', href: location.href }
          about.querySelector('.MuiDialogActions-root button').click()
        }
        links.append(button)
      }
      about.querySelector('#model-info-heading').after(links)
    }
    if (!about && pending) {
      const { href, news } = pending
      pending = null
      const valid = () => available() && location.href === href &&
        (document.activeElement === document.body || document.activeElement === launcher())
      if (valid()) void open(true, news, valid, launcher)
    }
    if (started || !launcher() || !current() || (location.pathname === '/' && !document.querySelector('[aria-label="Mission actions"]'))) return
    started = true
    const manual = ['news','manual'].includes(visit)
    void open(manual, visit === 'news', ready, current).then(outcome => {
      input.abort()
      document.documentElement.dataset.study = outcome
    })
  }
  observer.observe(document.body, { childList: true, subtree: true })
  sync()
}

if (location.pathname === '/study') lab(document.querySelector('form'))
else {
  const style = document.createElement('link')
  style.rel = 'stylesheet'
  style.href = '/tour.css'
  document.head.append(style)
  planner()
}
