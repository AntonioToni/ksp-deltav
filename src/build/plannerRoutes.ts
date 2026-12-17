export const site = 'https://ksp.antoniotoni.com/'
export const productName = 'KSP Mission Planner'

function page(path: string, label: string, topic: string, description: string) {
  return {
    path, label, title: `${topic} | ${productName}`, description,
    canonical: site + path.slice(1),
    entry: (path.slice(1) || 'index') + '.html',
  }
}

export const routes = {
  mission: page('/', 'Mission', 'Delta-V Map & CommNet Calculator',
    'Plan KSP Delta-V budgets, relay networks, multi-hop CommNet signals and Kerbalism science rates. Supports Stock, OPM, RSS and Kcalbeloh.'),
  network: page('/network-deployment', 'Network & Deployment', 'CommNet Network & Relay Deployment',
    'Plan an equatorial relay constellation in Kerbal Space Program. Check antenna range, surface coverage, orbital clearance and resonant deployment burns.'),
  signals: page('/signals', 'Signals', 'CommNet Signals & Kerbalism Science',
    'Compare direct and multi-hop CommNet links, inspect orbital signal graphs and estimate Kerbalism science rates for planets and moons in KSP.'),
  timeline: page('/timeline', 'Timeline', 'Mission Timeline Preview',
    'Learn what the planned KSP mission timeline will cover and where to review maneuver sequences today. Campaign scheduling is not yet available.'),
  bodies: page('/bodies', 'Bodies', 'Celestial Body Data',
    'Browse existing planet and moon data for your KSP planetary system. Inspect available physical and orbital references without changing your relay plan.'),
  commnet: page('/commnet', 'CommNet', 'CommNet & Kerbalism Relay Planner',
    'Plan KSP CommNet relay networks, antenna signal strength, multi-hop links, orbital geometry and Kerbalism transmission efficiency and science rates.'),
}

export type Route = keyof typeof routes
export const routeIds = Object.keys(routes) as Route[]
export const workspaces = routeIds.filter(id => id !== 'commnet')

export function resolveRoute(pathname: string) {
  return routeIds.find(id => {
    const { path, entry } = routes[id]
    return pathname === path || pathname === '/' + entry || (path !== '/' && pathname === path + '/')
  })
}

export function pageSchema(id: Route) {
  const { canonical, title, description } = routes[id]
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': canonical + '#webpage',
    url: canonical,
    name: title,
    description,
    isPartOf: { '@id': site + '#website' },
    mainEntity: { '@id': site + '#application' },
  })
}
