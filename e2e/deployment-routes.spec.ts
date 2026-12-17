import { existsSync, readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { cloudflareUrl, resolveDeploymentContext } from '../src/build/deployment'

const routes: Record<string, string> = JSON.parse(readFileSync('.github/scripts/cloudflare-routes.json', 'utf8'))
const { isPreview, previewPRNumber, storagePrefix } = resolveDeploymentContext({
  previewPRNumber: process.env.VITE_PREVIEW_PR_NUMBER,
})

for (const [entry, route] of Object.entries(routes)) {
  test(`serves the validated deployment entry at ${route}`, async ({ page, request }, testInfo) => {
    test.skip(testInfo.config.metadata.staticDeployment !== true, 'Requires a static deployment.')
    test.skip(!existsSync(`dist/${entry}`), 'Entry is absent from the validated snapshot.')

    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    const response = await page.goto(route)
    expect(response?.status()).toBe(200)
    expect(new URL(response!.url()).pathname).toBe(route)
    const headers = response!.headers()
    expect(headers['content-type']).toContain('text/html')
    expect(headers['x-content-type-options']).toBe('nosniff')

    // Inspect the initial HTML even if the application has since updated the head.
    const head = await page.evaluate(html => {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      const attributes = (selector: string, attribute: string) =>
        Array.from(doc.head.querySelectorAll(selector), el => el.getAttribute(attribute))
      return {
        canonicals: attributes('link[rel~="canonical"]', 'href'),
        deployments: attributes('meta[name="ksp-deployment"]', 'content'),
        previewNumbers: attributes('meta[name="ksp-preview-pr"]', 'content'),
        robots: attributes('meta[name="robots"]', 'content'),
        policy: attributes('meta[http-equiv="Content-Security-Policy" i]', 'content'),
        structuredData: doc.querySelectorAll('script[type="application/ld+json"]').length,
        modules: Array.from(doc.querySelectorAll('script[type="module"][src]'), el => el.getAttribute('src')),
      }
    }, await response!.text())
    expect(head.canonicals).toEqual([new URL(route, cloudflareUrl).href])
    expect(head.deployments).toEqual([isPreview ? 'cloudflare-preview' : 'cloudflare-production'])
    expect(head.modules.length).toBeGreaterThan(0)
    for (const source of head.modules) {
      expect(source).toMatch(/^\/assets\/[\w.-]+\.js$/)
      const asset = await request.get(source!, { maxRedirects: 0 })
      await expect(asset).toBeOK()
      expect(asset.headers()['content-type']).toMatch(/javascript/)
    }

    if (isPreview) {
      expect(headers['x-robots-tag']).toContain('noindex')
      expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
      expect(headers['content-security-policy']).toContain("connect-src 'none'")
      expect(headers['cache-control']).toContain('no-store')
      expect(head.previewNumbers).toEqual([String(previewPRNumber)])
      expect(head.robots).toEqual([expect.stringMatching(/\bnoindex\b/i)])
      expect(head.policy).toEqual([expect.stringContaining("connect-src 'none'")])
      expect(head.structuredData).toBe(0)

      await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).map(db => db.name)))
        .toContain(`${storagePrefix}ksp-deltav:planning`)
      const storageNames = await page.evaluate(async () => [
        ...Object.keys(localStorage), ...(await indexedDB.databases()).map(db => db.name ?? ''),
      ])
      expect(storageNames.filter(name => name.startsWith('ksp-deltav:') && !name.startsWith(storagePrefix))).toEqual([])
    } else {
      expect(head.previewNumbers).toEqual([])
    }
    expect(errors).toEqual([])
  })
}
