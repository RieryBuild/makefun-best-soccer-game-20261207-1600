// Players: capsule figures with roles, stamina, and a readable kit.
// One job: who a player is, how they move, how tired they are.
import { FORMATION, PITCH, TEAMS, TUNE } from './config.js';

let NEXT_ID = 1;

export function createPlayer(teamKey, slot, rng) {
  const team = TEAMS[teamKey];
  const anchor = FORMATION[slot];
  const dir = team.home ? 1 : -1; // Ember attacks right, Tide attacks left
  const ax = PITCH.left + (team.home ? anchor.x : 1 - anchor.x) * PITCH.width;
  const ay = PITCH.top + anchor.y * PITCH.height;
  return {
    id: NEXT_ID += 1,
    team: teamKey, role: anchor.role, num: anchor.num,
    x: ax, y: ay, vx: 0, vy: 0,
    homeX: ax, homeY: ay,
    facing: dir, // -1 left, 1 right
    stamina: 100,
    speed: TUNE.walkSpeed * (0.94 + rng() * 0.12),
    tackleCd: 0,
    runPhase: rng() * Math.PI * 2,
    moving: false,
  };
}

export function createTeams(rng) {
  const ember = [];
  const tide = [];
  for (let i = 0; i < 5; i += 1) {
    ember.push(createPlayer('ember', i, rng));
    tide.push(createPlayer('tide', i, rng));
  }
  return { ember, tide };
}

export function allPlayers(teams) {
  return [...teams.ember, ...teams.tide];
}

export function tiredMul(p) {
  return p.stamina < TUNE.tiredBelow ? TUNE.tiredSpeedMul : 1;
}

// Move a player toward (tx, ty) at up to `speed`, with acceleration.
// Returns true when the player is moving.
export function steerPlayer(p, tx, ty, speed, dt) {
  const dx = tx - p.x; const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) { p.moving = false; return false; }
  const want = Math.min(speed, (d / dt) * 0.5 + speed * 0.4);
  const ax = (dx / d) * TUNE.accel; const ay = (dy / d) * TUNE.accel;
  p.vx += ax * dt; p.vy += ay * dt;
  const v = Math.hypot(p.vx, p.vy);
  const cap = want;
  if (v > cap) { p.vx = (p.vx / v) * cap; p.vy = (p.vy / v) * cap; }
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.facing = p.vx !== 0 ? Math.sign(p.vx) : p.facing;
  p.moving = v > 12;
  if (p.moving) p.runPhase += dt * v * 0.045;
  return true;
}

// Friction when nobody steers the player.
export function dampPlayer(p, dt) {
  const f = Math.max(0, 1 - (TUNE.friction / Math.max(1, Math.hypot(p.vx, p.vy))) * dt);
  p.vx *= f; p.vy *= f;
  p.x += p.vx * dt; p.y += p.vy * dt;
  p.moving = Math.hypot(p.vx, p.vy) > 12;
  if (p.moving) p.runPhase += dt * Math.hypot(p.vx, p.vy) * 0.045;
}

// Sprint drains stamina; standing still restores it.
export function updateStamina(p, sprinting, dt) {
  if (sprinting && p.moving) p.stamina = Math.max(0, p.stamina - TUNE.sprintDrain * dt);
  else p.stamina = Math.min(TUNE.staminaMax, p.stamina + TUNE.staminaRegen * dt);
  if (p.tackleCd > 0) p.tackleCd -= dt;
}
