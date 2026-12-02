import { COMMNET_PAGE_SCHEMA_ID, COMMNET_PAGE_SCHEMA, isCommnetPath } from './plannerRoutes.ts'
import { PRODUCTION_INDEXING_HTML } from './productionIndexing.ts'

export interface DeploymentContext {
  basePath: string
  target: 'cloudflare'
  canonicalUrl: string
  previewPRNumber: number | null
  isPreview: boolean
  storagePrefix: string
}

export interface DeploymentEnvironment {
  basePath?: string
  target?: string
  previewPRNumber?: string
  production?: boolean
}

export const cloudflareUrl = 'https://ksp.antoniotoni.com/'

export function resolveDeploymentContext(environment: DeploymentEnvironment): DeploymentContext {
  const target = environment.target?.trim() || 'cloudflare'
  if (target !== 'cloudflare') throw new Error('VITE_DEPLOY_TARGET must be cloudflare.')
  const rawNumber = environment.previewPRNumber?.trim() ?? ''
  const previewPRNumber = rawNumber === '' ? null : Number(rawNumber)
  if (rawNumber !== '' && (!/^[1-9]\d*$/.test(rawNumber) || !Number.isSafeInteger(previewPRNumber))) {
    throw new Error('VITE_PREVIEW_PR_NUMBER must be a positive safe integer.')
  }
  const basePath = environment.basePath?.trim() || '/'
  if (basePath !== '/') throw new Error('Cloudflare builds require the root base path (/).')
  return {
    basePath, target, canonicalUrl: cloudflareUrl,
    previewPRNumber, isPreview: previewPRNumber !== null,
    storagePrefix: previewPRNumber === null ? '' : `ksp-deltav:preview:pr-${previewPRNumber}:`,
  }
}

/** Defense in depth for trusted builds. This is not a same-origin sandbox. */
export const PREVIEW_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// Production allows the automatically injected Cloudflare RUM script and
// same-origin collection, while preview builds retain their stricter policy.
export const PRODUCTION_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')

export const PRODUCTION_PERMISSIONS_POLICY = 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
export const PRODUCTION_HSTS = 'max-age=86400'

export const SECURITY_TXT = [
  'Contact: https://github.com/AntonioToni/ksp-deltav/security/advisories/new',
  'Expires: 2027-06-01T00:00:00Z',
  'Preferred-Languages: en',
  'Canonical: https://ksp.antoniotoni.com/.well-known/security.txt',
  '',
].join('\n')

export const DEPLOYMENT_HEAD_SLOT = '<!-- ksp-deployment-head -->'

/** Fill the explicit slot in our trusted index template, before any resources. */
export function deploymentHtml(html: string, context: DeploymentContext, pathname = '/'): string {
  const parts = html.split(DEPLOYMENT_HEAD_SLOT)
  if (parts.length !== 2) throw new Error('Expected exactly one deployment head slot in index.html.')
  const marker = `<meta name="ksp-deployment" content="cloudflare-${context.isPreview ? 'preview' : 'production'}" />`
  const metadata = context.isPreview
    ? [
        `<meta http-equiv="Content-Security-Policy" content="${PREVIEW_CONTENT_SECURITY_POLICY}" />`,
        marker,
        '<meta name="robots" content="noindex, nofollow, noarchive" />',
        `<meta name="ksp-preview-pr" content="${context.previewPRNumber}" />`,
      ].join('\n    ')
    : [marker, PRODUCTION_INDEXING_HTML,
        ...(isCommnetPath(pathname) ? [`<script id="${COMMNET_PAGE_SCHEMA_ID}" type="application/ld+json">${COMMNET_PAGE_SCHEMA}</script>`] : []),
      ].join('\n    ')
  return parts[0] + metadata + parts[1]
}

export function deploymentRobots(context: DeploymentContext): string {
  return context.isPreview ? 'User-agent: *\nDisallow: /\n'
    : `User-agent: *\nSitemap: ${context.canonicalUrl}sitemap.xml\n`
}

export function deploymentHeaders(context: DeploymentContext): string {
  return [
    '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
    ...(context.isPreview ? [
      '  X-Robots-Tag: noindex, nofollow, noarchive',
      `  Content-Security-Policy: ${PREVIEW_CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
      '  Cache-Control: no-store',
    ] : [
      `  Content-Security-Policy: ${PRODUCTION_CONTENT_SECURITY_POLICY}`,
      '  X-Frame-Options: DENY',
      `  Permissions-Policy: ${PRODUCTION_PERMISSIONS_POLICY}`,
      `  Strict-Transport-Security: ${PRODUCTION_HSTS}`,
    ]), '',
    ...(context.isPreview ? [] : [
      '/deployment.json', '  Cache-Control: no-store', '',
      '/.well-known/security.txt', '  Content-Type: text/plain; charset=utf-8', '',
    ]),
  ].join('\n')
}
