import type { Analysis, Contact, Item } from './types'
import { addSeconds, asSeconds, endsAfter, ticks } from './precision'

type Action = Item & { utS: number }

export function scheduled(item: Item): item is Action {
  return item.intervention && item.utS !== undefined && (item.status === 'planned' || item.status === 'active')
}

/** First ongoing or future intervention. Keep stored order for simultaneous starts. */
export function nextAction(items: Item[], reference?: number): Item | undefined {
  let next: Action | undefined
  for (const item of items) {
    if (!scheduled(item) || (reference !== undefined && item.utS < reference && !endsAfter(item.utS, item.durationS ?? 0, reference))) continue
    if (!next || item.utS < next.utS) next = item
  }
  return next
}

// Within one analysis all boundaries share a single unit. Whole-second
// schedules use exact safe integers. Fractional schedules pay for decimal
// conversion once per action, before the binary searches and partner scans.
type Instant = number | bigint
type Reservation = { item: Action; start: Instant; end: Instant; prepare: Instant }

export function reservations(items: Item[], prep: number): Reservation[] {
  const actions = items.filter(scheduled).sort((a, b) => a.utS - b.utS)
  if (Number.isInteger(prep) && actions.every(e => Number.isInteger(e.utS) && Number.isInteger(e.durationS ?? 0))) {
    return actions.map(item => ({
      item, start: item.utS, end: item.utS + (item.durationS ?? 0), prepare: item.utS - prep,
    }))
  }
  const buffer = ticks(prep)
  return actions.map(item => {
    const start = ticks(item.utS)
    return { item, start, end: start + ticks(item.durationS ?? 0), prepare: start - buffer }
  })
}

// At the right boundary only an action's own point counts. For unknown
// durations the only guaranteed part of an action is the start.
const reaches = (earlier: Reservation, time: Instant) => earlier.start === time || earlier.end > time

function overlap(a: Reservation, b: Reservation): Contact | undefined {
  if (a.item.id === b.item.id) return
  const first = a.start <= b.start ? a : b
  const second = first === a ? b : a
  const direct = reaches(first, second.start)
  if (!direct && !reaches(first, second.prepare)) {
    if (first.item.durationS !== undefined) return
    const from = asSeconds(second.prepare)
    return { kind: 'uncertain', from, to: from }
  }
  const start = direct ? second.start : second.prepare
  const end = first.end < second.end ? first.end : second.end
  const result: Contact = { kind: direct ? 'direct' : 'prep', from: asSeconds(start), to: asSeconds(end) }
  // An actual overlap can be narrower than the distance between two
  // representable UT values late in a career. Preserve that width separately.
  if (typeof start === 'bigint' && typeof end === 'bigint') {
    const duration = asSeconds(end - start)
    if (duration !== addSeconds(result.to, -result.from)) result.durationS = duration
  }
  return result
}

export function contact(a: Item, b: Item, prep: number): Contact | undefined {
  const [first, second] = reservations([a, b], prep)
  return first && second && overlap(first, second)
}

function boundary(actions: Reservation[], earlier: Reservation, low: number, field: 'start' | 'prepare') {
  let high = actions.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (reaches(earlier, actions[mid]![field])) low = mid + 1
    else high = mid
  }
  return low
}

/** Count earlier partners via range additions, later partners by run length.
 * O(n log n) time and O(n) space even if every intervention coincides.
 * Only materialize the requested event's partners, in stable time order.
 */
export function analyze(items: Item[], prep: number): Analysis {
  const actions = reservations(items, prep)
  const entries = new Map<string, { slot: Reservation; summary: ReturnType<Analysis['summary']> }>()
  const direct = new Int32Array(actions.length + 1)
  const reserved = new Int32Array(actions.length + 1)
  const uncertain = new Int32Array(actions.length + 1)

  function count(deltas: Int32Array, i: number, start: number, stop: number) {
    if (i > 0) deltas[i]! += deltas[i - 1]!
    deltas[start]! += 1
    deltas[stop]! -= 1
    return deltas[i]! + (stop - start)
  }

  actions.forEach((slot, i) => {
    const { item } = slot
    const afterAction = boundary(actions, slot, i + 1, 'start')
    const afterPrep = prep ? boundary(actions, slot, afterAction, 'prepare') : afterAction
    const directCount = count(direct, i, i + 1, afterAction)
    const prepCount = count(reserved, i, afterAction, afterPrep)
    const possible = count(uncertain, i, afterPrep, item.durationS === undefined ? actions.length : afterPrep)
    const kind = directCount ? 'direct' : prepCount ? 'prep' : possible ? 'uncertain' : undefined
    entries.set(item.id, { slot, summary: { count: directCount + prepCount + possible, kind } })
  })

  return {
    summary: id => entries.get(id)?.summary ?? { count: 0 },
    partners(id) {
      const entry = entries.get(id)
      const result: ReturnType<Analysis['partners']> = []
      if (!entry?.summary.count) return result
      for (const other of actions) {
        const contact = overlap(entry.slot, other)
        if (contact) result.push({ other: other.item, contact })
      }
      return result
    },
  }
}
