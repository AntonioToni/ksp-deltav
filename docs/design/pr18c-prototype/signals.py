"""Wire real Signals closures to disposable review targets only. Called by install.py."""


def install(root):
    components = root / 'src/components'
    if any((p / '.git').is_file() or (p / '.git/HEAD').exists() for p in (root, *root.parents)):
        raise SystemExit('Use a disposable archive outside all worktrees.')

    def patch(name, replacements):
        path = components / (name + '.tsx')
        source = path.read_text()
        for old, new in replacements.items():
            if source.count(old) != 1:
                raise SystemExit('Expected the PR 134 version of ' + name + ': ' + old)
            source = source.replace(old, new)
        path.write_text(source)

    patch('InterplanetaryPlanner', {
        'function addRelay()': 'function addRelay(choice?: string)',
        'onClick={addRelay}': 'onClick={() => addRelay()}',
        'const body = unused.find(': 'const body = choice ? unused.find(item => item.id === choice) : unused.find(',
        'const placementProps = {': """const placementProps = {
      review: {
        busy: !!editingPlacement || !!editingSpacing || orbitTransition,
        disabled: placementProblem ?? (!placementAntennas.length ? 'No compatible antenna.' : undefined),
        canReverse, reverse: hasRelays ? reversePath : reverseLink, removeRelay, addRelay, changeBody,
        selectedUT, regionOrigin, dated: datedWorkspace && geometry === 'actual',
        editOrbit(id: number) { setNodeSelection('relay:' + id); beginPlacement(id) },
        place(point: { x: number; y: number }) { beginPlacement(undefined, point, regionOrigin) },
        antenna(id: number) { setRelayEditor({ id, session: planSession }); setView('setup') },
      },""",
        '<DatedSignalChart samples=': """<DatedSignalChart zoomAt={value => {
                  seekPosition(value)
                  setDateWindow({ key: windowKey, size: 'month', anchor: value })
                }} samples=""",
    })
    patch('signals/SignalOrbitMap', {
        'import { pathPercent': "import { bindMap, type Commands } from '../../study/signals'\nimport { pathPercent",
        '    controls: ReactNode': '    review?: Commands\n    controls: ReactNode',
        'ref={svg} role="group"': """ref={(element: SVGSVGElement | null) => {
            svg.current = element
            if (element && placement?.review) bindMap(element, {
              commands: placement.review, scene, scope, worldAt, onSelect, onHop,
              fit: () => fit(scope),
              zoomAt(point) {
                const zoom = capZoom(camera.zoom * 1.5)
                const x = point.x - width / 2, y = point.y - height / 2
                setCamera({ zoom, x: x + (camera.x - x) * zoom / camera.zoom, y: y + (camera.y - y) * zoom / camera.zoom })
              },
            })
          }} role="group" """.rstrip(),
    })
    patch('signals/DatedSignalChart', {
        'import { useMemo': "import { bindGraph } from '../../study/signals'\nimport { useMemo",
        'DatedSignalChart({ samples,': 'DatedSignalChart({ zoomAt, samples,',
        '  samples: readonly': '  zoomAt: (ut: number) => void; samples: readonly',
        'role="img" aria-label="Modeled signal over time"': """role="img" aria-label="Modeled signal over time"
        ref={(element: SVGSVGElement | null) => {
          if (element) bindGraph(element, { start, end, x, inspect, formatTime, zoomAt })
        }}""",
    })
