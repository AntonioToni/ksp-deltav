import { fillCustomPowerMetres, fillCustomRateBytes } from './helpers/customPower'
import { expect, test, type Page } from '@playwright/test'

async function sweep(page: Page) {
  const panel = page.getByTestId('alignment-graph-panel')
  await expect(panel).toBeVisible()
  const result = await panel.evaluate(async element => {
    const svg = element.querySelector('svg[data-metric]')!
    const slider = element.querySelector('input[type=range]')!
    const cards = [...element.querySelectorAll<HTMLElement>('[data-alignment-card]')]
    const content = element.closest('.MuiDialogContent-root')!
    const dimensions = () => [
      element.getBoundingClientRect().top, element.getBoundingClientRect().height,
      svg.getBoundingClientRect().top, svg.getBoundingClientRect().height,
      content.scrollHeight, ...cards.map(card => card.getBoundingClientRect().height),
    ]
    const bounds = svg.getBoundingClientRect()
    const left = Number(svg.querySelector('[data-alignment-tick="0"]')!.getAttribute('x'))
    const right = Number(svg.querySelector('[data-alignment-tick="360"]')!.getAttribute('x'))
    const viewWidth = Number(svg.getAttribute('viewBox')!.split(' ')[2])
    const encounteredRates = new Set<string>()
    let initial: number[] = []
    for (let angle = 0; angle <= 360; angle++) {
      const event = new MouseEvent('click', { bubbles: true })
      // Include every degree even when the phone plot spans fewer than 361 CSS pixels.
      Object.defineProperty(event, 'clientX', {
        value: bounds.left + bounds.width * (left + (right - left) * angle / 360) / viewWidth,
      })
      svg.dispatchEvent(event)
      await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      const current = dimensions()
      if (angle === 0) initial = current
      if (current.some((value, index) => Math.abs(value - initial[index]!) > 1))
        return { angle, initial, current }
      for (const card of cards) {
        if (card.scrollWidth > card.clientWidth + 1) return { angle, overflow: card.innerText }
        if (card.innerText.startsWith('Science rate range')) encounteredRates.add(card.innerText)
      }
      if (Math.abs(Number((slider as HTMLInputElement).value) - angle) > 1)
        return { angle, scrubber: (slider as HTMLInputElement).value }
    }
    return { rates: [...encounteredRates] }
  })
  expect(result).toHaveProperty('rates')
  expect(await panel.getByRole('slider').inputValue()).toBe('360')
  return result.rates!
}

test('keeps Signals metric cards and graph stable through a full alignment sweep', async ({ page }, testInfo) => {
  test.setTimeout(180000)
  await page.setViewportSize(testInfo.project.name === 'mobile' ? { width: 320, height: 568 } : { width: 1366, height: 768 })
  await page.goto('./')
  await page.getByRole('button', { name: 'CommNet relay planner', exact: true }).click()
  const planner = page.getByRole('dialog', { name: 'CommNet relay planner', exact: true })
  await planner.getByRole('tab', { name: 'Signals', exact: true }).click()
  const choose = async (field: string, option: string) => {
    await planner.getByRole('combobox', { name: field, exact: true }).click()
    await page.getByRole('option', { name: option, exact: true }).and(page.locator('[data-value]')).click()
  }
  await sweep(page)
  await choose('Radio setup', 'Probes Before Crew + Kerbalism')
  await choose('Receiver body', 'Jool')
  await choose('Kerbin antenna', 'DSN level 3')
  await choose('Jool antenna', 'Custom antenna…')
  const antenna = page.getByRole('dialog', { name: /^Custom antenna/ })
  await fillCustomPowerMetres(antenna, 'Effective antenna power', '100000000000')
  await fillCustomRateBytes(antenna, 'Full-strength science rate', '1000000000')
  await antenna.getByRole('button', { name: 'Apply' }).click()
  expect((await sweep(page)).join(' ')).toMatch(/MB\/s/)
  await choose('Jool antenna', 'Custom antenna…')
  await fillCustomRateBytes(antenna, 'Full-strength science rate', '0.0001')
  await antenna.getByRole('button', { name: 'Apply' }).click()
  await planner.getByRole('button', { name: 'Add relay', exact: true }).click()
  expect((await sweep(page)).join(' ')).toContain('0.125 B/s')
  await planner.getByRole('button', { name: 'Forced relay path' }).click()
  await sweep(page)
  const hop = planner.getByRole('button', { name: 'Inspect Jool → Duna' })
  if (!await hop.isVisible()) await planner.getByText(/^Individual links · /).click()
  await hop.click()
  await sweep(page)
})
