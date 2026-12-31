import { expect, test } from 'vitest'
import { follow, type ActionPage } from './model'

test('resolves the selected action by key and rejects deleted or disabled review paths', () => {
  const review = { title: 'Review', commands: [] }
  const root: ActionPage = { title: 'Picker', commands: [
    { key: 'other', label: 'Mun', next: () => root },
    { key: 'third', label: 'Mun', next: () => review },
  ] }
  expect(follow(root, ['third'])).toBe(review)
  expect(follow(root, ['missing'])).toBeUndefined()
  root.commands[1]!.disabled = 'Unavailable'
  expect(follow(root, ['third'])).toBeUndefined()
})
