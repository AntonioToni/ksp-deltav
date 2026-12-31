import AddRounded from '@mui/icons-material/AddRounded'
import PlaceOutlined from '@mui/icons-material/PlaceOutlined'
import FlagOutlined from '@mui/icons-material/FlagOutlined'
import AltRouteRounded from '@mui/icons-material/AltRouteRounded'
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded'
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded'
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded'
import type { ActionPage, Command } from '../components/contextActions/model'
import type { MissionPlanning } from '../planning/state'
import type { PlanningStore } from '../planning/store'
import type { PlannerGraph, RouteNode } from '../types/planner'
import { findMissionRoute } from '../utils/mission'
import { calculateBudget } from '../utils/budget'

interface Inputs {
  mission: MissionPlanning
  store: PlanningStore
  graph: PlannerGraph
  nodes: ReadonlyMap<string, RouteNode>
}

interface Operations {
  body: (id: string) => Command
  endpoint: (side: 'start' | 'end', id: string) => void
  stops: (ids: string[]) => void
}

const format = new Intl.NumberFormat('en-US')

export function missionActions({ mission, store, graph, nodes }: Inputs) {
  const { startId, endId, waypointIds: ids, missionMode, redundancy } = mission
  const session = store.getSession()
  const valid = () => store.getSession() === session && store.getState().mission === mission
  const name = (id: string | null) => id ? nodes.get(id)?.label ?? 'Unavailable' : 'Unset'
  const direction = missionMode === 'return-only' ? 'Return only' : missionMode === 'round-trip' ? 'Round trip' : 'One way'
  function order(start: string | null, end: string | null, visits: string[]) {
    const route = [start, ...visits, end]
    return (missionMode === 'return-only' ? route.reverse() :
      missionMode === 'round-trip' ? [...route, ...route.toReversed().slice(1)] : route).map(name).join(' → ')
  }
  const trip = () => order(startId, endId, ids)
  const stop = (i: number) => 'Stop ' + (i + 1) + ' · ' + name(ids[i]!)
  // The slot and node identify an occurrence only in this immutable mission revision.
  const key = (i: number) => i + ':' + ids[i]
  function cost(start: string | null, end: string | null, visits: string[]) {
    if (!start || !end) return { text: 'Endpoints incomplete' }
    const route = findMissionRoute(graph, start, end, missionMode, visits)
    if (route.status !== 'success') return { text: 'Unavailable', error: route.message }
    const budget = calculateBudget(route.totalDeltaV, redundancy)
    return { text: format.format(budget.totalDeltaV) + ' m/s' }
  }
  function review({ stops, endpoint }: Operations, title: string, visits: string[], side?: 'start' | 'end', nodeId?: string, danger = false): ActionPage {
    const start = side === 'start' ? nodeId! : startId
    const end = side === 'end' ? nodeId! : endId
    const before = cost(startId, endId, ids)
    const after = cost(start, end, visits)
    return {
      title, review: true,
      detail: direction + ' · ' + redundancy + '% reserve\nBefore · ' + trip() + '\n' + before.text,
      description: 'After · ' + order(start, end, visits) + '\n' + after.text,
      commands: [{ key: 'apply', label: 'Apply', disabled: after.error, danger, run: () => {
        if (!valid()) return
        if (side && nodeId) endpoint(side, nodeId)
        else stops(visits)
      } }],
    }
  }

  function visit(i: number, operations: Operations): ActionPage {
    function move(step: -1 | 1): Command {
      const earlier = step === -1
      const label = earlier ? 'Move earlier' : 'Move later'
      return {
        label, key: label, icon: earlier ? ArrowUpwardRounded : ArrowDownwardRounded,
        disabled: !ids[i + step] ? earlier ? 'Already first.' : 'Already last.' :
          ids[i + step] === ids[i] ? 'Adjacent stops are identical.' : undefined,
        next: () => {
          const next = ids.toSpliced(i, 1).toSpliced(i + step, 0, ids[i]!)
          return review(operations, label + ' · ' + stop(i), next)
        },
      }
    }
    return {
      title: stop(i), detail: 'Listed order · Return legs visit stops in reverse.',
      commands: [move(-1), move(1), {
        key: 'remove', label: 'Remove stop', danger: true, icon: DeleteOutlineRounded,
        next: () => review(operations, 'Remove ' + stop(i), ids.toSpliced(i, 1), undefined, undefined, true),
      }],
    }
  }

  function resolve(id: string, operations: Operations): ActionPage | undefined {
    const node = nodes.get(id)
    if (!node) return
    const full = ids.length >= 4 ? 'All four stops are in use.' : undefined
    const commands: Command[] = [
      { key: 'origin', label: 'Set origin', icon: PlaceOutlined, disabled: startId === id ? 'Already the origin.' : undefined,
        next: () => review(operations, 'Set origin · ' + node.label, ids, 'start', id) },
      { key: 'destination', label: 'Set destination', icon: FlagOutlined, disabled: endId === id ? 'Already the destination.' : undefined,
        next: () => review(operations, 'Set destination · ' + node.label, ids, 'end', id) },
      { key: 'add', label: 'Add stop', icon: AddRounded, disabled: full,
        next: () => review(operations, 'Add stop · ' + node.label, [...ids, id]) },
    ]
    if (ids.length) commands.push({
      key: 'insert', label: 'Insert before…', icon: AltRouteRounded, disabled: full,
      next: () => ({ title: 'Insert ' + node.label, detail: 'Before which listed stop?',
        commands: ids.map((_, i) => ({ key: key(i), label: stop(i),
          next: () => review(operations, 'Insert before ' + stop(i), ids.toSpliced(i, 0, id)) })) }),
    })
    if (ids.includes(id)) commands.push({
      key: 'visits', label: 'Manage visits', icon: AltRouteRounded,
      next: () => ({ title: 'Manage visits', detail: 'Choose a stop in the listed order.',
        commands: ids.flatMap((other, i) => other === id ? [{ key: key(i), label: stop(i), next: () => visit(i, operations) }] : []) }),
    })
    commands.push(operations.body(node.bodyId))
    return { title: node.label, detail: node.altitudeKm === undefined ? undefined : format.format(node.altitudeKm) + ' km altitude',
      description: 'Current route · ' + trip(), commands }
  }
  return { revision: [mission, session, graph], valid, resolve }
}
