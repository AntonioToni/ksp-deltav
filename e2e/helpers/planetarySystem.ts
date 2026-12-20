import { expect, type Page } from '@playwright/test'

export const planetarySystem = (page: Page) => page.getByRole('button', { name: 'Planetary system, planet packs & add-ons', exact: true })
export const configurations = (page: Page) => page.getByRole('menu', { name: 'Planetary configurations', exact: true })
export const quickSystem = (page: Page, name: string) => configurations(page).getByRole('menuitemradio').and(page.locator(`[data-base-system="${name}"]`))
export const manageOption = (page: Page) => configurations(page).getByRole('menuitem', { name: 'Manage planet packs', exact: true })

export const packSwitchConfirmation = (page: Page) => page.getByRole('alertdialog', { name: /^Switch to / })

export async function confirmPackSwitch(page: Page, completed = planetarySystem(page)) {
  const confirmation = packSwitchConfirmation(page)
  // The selector is exposed again after an immediate switch. A destructive
  // switch instead opens the alert dialog and masks the selector.
  await expect(confirmation.or(completed).first()).toBeVisible()
  if (await confirmation.isVisible()) {
    await confirmation.getByRole('button', { name: /^(Switch system|Remove and switch)$/ }).click()
    await expect(completed).toBeVisible()
  }
}

export async function switchBaseSystem(page: Page, name: string, method: 'click' | 'tap' = 'click') {
  await planetarySystem(page)[method]()
  await quickSystem(page, name)[method]()
  await confirmPackSwitch(page)
}

export async function managePlanetPacks(page: Page, method: 'click' | 'keyboard' = 'click') {
  if (method === 'keyboard') {
    await planetarySystem(page).press('Enter')
    await manageOption(page).press('Enter')
  } else {
    await planetarySystem(page).click()
    await manageOption(page).click()
  }
}

export function expectSystem(page: Page, name: string) {
  const description: Record<string, string> = { Stock: 'Stock Kerbol system', OPM: 'Outer Planets Mod', RSS: 'Real Solar System' }
  return expect(planetarySystem(page)).toHaveAccessibleDescription(description[name] ?? name)
}
