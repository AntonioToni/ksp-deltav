import { planetPacks } from '../data/planetPacks'
import type { PlanetPack } from '../types/planner'
import { getDefaultAtmosphericPlan, reconcileAtmosphericPlan, type AtmosphericBodyPlan } from '../utils/atmosphericAssistance'
import { changedCommunicationSections } from './namedPlans'
import type { PlanningState } from './state'

const communicationLabels = {
  radio: 'Radio settings',
  relay: 'Network and deployment inputs',
  signals: 'Signals inputs',
} as const

function sameAtmosphericChoice(option: AtmosphericBodyPlan, other?: AtmosphericBodyPlan) {
  return !!other && Object.keys({ ...option, ...other }).every(key => {
    const field = key as keyof AtmosphericBodyPlan
    return option[field] === other[field]
  })
}

export function preparePackSwitch(state: PlanningState, current: PlanetPack, next: PlanetPack) {
  const { mission } = state
  const available = new Set(next.nodes.map(node => node.id))
  const startId = mission.startId !== null && available.has(mission.startId) ? mission.startId : null
  const endId = mission.endId !== null && available.has(mission.endId) ? mission.endId : null
  const waypointIds = mission.waypointIds.filter(id => available.has(id))
  const previousConnections = new Map((current.unpricedConnections ?? []).map(connection => [connection.id, connection]))
  const compatibleConnections = new Set((next.unpricedConnections ?? []).filter(connection => {
    const previous = previousConnections.get(connection.id)
    return previous?.from === connection.from && previous.to === connection.to
      && previous.forwardKind === connection.forwardKind && previous.reverseKind === connection.reverseKind
  }).map(connection => connection.id))
  const connectionPlan = mission.connectionPlan.filter(option => compatibleConnections.has(option.connectionId))
  const atmosphericPlan = reconcileAtmosphericPlan(next, mission.atmosphericPlan, planetPacks.includes(next))
  const defaults = getDefaultAtmosphericPlan(current, planetPacks.includes(current))
  const lostAtmosphere = mission.atmosphericPlan.filter(option =>
    !sameAtmosphericChoice(option, defaults.find(item => item.bodyId === option.bodyId))
    && !sameAtmosphericChoice(option, atmosphericPlan.find(item => item.bodyId === option.bodyId)))

  const affected: string[] = []
  const nodeLabel = (id: string) => current.nodes.find(node => node.id === id)?.label ?? id
  if (mission.startId && !startId) affected.push(`Origin · ${nodeLabel(mission.startId)}`)
  if (mission.endId && !endId) affected.push(`Destination · ${nodeLabel(mission.endId)}`)
  const lostStops = mission.waypointIds.filter(id => !available.has(id))
  if (lostStops.length) affected.push(`Stops · ${lostStops.map(nodeLabel).join(', ')}`)
  const lostConnections = mission.connectionPlan.length - connectionPlan.length
  if (lostConnections) affected.push(`${lostConnections} link allowance${lostConnections === 1 ? '' : 's'}`)
  if (lostAtmosphere.length) affected.push(`Landing & capture settings · ${lostAtmosphere.map(option =>
    current.bodies.find(body => body.id === option.bodyId)?.name ?? option.bodyId).join(', ')}`)
  for (const section of changedCommunicationSections(state, current)) affected.push(communicationLabels[section])

  return { mission: { ...mission, packId: next.id, startId, endId, waypointIds, connectionPlan, atmosphericPlan }, affected }
}
