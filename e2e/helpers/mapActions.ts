import { expect, type Locator } from '@playwright/test'

// Both standard projects also exercise non-default viewport widths.
export async function expectMapLauncher(button: Locator, touch: boolean) {
  await expect(button).toHaveCount(1)
  await expect(button).toHaveAccessibleName(/^Actions/)
  if (touch) {
    await expect(button).toBeVisible()
    await expect(button).toHaveText('')
    const box = (await button.boundingBox())!
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44)
  } else {
    await expect(button).toHaveAttribute('data-keyboard-actions', 'true')
    await expect(button).toBeHidden()
  }
}

export async function activateLauncher(button: Locator, touch: boolean) {
  if (touch) await button.tap()
  else await button.press('Enter')
}
