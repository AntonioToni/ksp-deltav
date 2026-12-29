import type { Analysis, Contact, Item } from './types'

type Action = Item & { utS: number }

export function scheduled(item: Item): item is Action {
  return item.intervention && item.utS !== undefined && (item.status === 'planned' || item.status === 'active')
}

// For unknown durations the only guaranteed part of an action is the start.
const end = (item: Action) => item.utS + (item.durationS ?? 0)

/** First ongoing or future intervention. Keep stored order for simultaneous starts. */
export function nextAction(items: Item[], reference?: number): Item | undefined {
  let next: Action | undefined
  for (const item of items) {
    if (!scheduled(item) || (reference !== undefined && item.utS < reference && end(item) <= reference)) continue
    if (!next || item.utS < next.utS) next = item
  }
  return next
}

// Starts are ordered. The earlier preparation also starts first because the
// buffer is shared. At the right boundary only an action's own point counts.
const reaches = (earlier: Action, start: number) => earlier.utS === start || end(earlier) > start

/** Exact UT seconds. Point contacts have equal endpoints. */
export function contact(a: Item, b: Item, prep: number): Contact | undefined {
  if (a.id === b.id || !scheduled(a) || !scheduled(b)) return
  const first = a.utS <= b.utS ? a : b
  const second = first === a ? b : a
  if (reaches(first, second.utS)) {
    return { kind: 'direct', from: second.utS, to: Math.min(end(first), end(second)) }
  }
  const from = second.utS - prep
  if (reaches(first, from)) return { kind: 'prep', from, to: end(first) }
  if (first.durationS === undefined) return { kind: 'uncertain', from, to: from }
}

// Later actions fall into contiguous runs of direct, preparation-only and
// (if the earlier end is unknown) uncertain contacts. Find the exclusive end
// of one run, using the same subtraction and comparisons as the pair test.
function boundary(actions: Action[], earlier: Action, low: number, prep: number) {
  let high = actions.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (reaches(earlier, actions[mid]!.utS - prep)) low = mid + 1
    else high = mid
  }
  return low
}

/** Count earlier partners via range additions, later partners by run length.
 * O(n log n) time and O(n) space even if every intervention coincides.
 * Only materialize the requested event's partners, in stable time order.
 */
export function analyze(items: Item[], prep: number): Analysis {
  const actions = items.filter(scheduled).sort((a, b) => a.utS - b.utS)
  const entries = new Map<string, { item: Action; summary: ReturnType<Analysis['summary']> }>()
  const direct = new Int32Array(actions.length + 1)
  const reserved = new Int32Array(actions.length + 1)
  const uncertain = new Int32Array(actions.length + 1)

  function count(deltas: Int32Array, i: number, start: number, stop: number) {
    if (i > 0) deltas[i]! += deltas[i - 1]!
    deltas[start]! += 1
    deltas[stop]! -= 1
    return deltas[i]! + (stop - start)
  }

  actions.forEach((item, i) => {
    const afterAction = boundary(actions, item, i + 1, 0)
    const afterPrep = prep ? boundary(actions, item, afterAction, prep) : afterAction
    const directCount = count(direct, i, i + 1, afterAction)
    const prepCount = count(reserved, i, afterAction, afterPrep)
    const possible = count(uncertain, i, afterPrep, item.durationS === undefined ? actions.length : afterPrep)
    const kind = directCount ? 'direct' : prepCount ? 'prep' : possible ? 'uncertain' : undefined
    entries.set(item.id, { item, summary: { count: directCount + prepCount + possible, kind } })
  })

  return {
    summary: id => entries.get(id)?.summary ?? { count: 0 },
    partners(id) {
      const entry = entries.get(id)
      const result: ReturnType<Analysis['partners']> = []
      if (!entry?.summary.count) return result
      for (const other of actions) {
        const overlap = contact(entry.item, other, prep)
        if (overlap) result.push({ other, contact: overlap })
      }
      return result
    },
  }
}
