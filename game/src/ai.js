// Opponent + teammate brains: pressing, runs, shape, goalkeeping.
// One job: what every player WITHOUT the ball (or without the user) does.
import { GOAL, PITCH, TEAMS, TUNE } from './config.js';
import { steerPlayer, tiredMul } from './players.js';

function nearestTo(players, x, y) {
  let best = null; let bd = Infinity;
  for (const p of players) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = p; }
  }
  return { player: best, dist: bd };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

// The controlled player switches to the teammate nearest the ball when the
// other team has it, or after a pass. Returns the new controlled player.
export function autoSwitch(teams, controlled, ball) {
  const myTeam = teams[controlled.team];
  const { player } = nearestTo(myTeam, ball.x, ball.y);
  return player || controlled;
}

// Where a player should stand when their team does NOT have the ball:
// their anchor, shifted toward the ball, holding team shape.
export function shapeTarget(p, ball, hasBall) {
  const dir = TEAMS[p.team].home ? 1 : -1;
  const attackX = p.homeX + dir * (ball.x - PITCH.cx) * 0.22;
  const attackY = p.homeY + (ball.y - PITCH.cy) * 0.3;
  if (p.role === 'GK') return { x: p.homeX, y: clamp(ball.y, PITCH.cy - 70, PITCH.cy + 70) };
  return { x: clamp(attackX, PITCH.left + 20, PITCH.right - 20), y: clamp(attackY, PITCH.top + 20, PITCH.bottom - 20) };
}

// A teammate's run when our team has the ball: push up-field into space,
// the far forward making the run behind the defence.
export function runTarget(p, ball, teams, rngT) {
  const dir = TEAMS[p.team].home ? 1 : -1;
  const goal = dir === 1 ? PITCH.right : PITCH.left;
  const lane = p.role === 'FW'
    ? { x: goal - dir * (60 + (p.num === 9 ? 130 : 200)), y: p.num === 9 ? PITCH.top + 120 : PITCH.bottom - 120 }
    : { x: p.homeX + dir * 90, y: p.homeY + (ball.y > PITCH.cy ? -60 : 60) };
  // Drift with the ball so the shape stays connected.
  lane.x = clamp(lane.x + (ball.x - PITCH.cx) * 0.08, PITCH.left + 20, PITCH.right - 20);
  lane.y = clamp(lane.y, PITCH.top + 20, PITCH.bottom - 20);
  return lane;
}

export function stepAI(teams, controlled, ball, dt, rng) {
  const carrier = ball.owner;
  const myTeamKey = carrier ? carrier.team : null;
  for (const key of ['ember', 'tide']) {
    const mine = teams[key];
    const theirs = teams[key === 'ember' ? 'tide' : 'ember'];
    const weHaveBall = myTeamKey === key;
    for (const p of mine) {
      if (p === controlled) continue;
      if (p.role === 'GK') {
        // Keeper tracks the ball along the goal line, comes out on close shots.
        const goal = key === 'ember' ? PITCH.left + 14 : PITCH.right - 14;
        const ballClose = Math.abs(ball.x - goal) < 260;
        const out = (key === 'ember' ? 1 : -1) * TUNE.gkRange * 0.4;
        const tx = ballClose ? goal + out + (ball.x - goal) * 0.18 : goal;
        const ty = clamp(ball.y, PITCH.cy - 64, PITCH.cy + 64);
        steerPlayer(p, tx, ty, p.speed * 0.9, dt);
        continue;
      }
      if (weHaveBall) {
        const t = runTarget(p, ball, teams, rng);
        steerPlayer(p, t.x, t.y, p.speed * 0.92 * tiredMul(p), dt);
      } else if (carrier) {
        // Press: the two nearest outfielders hunt the carrier; the rest hold.
        const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
        const rank = mine.filter((q) => q.role !== 'GK')
          .map((q) => ({ q, d: Math.hypot(q.x - carrier.x, q.y - carrier.y) }))
          .sort((a, b) => a.d - b.d);
        const pressIdx = rank.findIndex((r) => r.q === p);
        if (pressIdx >= 0 && pressIdx < 2) {
          const sp = p.speed * TUNE.pressSpeed * tiredMul(p);
          steerPlayer(p, carrier.x, carrier.y, sp, dt);
          // A presser close behind the carrier pokes the ball loose.
          if (d < 24 && p.tackleCd <= 0 && rng() < dt * 0.9) {
            p.tackleCd = TUNE.tackleCooldown;
            ball.owner = null;
            ball.vx = (ball.x - carrier.x) * 6 + (rng() - 0.5) * 160;
            ball.vy = (ball.y - carrier.y) * 6 + (rng() - 0.5) * 160;
          }
        } else {
          const t = shapeTarget(p, ball, false);
          steerPlayer(p, t.x, t.y, p.speed * 0.85, dt);
        }
      } else {
        // Loose ball: nearest outfielder chases it, the rest hold shape.
        const { player, dist } = nearestTo(mine.filter((q) => q.role !== 'GK'), ball.x, ball.y);
        if (player === p && dist < 600) {
          steerPlayer(p, ball.x, ball.y, p.speed * tiredMul(p), dt);
        } else {
          const t = shapeTarget(p, ball, false);
          steerPlayer(p, t.x, t.y, p.speed * 0.85, dt);
        }
      }
    }
  }
}
