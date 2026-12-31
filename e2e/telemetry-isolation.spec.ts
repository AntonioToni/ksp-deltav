import { expect, test } from '@playwright/test'

test('offline Signals inspection never launches the kRPC worker or contacts a game listener', async ({ page }) => {
  const unexpected: string[] = []
  page.on('websocket', socket => {
    // The development server's own hot reload socket is same-origin.
    const url = new URL(socket.url())
    if (url.host !== new URL(page.url()).host) unexpected.push(url.host)
  })
  page.on('worker', worker => unexpected.push(new URL(worker.url()).pathname))
  await page.goto('/signals')
  const map = page.getByTestId('signal-orbit-map')
  await expect(map).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click()
  await page.getByTestId('signals-strength-chart').press('ArrowRight')
  await expect(page.getByTestId('signal-inspection')).not.toHaveAttribute('data-parameter', '0')
  await expect(page.getByRole('button', { name: 'Connect', exact: true })).toHaveCount(0)
  expect(unexpected).toEqual([])
})
