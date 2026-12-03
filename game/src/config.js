// NEON CIRCUIT — configuration: one place for every number that shapes the game.
// Track, cars, race rules and colours live here so tuning never touches logic.
export const GAME = {
  title: 'NEON CIRCUIT',
  laps: 3,
  canvasW: 1280,
  canvasH: 720,
  // Fixed-step simulation: every run of the same seed takes the same steps.
  dt: 1 / 60,
  seed: 1,
};

// The circuit: control points of a closed Catmull-Rom loop, world units.
// Clockwise from the start line: a long south straight, a kink, an S up the
// east side, a sweeping carousel, the north straight with a V chicane, and a
// tight hairpin down the west side back to the line. The start/finish line
// sits mid-straight at (1100, 1400), heading east, so the grid faces down a
// straight and every section is at least a road-width from every other.
export const TRACK_POINTS = [
  [1100, 1400],
  [1700, 1400],
  [2050, 1360],
  [2200, 1150],
  [2150, 850],
  [2280, 620],
  [2100, 420],
  [1750, 330],
  [1400, 300],
  [1200, 480],
  [1000, 300],
  [650, 340],
  [420, 480],
  [330, 800],
  [420, 1080],
  [550, 1300],
  [600, 1400],
];

export const TRACK = {
  samples: 720,
  roadHalf: 46,
  shoulder: 26,
  // How far behind the line the back of the grid sits. Small enough that
  // every row stands on the start straight, not in the final corner.
  gridBack: 60,
  gridGap: 58,
  gridRowGap: 64,
};

// Car profiles: each field car plays differently — grip, top speed, launch.
export const CARS = [
  {
    id: 'player', name: 'VEX-9', driver: 'YOU', color: '#22d3ee', accent: '#a5f3fc',
    top: 645, accel: 465, grip: 1.0, steer: 1.0,
    body: { len: 46, wid: 22, nose: 'wedge', spoiler: 'big' },
  },
  {
    id: 'kobalt', name: 'KOBALT', driver: 'KOBALT', color: '#38bdf8', accent: '#bae6fd',
    top: 605, accel: 485, grip: 1.16, steer: 1.08,
    body: { len: 48, wid: 21, nose: 'round', spoiler: 'small' },
  },
  {
    id: 'magma', name: 'MAGMA', driver: 'MAGMA', color: '#fb7185', accent: '#fecdd3',
    top: 705, accel: 405, grip: 0.9, steer: 0.94,
    body: { len: 50, wid: 24, nose: 'flat', spoiler: 'huge' },
  },
  {
    id: 'volt', name: 'VOLT', driver: 'VOLT', color: '#facc15', accent: '#fef08a',
    top: 620, accel: 545, grip: 1.0, steer: 1.02,
    body: { len: 42, wid: 21, nose: 'wedge', spoiler: 'none' },
  },
  {
    id: 'orchid', name: 'ORCHID', driver: 'ORCHID', color: '#c084fc', accent: '#e9d5ff',
    top: 640, accel: 450, grip: 1.06, steer: 1.0,
    body: { len: 46, wid: 22, nose: 'round', spoiler: 'big' },
  },
  {
    id: 'jade', name: 'JADE', driver: 'JADE', color: '#34d399', accent: '#a7f3d0',
    top: 612, accel: 470, grip: 1.12, steer: 1.05,
    body: { len: 47, wid: 21, nose: 'flat', spoiler: 'small' },
  },
];

export const PALETTE = {
  bg: '#070a14',
  bgGlow: '#0b1030',
  asphalt: '#232a3d',
  asphaltEdge: '#2e3852',
  line: '#facc15',
  edgeOuter: '#22d3ee',
  edgeInner: '#e879f9',
  grass: '#0a0f1e',
  grid: '#111831',
  panel: 'rgba(7, 12, 28, 0.82)',
  panelEdge: 'rgba(34, 211, 238, 0.55)',
  text: '#e8f6ff',
  dim: '#8fa3c8',
  gold: '#facc15',
  red: '#fb7185',
};

export const CONTROLS_TEXT = 'ARROWS / WASD — drive    SPACE — brake    R — restart    ENTER — race';
