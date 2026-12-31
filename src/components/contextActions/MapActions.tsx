import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Box, Button, Modal } from '@mui/material'
import MoreHoriz from '@mui/icons-material/MoreHoriz'
import CloseRounded from '@mui/icons-material/CloseRounded'
import { surfaces } from '../../theme'
import { follow, type ActionHost, type ActionPage } from './model'
import { geometry, glyph, hits, markers, point, sameRevision, type Bounds, type Marker } from './geometry'
import ActionPanel from './ActionPanel'

interface Invocation {
  anchor: Bounds
  candidates: Marker[]
  subjects: Bounds[]
  revision: readonly unknown[]
  origin: Marker | HTMLButtonElement
  valid: () => boolean
  path: string[]
  page: ActionPage
  returnKey?: string
}

function choices(host: ActionHost, candidates: Marker[]): ActionPage | undefined {
  if (candidates.length === 1) return host.resolve(candidates[0]!.dataset.actionKey)
  const commands = candidates.flatMap(marker => {
    const key = marker.dataset.actionKey
    const page = host.resolve(key)
    return page ? [{ key, label: page.title, next: () => page }] : []
  })
  if (commands.length) return { title: 'Choose a target', detail: 'These markers overlap.', commands }
}

function ordinary(event: MouseEvent) {
  return !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey
}

function visible(el: Element | null): el is HTMLElement | SVGElement {
  return !!el?.isConnected && !el.closest('[hidden],[inert],[aria-hidden="true"]') &&
    !!el.getClientRects().length && getComputedStyle(el).visibility === 'visible'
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

interface Props {
  svg: RefObject<SVGSVGElement | null>
  host: ActionHost
  compactLabel?: boolean
}

export default function MapActions({ svg, host, compactLabel }: Props) {
  const button = useRef<HTMLButtonElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [invocation, setInvocation] = useState<Invocation>()
  const [picking, setPicking] = useState<readonly unknown[]>()
  const armed = !!picking
  const returning = useRef<Element | null>(null)
  const press = useRef<{ target: Element | null; x: number; y: number; valid: () => boolean } | null>(null)
  const executed = useRef<Invocation | null>(null)

  function dismiss(item: Invocation, focus = true) {
    if (focus) returning.current = item.candidates.length > 1
      ? item.candidates.find(el => el.dataset.actionKey === item.path[0]) ?? item.origin : item.origin
    setInvocation(current => current === item ? undefined : current)
  }

  function snapshot(map: SVGSVGElement) {
    const bounds = geometry(map)
    const url = location.href
    return () => svg.current === map && map.isConnected && url === location.href &&
      host.valid() && sameRevision(bounds, geometry(map))
  }

  function open(map: SVGSVGElement, candidates: Marker[], anchor: Bounds, origin: Invocation['origin']) {
    if (!candidates.length) return false
    const page = choices(host, candidates)
    if (!page || !host.valid()) return false
    press.current = null
    const current = snapshot(map)
    const valid = () => current() && candidates.every(el => el.isConnected && map.contains(el))
    returning.current = null
    executed.current = null
    setPicking(undefined)
    setInvocation({ anchor, candidates, subjects: candidates.map(glyph), revision: host.revision, origin, valid, path: [], page })
    return true
  }

  function behind(event: MouseEvent) {
    const foremost = document.elementsFromPoint(event.clientX, event.clientY)
      .find(el => !layer.current?.parentElement?.contains(el))
    return markerAt(svg.current, foremost ?? null)
  }

  function remember(event: PointerEvent, marker: Marker | null) {
    const map = svg.current
    if (!map) return
    const valid = snapshot(map)
    const revision = host.revision
    press.current = { target: marker, x: event.clientX, y: event.clientY, valid: () =>
      !!marker?.isConnected && valid() && sameRevision(revision, latest.current.host.revision) }
  }

  function request(event: MouseEvent, marker: Marker | null) {
    const map = svg.current
    const down = press.current
    press.current = null
    if (!map || !marker || !ordinary(event) || (down && (down.target !== marker || !down.valid()))) return false
    const { clientX: x, clientY: y } = event
    const keyboard = !down && event.button !== 2 && document.activeElement === marker
    if (!open(map, keyboard ? [marker] : hits(map, marker, x, y), keyboard ? glyph(marker) : point(x, y), marker)) return false
    event.preventDefault()
    event.stopPropagation()
    return true
  }

  const latest = useRef({ host, armed, remember, request, open })
  useLayoutEffect(() => {
    latest.current = { host, armed, remember, request, open }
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
      if (event.isPrimary && event.button === 0) press.current = null
      if (!event.isPrimary && press.current) cancel()
      if (event.button === 2) owner.remember(event, markerAt(svg.current, event.target))
      else if (owner.armed && event.button === 0 && ordinary(event)) {
        const marker = markerAt(svg.current, event.target)
        if (!event.isPrimary) cancel()
        else if (marker) {
          owner.remember(event, marker)
          event.stopPropagation()
        }
      }
    }
    function cancel() {
      if (press.current) press.current.valid = () => false
    }
    function moved(event: PointerEvent) {
      const start = press.current
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 5) cancel()
    }
    function lost(event: PointerEvent) {
      // Implicit touch capture also ends after a successful tap, before click.
      if (event.buttons) cancel()
    }
    function context(event: MouseEvent) {
      latest.current.request(event, markerAt(svg.current, event.target))
    }
    function pick(event: MouseEvent) {
      if (!ordinary(event)) return
      if (!latest.current.armed) {
        if (press.current && !press.current.valid()) {
          event.preventDefault()
          event.stopPropagation()
        }
        press.current = null
        return
      }
      const marker = markerAt(svg.current, event.target)
      if (!marker) return
      event.stopPropagation()
      event.preventDefault()
      const start = press.current
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 5 ||
        !latest.current.request(event, marker)) setPicking(undefined)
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
      if (press.current) press.current.valid = () => false
      if (invocation) dismiss(invocation)
      setPicking(undefined)
    }
    function check() {
      if (!sameRevision(revision, latest.current.host.revision) || (invocation && !invocation.valid())) invalidate()
    }
    function scroll(event: Event) {
      if (!(event.target instanceof Node && layer.current?.contains(event.target))) invalidate()
    }
    function escape(event: KeyboardEvent) {
      if (armed && event.key === 'Escape') {
        event.stopPropagation()
        event.preventDefault()
        setPicking(undefined)
        button.current?.focus({ preventScroll: true })
      }
    }
    const observer = new ResizeObserver(check)
    observer.observe(map)
    const mutation = new MutationObserver(check)
    mutation.observe(map, { attributes: true, attributeFilter: ['viewBox', 'data-camera'], childList: true })
    window.addEventListener('resize', check)
    window.visualViewport?.addEventListener('resize', check)
    window.visualViewport?.addEventListener('scroll', check)
    window.addEventListener('scroll', scroll, true)
    window.addEventListener('popstate', invalidate)
    window.addEventListener('blur', invalidate)
    window.addEventListener('keydown', escape, true)
    return () => {
      observer.disconnect()
      mutation.disconnect()
      window.removeEventListener('resize', check)
      window.visualViewport?.removeEventListener('resize', check)
      window.visualViewport?.removeEventListener('scroll', check)
      window.removeEventListener('scroll', scroll, true)
      window.removeEventListener('popstate', invalidate)
      window.removeEventListener('blur', invalidate)
      window.removeEventListener('keydown', escape, true)
    }
  }, [invocation, armed, picking, svg, host.revision])

  function navigate(item: Invocation, key?: string) {
    if (!sameRevision(item.revision, host.revision) || !item.valid() || executed.current === item) return dismiss(item, false)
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
    else if (command.run && button.current) {
      executed.current = item
      dismiss(item)
      command.run(button.current)
    }
  }

  const index = invocation && invocation.candidates.length > 1
    ? Math.max(0, invocation.candidates.findIndex(el => el.dataset.actionKey === invocation.path[0])) : 0
  const candidate = invocation?.candidates[index]
  const label = armed ? 'Cancel picking a target' : invocation ? 'Actions for ' + invocation.page.title :
    host.selected ? 'Actions for ' + host.selected.label : 'Actions · Choose a target'
  return <>
    <Button ref={button} data-map-actions="" data-picking={armed || undefined} size="small" aria-label={label} title={label}
      aria-haspopup="dialog" aria-expanded={!!invocation} aria-pressed={armed}
      onClick={event => {
        if (armed) return setPicking(undefined)
        const map = svg.current
        const current = host.selected
        const marker = map && current && markers(map).find(el => el.dataset.actionKey === current.key)
        if (map && marker && open(map, [marker], event.currentTarget.getBoundingClientRect(), event.currentTarget)) return
        setPicking(host.revision)
      }}
      sx={{ minWidth: 44, minHeight: 44, gap: .5, px: compactLabel ? .5 : 1, whiteSpace: 'nowrap',
        bgcolor: armed ? surfaces.selected : surfaces.control, color: armed ? 'primary.light' : 'text.primary' }}>
      {armed ? <CloseRounded fontSize="small" /> : <MoreHoriz fontSize="small" />}
      {!compactLabel && (armed ? 'Pick target' : 'Actions')}
    </Button>
    {invocation && candidate && <Modal open hideBackdrop disableRestoreFocus disableAutoFocus
      onClose={() => dismiss(invocation)}>
      <Box ref={layer} tabIndex={-1}
        onPointerDown={event => {
          if (event.target === event.currentTarget && event.button === 2) remember(event.nativeEvent, behind(event.nativeEvent))
        }}
        onPointerCancel={() => { if (press.current) press.current.valid = () => false }}
        onClick={event => {
          event.stopPropagation()
          if (event.target === event.currentTarget) dismiss(invocation)
        }}
        onContextMenu={event => {
          if (!request(event.nativeEvent, behind(event.nativeEvent))) dismiss(invocation)
        }}
        sx={{ position: 'fixed', inset: 0, outline: 'none', padding: 'calc(10px + env(safe-area-inset-top)) calc(10px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(10px + env(safe-area-inset-left))' }}>
        <ActionPanel page={invocation.page} anchor={invocation.anchor} subject={invocation.subjects[index]!}
          target={candidate.dataset.actionKey} returnKey={invocation.returnKey}
          close={() => dismiss(invocation)} choose={key => navigate(invocation, key)}
          pick={invocation.origin instanceof HTMLButtonElement && !invocation.path.length ? () => {
            dismiss(invocation)
            setPicking(host.revision)
          } : undefined}
          back={invocation.path.length ? () => navigate(invocation) : undefined} />
      </Box>
    </Modal>}
  </>
}
