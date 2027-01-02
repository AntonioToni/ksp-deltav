import { createPortal } from 'react-dom'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Box, Button, Modal, Popper } from '@mui/material'
import MoreHoriz from '@mui/icons-material/MoreHoriz'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { surfaces } from '../../theme'
import { follow, type ActionHost, type ActionPage, type MapLocation } from './model'
import { geometry, glyph, hits, markers, point, sameRevision, type Bounds, type Marker } from './geometry'
import ActionPanel from './ActionPanel'

type Invocation = {
  anchor: Bounds
  revision: readonly unknown[]
  valid: () => boolean
  page: ActionPage
} & ({
  kind: 'objects'
  candidates: Marker[]
  subjects: Bounds[]
  origin: Marker | HTMLButtonElement
  path: string[]
  returnKey?: string
} | {
  kind: 'location'
  origin: SVGSVGElement
  guide: MapLocation['guide']
})

function choices(host: ActionHost, candidates: Marker[]): ActionPage | undefined {
  if (candidates.length === 1) return host.resolve(candidates[0]!.dataset.actionKey)
  const commands = candidates.flatMap(marker => {
    const key = marker.dataset.actionKey
    const page = host.resolve(key)
    return page ? [{ key, label: page.title, next: () => page }] : []
  })
  if (commands.length) return { title: 'Choose a target', detail: 'These markers overlap.', commands }
}

function ordinary(event: MouseEvent | KeyboardEvent) {
  return !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey
}

function visible(el: Element | null): el is HTMLElement | SVGElement {
  return !!el?.isConnected && !el.closest('[hidden],[inert],[aria-hidden="true"]') &&
    !!el.getBoundingClientRect().width && getComputedStyle(el).visibility === 'visible'
}

function restore(origin: Element, fallback: HTMLButtonElement | null, map: SVGSVGElement | null) {
  const focused = document.activeElement
  if (focused !== document.body && visible(focused)) return
  const destination = [origin, fallback, map].find(visible)
  if (destination) {
    // Programmatic focus return must not reveal/pan a keyboard-selected node.
    destination.dataset.actionReturn = ''
    destination.focus({ preventScroll: true })
    delete destination.dataset.actionReturn
  }
}

function markerAt(svg: SVGSVGElement | null, target: EventTarget | null) {
  const marker = target instanceof Element && target.closest<Marker>('g[data-action-key]')
  return marker && svg?.contains(marker) ? marker : null
}

const dragThreshold = 5

interface Press {
  target: Marker | SVGSVGElement | null
  pickerId?: number
  x: number
  y: number
  valid?: () => boolean
}

interface Props {
  svg: RefObject<SVGSVGElement | null>
  host: ActionHost
  touch: boolean
}

export default function MapActions({ svg, host, touch }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [invocation, setInvocation] = useState<Invocation>()
  const [picking, setPicking] = useState<readonly unknown[]>()
  const armed = !!picking
  const returning = useRef<Element | null>(null)
  const press = useRef<Press | null>(null)
  const executed = useRef<Invocation | null>(null)

  function dismiss(item: Invocation, focus = true) {
    if (focus) returning.current = item.kind === 'objects' && item.candidates.length > 1
      ? item.candidates.find(el => el.dataset.actionKey === item.path[0]) ?? item.origin : item.origin
    setInvocation(current => current === item ? undefined : current)
  }

  function snapshot(map: SVGSVGElement, locationHit = false) {
    const bounds = geometry(map, locationHit)
    const url = location.href
    return () => svg.current === map && map.isConnected && url === location.href &&
      host.valid() && sameRevision(bounds, geometry(map, locationHit))
  }

  function open(map: SVGSVGElement, candidates: Marker[], anchor: Bounds, origin: Marker | HTMLButtonElement) {
    if (!candidates.length) return false
    const page = choices(host, candidates)
    if (!page || !host.valid()) return false
    cancelPress()
    const current = snapshot(map)
    const valid = () => current() && candidates.every(el => el.isConnected && map.contains(el))
    returning.current = null
    executed.current = null
    setPicking(undefined)
    setInvocation({ kind: 'objects', anchor, candidates, subjects: candidates.map(glyph), revision: host.revision, origin, valid, path: [], page })
    return true
  }

  function behind(event: MouseEvent) {
    const foremost = document.elementsFromPoint(event.clientX, event.clientY)
      .find(el => !layer.current?.parentElement?.contains(el))
    return subject(foremost ?? null)
  }

  // Only the SVG itself is background. In particular a painted track, a
  // transparent link hit path or another overlay cannot fall through to it.
  function subject(target: EventTarget | null) {
    return target === svg.current && host.locate ? svg.current : markerAt(svg.current, target)
  }

  function remember(event: PointerEvent, marker: Press['target']) {
    const map = svg.current
    if (!map) return
    const valid = snapshot(map, marker === map)
    const revision = host.revision
    const key = marker?.dataset.actionKey
    press.current = {
      target: marker, pickerId: event.button === 0 ? event.pointerId : undefined,
      x: event.clientX, y: event.clientY,
      valid: () => ordinary(event) && (marker !== map || event.pointerType !== 'touch') &&
        !!marker?.isConnected && marker.dataset.actionKey === key && valid() &&
        sameRevision(revision, latest.current.host.revision),
    }
  }

  // Invalidating a pick must not give its pending click back to the map.
  function cancelPress() {
    if (press.current) press.current.valid = undefined
  }

  function request(event: MouseEvent, marker: Press['target']) {
    const map = svg.current
    const down = press.current
    press.current = null
    if (!map || !marker || !ordinary(event) || (down && (down.target !== marker || !down.valid?.()))) return false
    const { clientX: x, clientY: y } = event
    if (marker instanceof SVGSVGElement) {
      // A real secondary press is required. Neither a keyboard menu nor a
      // touch compatibility event supplies an intentional location.
      if (!down || down.pickerId !== undefined || event.button !== 2 || !host.valid() || armed) return false
      const proposal = host.locate?.(map, { x, y })
      if (!proposal) return false
      returning.current = null
      executed.current = null
      setInvocation({ kind: 'location', ...proposal, origin: map, anchor: point(x, y),
        revision: host.revision, valid: snapshot(map, true) })
    } else {
      const keyboard = !down && event.button !== 2 && document.activeElement === marker
      if (!open(map, keyboard ? [marker] : hits(map, marker, x, y), keyboard ? glyph(marker) : point(x, y), marker)) return false
    }
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  const latest = useRef({ host, armed, remember, request, open, subject })
  useLayoutEffect(() => {
    latest.current = { host, armed, remember, request, open, subject }
  })
  useEffect(() => {
    if (!invocation) executed.current = null
    if (returning.current && !invocation) {
      const origin = returning.current
      returning.current = null
      restore(origin, button.current, svg.current)
    }
  })

  useEffect(() => {
    const map = svg.current
    if (!map) return
    function down(event: PointerEvent) {
      const owner = latest.current
      const id = press.current?.pickerId
      if (id !== undefined && (!event.isPrimary || (id !== event.pointerId && map!.hasPointerCapture(id)))) {
        cancel()
        event.stopPropagation()
        return
      }
      if (event.isPrimary && event.button === 0) press.current = null
      if (event.button === 2) owner.remember(event, owner.subject(event.target))
      else if (owner.armed && event.isPrimary && event.button === 0 && ordinary(event)) {
        const marker = markerAt(map, event.target)
        if (!marker) return
        owner.remember(event, marker)
        event.stopPropagation()
        // Keep the release on the SVG even if its marker or picker disappears.
        // Capture also observes movement outside the map and back.
        try { map!.setPointerCapture(event.pointerId) } catch { cancel() }
      }
    }
    function cancel() {
      cancelPress()
      if (press.current?.pickerId !== undefined) setPicking(undefined)
    }
    function moved(event: PointerEvent) {
      const start = press.current
      if (start?.valid && (!ordinary(event) ||
        Math.hypot(event.clientX - start.x, event.clientY - start.y) >= dragThreshold)) cancelPress()
    }
    function lost(event: PointerEvent) {
      // Normal capture release follows pointerup and precedes click.
      if (event.buttons) cancel()
    }
    function context(event: MouseEvent) {
      latest.current.request(event, latest.current.subject(event.target))
    }
    function pick(event: MouseEvent) {
      const start = press.current
      if (start?.pickerId === undefined || !event.detail) return
      if (event instanceof PointerEvent && event.pointerId !== start.pickerId) return
      event.stopPropagation()
      event.preventDefault()
      // Only a new primary down or the owned click ends ownership. Escape,
      // changed modifiers and stale geometry can only cancel activation.
      if (latest.current.armed && start.valid && ordinary(event) &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) < dragThreshold) {
        const marker = markerAt(map, document.elementFromPoint(event.clientX, event.clientY))
        if (latest.current.request(event, marker)) return
      }
      press.current = null
      setPicking(undefined)
      if (document.hasFocus() && (document.activeElement === start.target || document.activeElement === map)) {
        button.current?.focus({ preventScroll: true })
      }
    }
    function key(event: KeyboardEvent) {
      const marker = markerAt(svg.current, event.target)
      if (!map || !marker || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return
      if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10') ||
        (latest.current.armed && (event.key === 'Enter' || event.key === ' '))) {
        if (latest.current.open(map, [marker], glyph(marker), marker)) {
          event.preventDefault()
          event.stopPropagation()
        }
      }
    }
    map.addEventListener('pointerdown', down, true)
    map.addEventListener('pointercancel', cancel)
    map.addEventListener('pointermove', moved)
    map.addEventListener('lostpointercapture', lost)
    map.addEventListener('contextmenu', context)
    map.addEventListener('click', pick, true)
    map.addEventListener('keydown', key, true)
    return () => {
      map.removeEventListener('pointerdown', down, true)
      map.removeEventListener('pointercancel', cancel)
      map.removeEventListener('pointermove', moved)
      map.removeEventListener('lostpointercapture', lost)
      map.removeEventListener('contextmenu', context)
      map.removeEventListener('click', pick, true)
      map.removeEventListener('keydown', key, true)
    }
  }, [svg])

  useEffect(() => {
    if (!invocation && !armed) return
    const map = svg.current!
    const revision = invocation?.revision ?? picking!
    function invalidate() {
      cancelPress()
      if (invocation) dismiss(invocation)
      setPicking(undefined)
    }
    function check() {
      const held = press.current
      if (!sameRevision(revision, latest.current.host.revision) || (invocation && !invocation.valid()) ||
        (held?.pickerId !== undefined && held.valid && !held.valid())) invalidate()
    }
    // A modal above an armed picker owns its own scrolling and Escape.
    function inOverlay(event: Event) {
      const dialog = event.target instanceof Element && event.target.closest('[aria-modal="true"]')
      return dialog && !dialog.contains(map)
    }
    function scroll(event: Event) {
      if (armed && inOverlay(event)) return
      if (!(event.target instanceof Node && layer.current?.contains(event.target))) invalidate()
    }
    function otherContact(event: PointerEvent) {
      const id = press.current?.pickerId
      if (id !== undefined && id !== event.pointerId && map.hasPointerCapture(id)) invalidate()
    }
    function pickerKey(event: KeyboardEvent) {
      if (inOverlay(event)) return
      if (armed && !ordinary(event)) cancelPress()
      if (armed && event.key === 'Escape') {
        event.stopPropagation()
        event.preventDefault()
        invalidate()
        button.current?.focus({ preventScroll: true })
      }
    }
    check()
    const observer = new ResizeObserver(check)
    observer.observe(map)
    const mutation = new MutationObserver(check)
    mutation.observe(map, { attributes: true, attributeFilter: ['viewBox', 'data-camera'], childList: true })
    window.addEventListener('resize', check)
    window.visualViewport?.addEventListener('resize', check)
    window.visualViewport?.addEventListener('scroll', check)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('popstate', invalidate)
    document.addEventListener('visibilitychange', invalidate)
    window.addEventListener('blur', invalidate)
    if (armed) window.addEventListener('pointerdown', otherContact, true)
    window.addEventListener('keydown', pickerKey, true)
    return () => {
      observer.disconnect()
      mutation.disconnect()
      window.removeEventListener('resize', check)
      window.visualViewport?.removeEventListener('resize', check)
      window.visualViewport?.removeEventListener('scroll', check)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('popstate', invalidate)
      document.removeEventListener('visibilitychange', invalidate)
      window.removeEventListener('blur', invalidate)
      window.removeEventListener('pointerdown', otherContact, true)
      window.removeEventListener('keydown', pickerKey, true)
    }
  }, [invocation, armed, picking, svg, host.revision])

  function navigate(item: Invocation, key?: string) {
    if (executed.current === item) return
    if (!sameRevision(item.revision, host.revision) || !item.valid()) return dismiss(item, item.kind === 'location')
    if (item.kind === 'location') {
      const command = item.page.commands.find(action => action.key === key)
      if (!host.locate || !command?.run || command.disabled) return dismiss(item)
      executed.current = item
      dismiss(item, false)
      command.run()
      return
    }
    const path = key === undefined ? item.path.slice(0, -1) : item.path
    const page = follow(choices(host, item.candidates), path)
    if (!page) return dismiss(item, false)
    if (key === undefined) {
      setInvocation({ ...item, page, path, returnKey: item.path.at(-1) })
      return
    }
    const command = page.commands.find(action => action.key === key)
    if (!command || command.disabled) return dismiss(item)
    if (command.next) setInvocation({ ...item, page: command.next(), path: [...path, key], returnKey: undefined })
    else if (command.handoff) {
      const marker = item.candidates.length === 1 ? item.candidates[0]
        : item.candidates.find(el => el.dataset.actionKey === item.path[0])
      const panel = layer.current?.querySelector('[data-context-panel]')
      if (!marker || !panel) return dismiss(item, false)
      // Capture the final subject and popup before the modal unmounts.
      // The receiving surface owns focus until its own dismissal.
      const subject = glyph(marker)
      const origin = item.origin instanceof HTMLButtonElement ? item.origin : marker
      const anchor = item.candidates.length === 1 && origin === marker && item.anchor.left === item.anchor.right ? item.anchor : subject
      executed.current = item
      dismiss(item, false)
      command.handoff({ origin, marker, anchor, subject, panel: panel.getBoundingClientRect() })
    } else if (command.run) {
      executed.current = item
      dismiss(item)
      command.run()
    }
  }

  const objects = invocation?.kind === 'objects' ? invocation : undefined
  const index = objects && objects.candidates.length > 1
    ? Math.max(0, objects.candidates.findIndex(el => el.dataset.actionKey === objects.path[0])) : 0
  const candidate = objects?.candidates[index]
  const label = armed ? 'Cancel picking a target' : invocation ? 'Actions for ' + invocation.page.title :
    host.selected ? 'Actions for ' + host.selected.label : 'Actions · Choose a target'
  return <>
    <Button ref={button} data-map-actions="" data-keyboard-actions={!touch || undefined} data-picking={armed || undefined} size="small" aria-label={label} title={label}
      aria-haspopup="dialog" aria-expanded={!!invocation} aria-pressed={armed}
      aria-description={armed ? 'Pick a map marker or press Escape to cancel.' : 'Open map actions or choose a target.'}
      onClick={event => {
        if (armed) {
          cancelPress()
          return setPicking(undefined)
        }
        const map = svg.current
        const current = host.selected
        const marker = map && current && markers(map).find(el => el.dataset.actionKey === current.key)
        if (map && marker && open(map, [marker], event.currentTarget.getBoundingClientRect(), event.currentTarget)) return
        setPicking(host.revision)
      }}
      sx={{ minWidth: 44, width: 44, height: 44, p: 0,
        bgcolor: armed ? surfaces.selected : surfaces.control, color: armed ? 'primary.light' : 'text.primary',
        '&:focus-visible': { outline: '2px solid ' + surfaces.focus, outlineOffset: -2 },
        ...(!touch && {
          position: 'absolute', zIndex: 2,
          '&:not(:focus):not([data-picking])': {
            width: 0, minWidth: 0, height: 0, overflow: 'hidden', pointerEvents: 'none',
          },
        }),
      }}>
      {armed ? <CloseRounded fontSize="small" /> : <MoreHoriz fontSize="small" />}
    </Button>
    {armed && <Popper open anchorEl={() => button.current!} placement="top-end" sx={{ pointerEvents: 'none', zIndex: 2 }}>
      <Box role="status" sx={{ m: .5, py: .5, px: 1, bgcolor: surfaces.overlay, border: '1px solid',
        borderColor: 'divider', borderRadius: 1, color: 'text.primary', typography: 'body2' }}>
        Pick a marker or cancel
      </Box>
    </Popper>}
    {invocation?.kind === 'location' && createPortal(invocation.guide, invocation.origin)}
    {invocation && <Modal open hideBackdrop disableRestoreFocus disableAutoFocus
      onClose={() => dismiss(invocation)}>
      <Box ref={layer} tabIndex={-1}
        onPointerDown={event => {
          if (event.target === event.currentTarget && event.button === 2) remember(event.nativeEvent, behind(event.nativeEvent))
        }}
        onPointerCancel={cancelPress}
        onClick={event => {
          event.stopPropagation()
          if (event.target === event.currentTarget) dismiss(invocation)
        }}
        onContextMenu={event => {
          if (!request(event.nativeEvent, behind(event.nativeEvent))) dismiss(invocation)
        }}
        sx={{ position: 'fixed', inset: 0, outline: 'none', padding: 'calc(10px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(10px + env(safe-area-inset-left))' }}>
        <ActionPanel page={invocation.page} anchor={invocation.anchor} subject={objects?.subjects[index] ?? invocation.anchor}
          target={candidate?.dataset.actionKey} returnKey={objects?.returnKey}
          close={() => dismiss(invocation)} choose={key => navigate(invocation, key)}
          pick={objects?.origin instanceof HTMLButtonElement && !objects.path.length ? () => {
            dismiss(invocation)
            setPicking(host.revision)
          } : undefined}
          back={objects?.path.length ? () => navigate(invocation) : undefined} />
      </Box>
    </Modal>}
  </>
}
