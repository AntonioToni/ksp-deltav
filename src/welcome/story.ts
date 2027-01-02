export const steps = [
  ['welcome', 'Welcome to KSP Mission Planner',
    'Plan a trip to Duna, stay connected and track each maneuver.',
    'In Mission, the highlighted route starts at Kerbin and visits the Mun before Duna.'],
  ['route', 'Plan your route',
    'Add a Mun stop, check your delta-v total and open Maneuvers for the breakdown.',
    'Kerbin to Duna via the Mun needs 4,345 m/s including 10% reserve.'],
  ['network', 'Plan a relay network',
    'Choose a Duna constellation and see the time between satellite releases.',
    'Network & Deployment shows three satellites and a release interval of 1 h 22 min 3.046 s.'],
  ['signals', 'Check the link home',
    'Use Signals to test a direct connection from Duna to Kerbin.',
    'The direct path shows 98.65% signal strength over 10.861 Gm.'],
  ['overview', 'Organize your missions',
    'See your missions together and spot scheduling conflicts before they happen.',
    'Red Horizon shows three Duna releases. Mun Relay and Kerbin Station checks overlap by 12 minutes.'],
  ['connect', 'Connect your plans',
    'Copy a plan to Timeline, schedule releases and check the signal at each event.',
    'Schedule from the independent deployment copy. Release 1 supplies 05:50:00.5 for a read-only check of attached Signals. Strength is 98.65%. No relay is created.'],
  ['finish', 'Start planning',
    'Explore worlds in Bodies, switch systems in the header or save and share with Plans.',
    'Duna in the Body Library. The Stock system selector is beside Plans.'],
] as const

export const updates = [
  ['Redesigned workspaces', 'Find Relays tools in Network & Deployment and Signals. Your CommNet bookmark still works.'],
  ['Mission Timeline', 'Keep an independent plan copy and schedule releases for each mission.'],
  ['Body Library', 'Search Bodies for a planet or moon and check its orbit.'],
] as const

export const hints = {
  mouse: {
    route: 'Right-click a map point for more actions.',
    signals: 'Right-click a planet for actions.',
    overview: 'Right-click a lane to add an event there.',
    agenda: 'Switch to Timeline, then right-click a mission lane.',
    actions: 'Right-click map points or mission lanes for shortcuts.',
  },
  touch: {
    route: 'Tap ⋯ for map actions or to pick a point.',
    signals: 'Tap ⋯ to choose a map target.',
    overview: 'Tap a ruler tick, then Add at this time.',
    agenda: 'Switch to Timeline, then tap a ruler tick.',
    actions: 'Tap ⋯ on a map or a ruler tick in Timeline.',
  },
  keyboard: {
    route: 'Focus a map point and press Shift+F10.',
    signals: 'Focus a planet and press Shift+F10.',
    overview: 'Focus a mission lane and press Shift+F10.',
    agenda: 'In Timeline, focus a lane and press Shift+F10.',
    actions: 'Press Shift+F10 on a focused map point or mission lane.',
  },
  hybrid: {
    route: 'Right-click a map point or use ⋯.',
    signals: 'Right-click a planet or use ⋯.',
    overview: 'Right-click a lane or tap a ruler tick.',
    agenda: 'Switch to Timeline for lane and ruler shortcuts.',
    actions: 'Right-click a map point or use ⋯ on the map.',
  },
}
