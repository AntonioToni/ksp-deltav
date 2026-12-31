"""Only modify disposable git archives of the reviewed Signals implementation."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys

root = Path(sys.argv[1]).resolve(strict=True)
if any((p / '.git').exists() for p in (root, *root.parents)):
    raise SystemExit('Use git archive outside all worktrees.')
src = root / 'src'
entry = src / 'main.tsx'
if src.resolve() != src or entry.resolve() != entry or sha256(entry.read_bytes()).hexdigest() != 'aae8510af87f2e2053c69a68a5716a74a8baf9c24b7982d8e9879104db09b954':
    raise SystemExit('Expected the original main entry at 7e2a88a.')
study = src / 'study'
study.mkdir()
for name in ['Study.tsx', 'Spatial.tsx']:
    shutil.copyfile(Path(__file__).parent / name, study / name)


def patch(name, replacements):
    path = src / name
    if path.resolve() != path:
        raise SystemExit('Unexpected link')
    source = path.read_text()
    for old, new in replacements.items():
        if source.count(old) != 1:
            raise SystemExit('Expected one occurrence in ' + name + ': ' + old)
        source = source.replace(old, new)
    path.write_text(source)


patch('main.tsx', {"import App from './App'": "import App from './study/Study'"})
patch('workspaces/Signals.tsx', {
    "import { readRelayModePreference, writeRelayModePreference, type RelayMode }": "import { type RelayMode }",
    'useState(readRelayModePreference)': "useState<RelayMode>('basic')",
    '    writeRelayModePreference(next)': '',
})

patch('components/signals/SignalInspectionBar.tsx', {
    'import { useEffect,': """import { variant } from '../../study/Spatial'
import { useEffect,""",
    '          <Stack direction="row" data-testid="signal-window-bounds"': '''          {playing && variant !== 'control' && <Typography role="status" sx={{ ...readout, gridColumn: '1 / -1' }}>
            Pause playback to pick an orbital relay location.
          </Typography>}
          <Stack direction="row" data-testid="signal-window-bounds"''',
})

# One validator and the original constructor/commit. Keep the unrounded fields.
patch('components/InterplanetaryPlanner.tsx', {
    'import OrbitalRelayPlacement': """import { variant, running } from '../study/Spatial'
import OrbitalRelayPlacement""",
    '    if (!scheduleSweep) return': '''    if (!scheduleSweep) return
    performance.mark('review:sweep')''',
    '<Button ref={placementButton} size="small" sx={signalAction}': '''<Button ref={placementButton} size="small"
            sx={variant !== 'control' && navigator.maxTouchPoints ? { ...signalAction, minHeight: 44 } : signalAction}''',
    '    const placementProps = {': """    const reason = placementProblem ?? (slots <= 0 ? 'All three relay slots are in use.'
      : !placementAntennas.length ? 'No compatible relay antenna.'
      : planningError || firstMissing || receiverNeedsRelay ? 'Resolve antenna settings in Setup.'
      : geometry !== 'actual' || !datedWorkspace || scene?.circular ? 'Use actual orbits and an in-game date before picking a point.'
      : !utToGameDate(selectedUT, calendar) ? 'Choose a valid date.' : undefined)
    const spatial = variant !== 'control' && !reason && !editingSpacing && !editingPlacement && !orbitTransition &&
      region && !('error' in region) && regionOrigin && scene ? {
        numeric: () => beginPlacement(),
        evaluate(point: { x: number; y: number }) {
          const values = placementAtPoint({ session: placementSession, radius: '', angle: '', count: 1,
            changed: false, antenna: '' }, point, regionOrigin)
          const result = previewRelayConstellation(region, pack.id, values.radiusM, values.angleRad, selectedUT, 1, scene.positions)
          const relay = result.relays?.[0]
          return {
            parent: nameFor(region.parent.id), date: formatGameTime(selectedUT),
            radius: values.radius, angle: values.angle, problem: result.error,
            period: relay && periodDuration(relay.periodS),
            projected: relay && { point: relay.point, origin: regionOrigin, radiusM: relay.orbit.radiusM },
            edit: () => beginPlacement(undefined, point, regionOrigin),
          }
        },
      } : undefined
    const placementProps = {
      spatial,""",
    'onClick={() => editingPlacement || orbitTransition ? finishPlacement() : beginPlacement()}': """onClick={event => {
            if (editingPlacement || orbitTransition) return finishPlacement()
            const map = event.currentTarget.closest('[data-testid="signal-orbit-card"]')?.querySelector('svg[data-camera]')
            if (spatial && map && event.detail && navigator.maxTouchPoints && !running()) {
              map.dispatchEvent(new CustomEvent('placement-method', { detail: event.currentTarget }))
            } else beginPlacement()
          }}""",
    '      sharedTrackIds: spacingGroup': """      hint: variant !== 'control' && !editingPlacement && !editingSpacing && !orbitTransition ? reason : undefined,
      sharedTrackIds: spacingGroup""",
    'status={preview?.[0] ? `Period': """status={preview?.[0] ? `${variant === 'control' ? '' : formatGameTime(selectedUT) + ' · '}Period""",
})

patch('components/signals/SignalOrbitMap.tsx', {
    'import MapActions': """import type { Projection } from '../../study/Spatial'
import MapActions""",
    '    controls: ReactNode': """    spatial?: Pick<Projection, 'evaluate' | 'numeric'>
    hint?: string
    controls: ReactNode""",
    '    {scene ? <>': """    {placement?.hint && <Typography sx={{ ...signalType.caption, px: 1.25, pb: 1 }} color="warning.light">
      {placement.hint}</Typography>}
    {scene ? <>""",
    'touch={touch} host={{ ...actions,': """touch={touch} spatial={placement?.spatial && {
            ...placement.spatial, worldAt, project, scale,
            move(at, zoomIn) {
              const zoom = zoomIn ? capZoom(camera.zoom * 2) : camera.zoom
              const center = { x: at.x - width / 2, y: at.y - height / 2 }
              const factor = zoom / camera.zoom
              setCamera({ zoom,
                x: (zoomIn ? center.x : 0) + (camera.x - center.x) * factor,
                y: (zoomIn ? center.y : 0) + (camera.y - center.y) * factor })
            },
          }} host={{ ...actions,""",
})

# Reuse one real B+ layer, focus owner, stale guards and retargeting backdrop.
patch('components/contextActions/MapActions.tsx', {
    "import ActionPanel": """import { locate, running, startPick, variant, type LocationPage, type Projection } from '../../study/Spatial'
import ActionPanel""",
    '  origin: Marker | HTMLButtonElement': """  location?: LocationPage
  origin: Marker | HTMLButtonElement | SVGSVGElement""",
    '  pickerId?: number': '  pickerId?: number\n  pointPress?: boolean',
    '      target: marker, pickerId:': '      target: marker, pointPress: placing && blankAtPress, pickerId:',
    '  touch: boolean': '  touch: boolean\n  spatial?: Projection',
    'MapActions({ svg, host, touch }': 'MapActions({ svg, host, touch, spatial }',
    '  const armed = !!picking': """  const [placing, setPlacing] = useState(false)
  const armed = !!picking
  function stopPoint() {
    setPlacing(false)
    setPicking(undefined)
  }
  function armPoint() {
    setPlacing(true)
    setPicking(host.revision)
    svg.current?.focus({ preventScroll: true })
  }
  function method(origin: HTMLButtonElement) {
    const map = svg.current
    if (!map || !spatial || !host.valid() || running()) return
    const anchor = origin.getBoundingClientRect()
    const page = startPick(armPoint, spatial.numeric)
    setInvocation({ anchor, candidates: [], subjects: [anchor], revision: host.revision, origin,
      valid: snapshot(map), path: [], page, location: page })
  }""",
    '    setPicking(undefined)\n    setInvocation({ anchor, candidates,': '    stopPoint()\n    setInvocation({ anchor, candidates,',
    '    return markerAt(svg.current, foremost ?? null)': """    return foremost
  }

  function blank(event: MouseEvent) {
    const map = svg.current
    const target = map?.contains(event.target as Node) ? event.target : behind(event)
    return target === map
  }

  function openPoint(event: MouseEvent, map: SVGSVGElement) {
    if (!spatial || !host.valid() || !blank(event) || (armed && !placing)) return false
    const { clientX: x, clientY: y } = event
    const page = locate(map, spatial, x, y)
    if (!page) return false
    event.preventDefault()
    event.stopPropagation()
    stopPoint()
    returning.current = null
    executed.current = null
    if (placing && event.button === 0 && variant === 'a' && page.accept) {
      page.accept()
      return true
    }
    const retry = page.commands.find(c => c.key === 'retry')
    if (retry && placing) retry.run = armPoint
    const anchor = point(x, y)
    setInvocation({ anchor, candidates: [], subjects: [anchor], revision: host.revision, origin: map,
      valid: snapshot(map), path: [], page, location: page })
    return true""",
    'valid: () => !!marker?.isConnected && marker.dataset.actionKey === key && valid() &&': """valid: () => (marker ? marker.isConnected && marker.dataset.actionKey === key :
        !!spatial && blankAtPress) && valid() &&""",
    '    const key = marker?.dataset.actionKey': '    const key = marker?.dataset.actionKey\n    const blankAtPress = !marker && !!spatial && blank(event)',
    'if (!map || !marker || !ordinary(event) || (down && (down.target !== marker || !down.valid?.()))) return false': """if (!map || !ordinary(event) || (down && (down.target !== marker || !down.valid?.()))) return false
    if (!marker) return !!down && (event.button === 2 || placing) && openPoint(event, map)""",
    'useRef({ host, armed, remember, request, open })': 'useRef({ host, armed, placing, method, remember, request, open })',
    'latest.current = { host, armed, remember, request, open }': 'latest.current = { host, armed, placing, method, remember, request, open }',
    '        if (!marker) return\n        owner.remember(event, marker)': """        if (owner.placing) {
          if (event.target === map) owner.remember(event, null)
          else {
            stopPoint()
            event.preventDefault()
            event.stopPropagation()
            if (event.target instanceof Element) map?.setPointerCapture(event.pointerId)
          }
          // Let the existing map own pan and pinch. A moved or cancelled
          // press can no longer resolve into a point.
          return
        }
        if (!marker) return
        owner.remember(event, marker)""",
    '      if (id !== undefined && (!event.isPrimary': '''      if (press.current?.pointPress && !event.isPrimary) {
        cancel()
        return
      }
      if (id !== undefined && (!event.isPrimary''',
    '    function down(event: PointerEvent)': """    function chooseMethod(event: Event) {
      if (event instanceof CustomEvent && event.detail instanceof HTMLButtonElement) latest.current.method(event.detail)
    }
    function down(event: PointerEvent)""",
    "    map.addEventListener('pointerdown'": "    map.addEventListener('placement-method', chooseMethod)\n    map.addEventListener('pointerdown'",
    "      map.removeEventListener('pointerdown'": "      map.removeEventListener('placement-method', chooseMethod)\n      map.removeEventListener('pointerdown'",
    'if (press.current?.pickerId !== undefined) setPicking(undefined)': 'if (press.current?.pickerId !== undefined) stopPoint()',
    '      press.current = null\n      setPicking(undefined)': '      press.current = null\n      stopPoint()',
    '      if (invocation) dismiss(invocation)\n      setPicking(undefined)': '      if (invocation) dismiss(invocation)\n      stopPoint()',
    '        button.current?.focus({ preventScroll: true })\n      }\n    }\n    const observer': """        if (placing) map.focus({ preventScroll: true })
        else button.current?.focus({ preventScroll: true })
      }
    }
    const observer""",
    'const page = follow(choices(host, item.candidates), path)': """if (item.location && (!spatial || running())) return dismiss(item)
    const page = item.location ?? follow(choices(host, item.candidates), path)""",
    '    <Button ref={button}': """    {placing && <Button aria-label="Tap empty space · Cancel" variant="contained" sx={{ minHeight: 44 }}
      onClick={() => { stopPoint(); svg.current?.focus({ preventScroll: true }) }}>
      <span role="status">Tap empty space · Cancel</span></Button>}
    {!placing && <Button ref={button}""",
    '    </Button>\n    {armed && <Popper': '    </Button>}\n    {armed && !placing && <Popper',
    '    {invocation && candidate && <Modal': """    {invocation?.location?.guide}
    {invocation && (candidate || invocation.location) && <Modal""",
    'remember(event.nativeEvent, behind(event.nativeEvent))': 'remember(event.nativeEvent, markerAt(svg.current, behind(event.nativeEvent) ?? null))',
    'request(event.nativeEvent, behind(event.nativeEvent))': 'request(event.nativeEvent, markerAt(svg.current, behind(event.nativeEvent) ?? null))',
    'target={candidate.dataset.actionKey}': 'target={candidate?.dataset.actionKey ?? "location"}',
    'pick={invocation.origin instanceof': 'pick={!invocation.location && invocation.origin instanceof',
})
