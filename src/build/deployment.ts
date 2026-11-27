export interface DeploymentContext {
  basePath: string
  target: 'pages' | 'cloudflare'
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

const pagesUrl = 'https://antoniotoni.github.io/ksp-deltav/'
export const cloudflareUrl = 'https://ksp.antoniotoni.com/'

export function resolveDeploymentContext(environment: DeploymentEnvironment): DeploymentContext {
  // Pages remains the default until the maintainer authorizes cutover.
  const target = environment.target?.trim() || 'pages'
  if (target !== 'pages' && target !== 'cloudflare') throw new Error('VITE_DEPLOY_TARGET must be pages or cloudflare.')
  const rawNumber = environment.previewPRNumber?.trim() ?? ''
  const previewPRNumber = rawNumber === '' ? null : Number(rawNumber)
  if (rawNumber !== '' && (!/^[1-9]\d*$/.test(rawNumber) || !Number.isSafeInteger(previewPRNumber))) {
    throw new Error('VITE_PREVIEW_PR_NUMBER must be a positive safe integer.')
  }
  const basePath = environment.basePath?.trim() || (target === 'pages' && environment.production ? '/ksp-deltav/' : '/')
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(basePath)) {
    throw new Error('VITE_BASE_PATH must be an absolute path ending in /, without query strings or parent segments.')
  }
  if (target === 'cloudflare' && basePath !== '/') throw new Error('Cloudflare builds require the root base path (/).')
  if (target === 'pages' && previewPRNumber !== null && basePath !== `/ksp-deltav/previews/pr-${previewPRNumber}/`) {
    throw new Error('Preview builds require VITE_BASE_PATH=/ksp-deltav/previews/pr-{number}/ matching VITE_PREVIEW_PR_NUMBER.')
  }
  if (previewPRNumber === null && basePath.startsWith('/ksp-deltav/previews/')) {
    throw new Error('A preview base path requires VITE_PREVIEW_PR_NUMBER so preview protections cannot be omitted.')
  }
  return {
    basePath, target, canonicalUrl: target === 'cloudflare' ? cloudflareUrl : pagesUrl,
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

export function deploymentHtml(html: string, context: DeploymentContext): string {
  if (context.target === 'cloudflare') {
    html = html.replaceAll(pagesUrl, cloudflareUrl).replace(/<head>/i, `<head>
    <meta name="ksp-deployment" content="cloudflare-${context.isPreview ? 'preview' : 'production'}" />`)
  }
  if (!context.isPreview) return html
  // CSP must precede resources. Preview pages do not publish production's
  // structured search listing; the canonical link still points to production.
  const withoutIndexing = html
    .replace(/<meta\b[^>]*\bname=(['"])robots\1[^>]*>/gi, '')
    .replace(/<script\b[^>]*\btype=(['"])application\/ld\+json\1[^>]*>[\s\S]*?<\/script>/gi, '')
  return withoutIndexing.replace(/<head>/i, `<head>
    <meta http-equiv="Content-Security-Policy" content="${PREVIEW_CONTENT_SECURITY_POLICY}" />
    <meta name="robots" content="noindex, nofollow, noarchive" />
    <meta name="ksp-preview-pr" content="${context.previewPRNumber}" />`)
}

export function deploymentRobots(context: DeploymentContext): string {
  return context.isPreview ? 'User-agent: *\nDisallow: /\n'
    : `User-agent: *\n${context.target === 'pages' ? 'Disallow: /ksp-deltav/previews/\n' : ''}Sitemap: ${context.canonicalUrl}sitemap.xml\n`
}

export function deploymentHeaders(context: DeploymentContext): string {
  return [
    '/*', '  X-Content-Type-Options: nosniff', '  Referrer-Policy: strict-origin-when-cross-origin',
    ...(context.isPreview ? [
      '  X-Robots-Tag: noindex, nofollow, noarchive',
      `  Content-Security-Policy: ${PREVIEW_CONTENT_SECURITY_POLICY}; frame-ancestors 'none'`,
      '  Cache-Control: no-store',
    ] : []), '',
  ].join('\n')
}
