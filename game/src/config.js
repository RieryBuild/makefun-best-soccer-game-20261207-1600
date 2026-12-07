// Lumen League — Floodlight Cup: tuning, teams, palette, pitch geometry.
// One job: every number the game balances on lives here, nowhere else.
export const VIEW = { width: 1280, height: 720 };

// The pitch sits inside the stands: top stand 8..96, bottom stand 624..712.
export const PITCH = {
  left: 96, top: 112, right: 1184, bottom: 608,
  get width() { return this.right - this.left; },
  get height() { return this.bottom - this.top; },
  get cx() { return (this.left + this.right) / 2; },
  get cy() { return (this.top + this.bottom) / 2; },
};

export const GOAL = { depth: 26, mouth: 132 }; // goal mouth height, px
export const MATCH_SECONDS = 180; // one 3:00 period, clock counts down
export const STEP = 1 / 60; // fixed simulation step

export const TEAMS = {
  ember: {
    key: 'ember', name: 'EMBER', short: 'EMB', home: true,
    shirt: '#ff7a1a', shorts: '#ffffff', socks: '#ff7a1a', skin: '#8a5a3b',
    gkShirt: '#ffd21a', number: '#ffffff',
  },
  tide: {
    key: 'tide', name: 'TIDE', short: 'TDE', home: false,
    shirt: '#14b8a6', shorts: '#0f2e3d', socks: '#14b8a6', skin: '#e8b98a',
    gkShirt: '#e14eca', number: '#ffffff',
  },
};

// Formation anchors, as fractions of the pitch (attacking right for Ember,
// left for Tide). Roles: GK, DF, DF, FW, FW.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.50, num: 1 },
  { role: 'DF', x: 0.22, y: 0.28, num: 2 },
  { role: 'DF', x: 0.22, y: 0.72, num: 3 },
  { role: 'FW', x: 0.42, y: 0.32, num: 9 },
  { role: 'FW', x: 0.42, y: 0.68, num: 10 },
];

export const TUNE = {
  walkSpeed: 168,
  sprintMul: 1.45,
  accel: 1500,
  friction: 900,
  staminaMax: 100,
  sprintDrain: 24, // per second while sprinting
  staminaRegen: 13, // per second while not sprinting
  tiredBelow: 25, // below this: slower + weaker shots
  tiredSpeedMul: 0.78,
  tiredShotMul: 0.7,
  passSpeed: 400,
  passLead: 0.55, // seconds of the receiver's motion led
  shootMin: 300, shootMax: 660, // charged shot speed
  shootChargeTime: 0.9, // seconds to full charge
  shotArc: 52, // max ball height (px of fake z) on a full-power shot
  ballFriction: 0.55, // ball decel per second (fraction)
  ballRadius: 9,
  playerRadius: 13,
  tackleRange: 30,
  tackleCooldown: 0.8,
  pressSpeed: 1.06, // defenders press slightly faster than walk
  gkRange: 46, // how far the keeper comes off the line
  goalCelebrate: 3.2, // seconds of the goal celebration
  kickoffPause: 0.9,
};

// Night palette: one mood, committed — floodlit green, navy sky, warm light.
export const PALETTE = {
  skyTop: '#0a1230', skyBottom: '#16224d',
  stand: '#101a3a', standEdge: '#233058',
  pitchA: '#2e8b3a', pitchB: '#2a7f35', pitchLine: 'rgba(255,255,255,0.92)',
  flood: 'rgba(255,244,200,0.20)',
  hudBg: 'rgba(8,12,28,0.82)', hudLine: 'rgba(255,255,255,0.25)',
  text: '#ffffff', muted: 'rgba(255,255,255,0.65)',
  accent: '#ffd21a',
};
