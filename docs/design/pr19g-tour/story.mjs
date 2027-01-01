export const original = [
  ['Welcome to KSP Mission Planner',
    'Plan a trip to Duna, check communications and track each maneuver.',
    'A highlighted Mission route runs from Kerbin via the Mun to Duna.'],
  ['Plan your route',
    'Choose a destination in Mission, add stops and open Maneuvers for your delta-v budget.',
    'Kerbin to Duna with one Mun stop and 10% reserve needs 4,345 m/s.'],
  ['Stay connected',
    'Plan relay coverage in Network & Deployment and check the separate path home in Signals.',
    'Three satellites around Duna. A separate direct Duna to Kerbin link has 98.65% strength.'],
  ['Bring it into Timeline',
    'Save a separate copy, then schedule releases and inspect Signals at each saved time.',
    'Choose Add to Timeline. On Duna release 1, Inspect Signals estimates 98.65% at its saved start.'],
  ['Start planning',
    'Explore worlds in Bodies, switch systems in the header or save and share with Plans.',
    'Duna in the Body library. The Stock system selector is beside Plans.'],
]

export const changes = [
  ['Looking for Relays?', 'Network & Deployment and Signals now have their own workspaces. Your CommNet bookmark still works.'],
  ['Timeline', 'Copy a plan to a mission. Leave tasks undated or schedule releases and inspect Signals at an event.'],
  ['Bodies', 'Find a moon, check its orbit and follow the link to its parent.'],
  ['Map actions', 'Right-click a Mission or Signals marker, press Shift+F10 or tap the actions menu.'],
  ['Signals', 'Preview an orbital relay on the map before adding it to your path.'],
]

const short = ['welcome','route','comms','timeline','finish']
const first = ['welcome','route','network','signals']
export const sequences = {
  h: short, 5: short, 6: [...first,'timeline','finish'], 7: [...first,'schedule','inspect','finish'],
}

export const story = {
  welcome: ['Welcome to KSP Mission Planner',
    'Plan a trip to Duna, stay connected and track each maneuver.',
    'In Mission, the highlighted route starts at Kerbin and visits the Mun before Duna.'],
  route: ['Plan your route',
    'Add a Mun stop, check your delta-v total and open Maneuvers for the breakdown.',
    'Kerbin to Duna via the Mun needs 4,345 m/s including 10% reserve.'],
  comms: ['Stay connected',
    'Plan a Duna network, then check a separate link home in Signals.',
    'A three-satellite layout and a direct Duna to Kerbin link at 98.65% strength.'],
  network: ['Plan a relay network',
    'Choose a Duna constellation and see the time between satellite releases.',
    'Network & Deployment shows three satellites and a release interval of 1 h 22 min 3.046 s.'],
  signals: ['Check the link home',
    'Use Signals to test a direct connection from Duna to Kerbin.',
    'The direct path shows 98.65% signal strength over 10.861 Gm.'],
  timeline: ['Schedule and check releases',
    'Copy a plan to Timeline, schedule releases and inspect attached Signals at a saved time.',
    'Add to Timeline saves a separate copy. Choose Add 3 releases. Inspect Signals shows 98.65% at 05:50:00.5.'],
  schedule: ['Schedule the releases',
    'Copy your plan to a Timeline mission, then choose which releases to schedule.',
    'Add to Timeline saves an independent copy. Confirm Add 3 releases to create dated events.'],
  inspect: ['Check the signal at release',
    'Open a dated event to inspect the attached Signals plan at that exact time.',
    'Release 1 at Y1 D426 05:50:00.5 gives a read-only estimate of 98.65%.'],
  finish: ['Start planning', ...original[4].slice(1)],
}

export const updates = [
  ['Redesigned workspaces', 'Find Relays tools in Network & Deployment and Signals. Your CommNet bookmark still works.'],
  ['Mission Timeline', 'Keep an independent plan copy and schedule releases for each mission.'],
  ['Body Library', 'Search Bodies for a planet or moon and check its orbit.'],
]

// In art coordinates. Follow the actual map edges out and back via Mun orbit.
export const trace = {
  desktop: 'M491 315 L369 336 L300 355 L369 336 L491 315 V251 L417 156 L364 108 H300',
  phone: 'M295 353 H195 H295 V328 L270 303 V113 L263 105 H171',
}
