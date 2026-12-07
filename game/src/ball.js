// The ball: friction, post bounces, shot arc (fake z), motion trail.
// One job: where the ball is and how it got there.
import { GOAL, PITCH, TUNE } from './config.js';

export function createBall() {
  return {
    x: PITCH.cx, y: PITCH.cy, z: 0, vz: 0,
    vx: 0, vy: 0,
    owner: null, // the player dribbling it, or null when loose
    trail: [], // recent positions, for the pass/shot trail
    lastKick: 0,
  };
}

export function kickBall(ball, tx, ty, speed, arc = 0) {
  const dx = tx - ball.x; const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = arc > 0 ? Math.sqrt(2 * 900 * arc) : 0; // arc in px of height
  ball.owner = null;
  ball.lastKick = 0;
}

// Dribbling: the ball rides just ahead of its owner.
export function dribbleBall(ball, p, dt) {
  const fx = p.facing;
  const tx = p.x + fx * 16;
  const ty = p.y + 4;
  ball.x += (tx - ball.x) * Math.min(1, dt * 14);
  ball.y += (ty - ball.y) * Math.min(1, dt * 14);
  ball.vx = p.vx; ball.vy = p.vy;
  ball.z = 0; ball.vz = 0;
}

export function stepBall(ball, world, dt) {
  if (ball.owner) return; // dribbling is handled by dribbleBall
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Fake gravity on the shot arc.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 900 * dt;
    if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
  }
  // Friction.
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 0) {
    const ns = Math.max(0, sp - sp * TUNE.ballFriction * dt - 14 * dt);
    ball.vx = (ball.vx / sp) * ns;
    ball.vy = (ball.vy / sp) * ns;
  }
  // Top/bottom walls bounce; goal lines let the ball through only in the mouth.
  if (ball.y < PITCH.top + TUNE.ballRadius) { ball.y = PITCH.top + TUNE.ballRadius; ball.vy = Math.abs(ball.vy) * 0.55; }
  if (ball.y > PITCH.bottom - TUNE.ballRadius) { ball.y = PITCH.bottom - TUNE.ballRadius; ball.vy = -Math.abs(ball.vy) * 0.55; }
  const cy = PITCH.cy;
  const inMouth = ball.y > cy - GOAL.mouth / 2 && ball.y < cy + GOAL.mouth / 2;
  if (!inMouth) {
    if (ball.x < PITCH.left + TUNE.ballRadius) { ball.x = PITCH.left + TUNE.ballRadius; ball.vx = Math.abs(ball.vx) * 0.55; }
    if (ball.x > PITCH.right - TUNE.ballRadius) { ball.x = PITCH.right - TUNE.ballRadius; ball.vx = -Math.abs(ball.vx) * 0.55; }
  }
  // Goal posts: small circles at the mouth corners bounce the ball.
  for (const gx of [PITCH.left, PITCH.right]) {
    for (const gy of [cy - GOAL.mouth / 2, cy + GOAL.mouth / 2]) {
      const dx = ball.x - gx; const dy = ball.y - gy;
      const d = Math.hypot(dx, dy);
      if (d < TUNE.ballRadius + 4 && d > 0.01) {
        const nx = dx / d; const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) { ball.vx -= 2 * dot * nx; ball.vy -= 2 * dot * ny; }
        ball.x = gx + nx * (TUNE.ballRadius + 4);
        ball.y = gy + ny * (TUNE.ballRadius + 4);
      }
    }
  }
  // Trail for the pass/shot read.
  ball.trail.unshift({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.pop();
  ball.lastKick += dt;
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// A loose ball close and slow enough to trap.
export function canTrap(ball, p) {
  if (ball.owner) return false;
  const d = Math.hypot(ball.x - p.x, ball.y - p.y);
  return d < 26 && ballSpeed(ball) < 420 && ball.z < 26;
}
