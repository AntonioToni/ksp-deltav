// Both URLs mount the same application. Only the relay dialog and metadata differ.
export const COMMNET_PATH = '/commnet'

const site = 'https://ksp.antoniotoni.com/'
const home = {
  title: 'KSP Delta-V Map & Calculator | CommNet Relay Planner',
  description: 'Plan KSP Delta-V budgets, relay networks, multi-hop CommNet signals and Kerbalism science rates. Supports Stock, OPM, RSS and Kcalbeloh.',
  canonical: site,
}
const commnet = {
  title: 'KSP CommNet & Kerbalism Relay Planner – Antenna Calculator',
  description: 'Plan KSP CommNet relay networks, antenna signal strength, multi-hop links, orbital geometry and Kerbalism transmission efficiency and science rates.',
  canonical: `${site}commnet`,
}

export function isCommnetPath(pathname: string): boolean {
  return pathname === COMMNET_PATH || pathname === `${COMMNET_PATH}/` || pathname === `${COMMNET_PATH}.html`
}

// Initial metadata is served statically. Keep it in sync on same-document navigation.
export function syncPlannerMetadata(doc: Document, relayOpen: boolean): void {
  const { title, description, canonical } = relayOpen ? commnet : home
  doc.title = title
  doc.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical)
  for (const [selector, value] of [
    ['meta[name="description"]', description],
    ['meta[property="og:title"]', title],
    ['meta[property="og:description"]', description],
    ['meta[property="og:url"]', canonical],
    ['meta[name="twitter:title"]', title],
    ['meta[name="twitter:description"]', description],
  ] as const) doc.querySelector(selector)?.setAttribute('content', value)
}
