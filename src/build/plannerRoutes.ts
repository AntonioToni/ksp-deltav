// Both URLs mount the same application. Only the relay dialog and metadata differ.
export const COMMNET_PATH = '/commnet'

const site = 'https://ksp.antoniotoni.com/'
export const home = {
  title: 'KSP Delta-V Map & Calculator | CommNet Relay Planner',
  description: 'Plan KSP Delta-V budgets, relay networks, multi-hop CommNet signals and Kerbalism science rates. Supports Stock, OPM, RSS and Kcalbeloh.',
  canonical: site,
}
export const commnet = {
  title: 'KSP CommNet & Kerbalism Relay Planner – Antenna Calculator',
  description: 'Plan KSP CommNet relay networks, antenna signal strength, multi-hop links, orbital geometry and Kerbalism transmission efficiency and science rates.',
  canonical: `${site}commnet`,
}

export const COMMNET_PAGE_SCHEMA_ID = 'commnet-page-schema'
export const COMMNET_PAGE_SCHEMA = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  '@id': `${commnet.canonical}#webpage`,
  url: commnet.canonical,
  name: commnet.title,
  description: commnet.description,
  isPartOf: { '@id': `${site}#website` },
  mainEntity: { '@id': `${site}#application` },
})

export function isCommnetPath(pathname: string): boolean {
  return pathname === COMMNET_PATH || pathname === `${COMMNET_PATH}/` || pathname === `${COMMNET_PATH}.html`
}
