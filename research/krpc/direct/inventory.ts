import type { Inventory } from '../../../src/telemetry/provider'
import { element, vesselName, write } from './display'

const pageSize = 25
const prev = element('prev') as HTMLButtonElement
const next = element('next') as HTMLButtonElement
const list = element('vessels')

export function vesselList(session: Inventory, changed: (key: 'selected' | 'tracked') => void) {
  const { vessels, bodies } = session
  const choices = vessels.map(({ id }) => ({ id, selected: false, tracked: false }))
  let page = 0
  let selectedLimit = 0, trackedLimit = 0
  const visible: { index: number; selected: HTMLInputElement; tracked: HTMLInputElement }[] = []
  function ids(key: 'selected' | 'tracked') {
    return choices.filter(row => row[key]).map(row => row.id)
  }
  function update(selected: number, tracked: number) {
    selectedLimit = selected
    trackedLimit = tracked
    const full = ids('selected').length >= selected
    const busy = ids('tracked').length >= tracked
    for (const row of visible) {
      const entry = choices[row.index]!
      row.selected.parentElement!.hidden = !selected
      row.tracked.parentElement!.hidden = !tracked
      row.selected.checked = entry.selected
      row.tracked.checked = entry.tracked
      row.selected.disabled = full && !entry.selected
      row.tracked.disabled = busy && !entry.tracked
    }
  }
  function render() {
    visible.length = 0
    list.replaceChildren()
    const start = page * pageSize
    const end = Math.min(vessels.length, start + pageSize)
    element('pager').hidden = vessels.length <= pageSize
    write('range', (start + 1) + '–' + end + ' of ' + vessels.length)
    prev.disabled = start === 0
    next.disabled = end === vessels.length
    for (let index = start; index < end; index++) {
      const state = vessels[index]!.atDiscovery!
      const name = vesselName(session, index)
      const row = document.createElement('article')
      const title = document.createElement('div')
      const detail = document.createElement('small')
      title.textContent = name
      detail.textContent = bodies.find(b => b.id === state.parentId)?.name + (state.situation ? ' · ' + state.situation : '')
        + (state.loaded ? ' · loaded' : ' · unloaded') + (state.packed ? ' · packed' : ' · unpacked')
      title.append(detail)
      row.append(title)
      function box(label: string, key: 'selected' | 'tracked') {
        const holder = document.createElement('label')
        const input = document.createElement('input')
        input.type = 'checkbox'
        input.setAttribute('aria-label', label + ' ' + name)
        input.onchange = () => { choices[index]![key] = input.checked; changed(key) }
        holder.append(input, label)
        row.append(holder)
        return input
      }
      visible.push({ index, selected: box('Select', 'selected'), tracked: box('Track', 'tracked') })
      list.append(row)
    }
    list.scrollTop = 0
    update(selectedLimit, trackedLimit)
  }
  prev.onclick = () => { page--; render() }
  next.onclick = () => { page++; render() }
  render()
  return {
    ids, update, length: choices.length,
    first(key: 'selected' | 'tracked', count: number) {
      choices.forEach((row, i) => { row[key] = i < count })
    },
    clear() {
      prev.onclick = next.onclick = null
      list.replaceChildren()
      write('range', '')
    },
  }
}
