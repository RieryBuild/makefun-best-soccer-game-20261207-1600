// One simulation step: input intent in, match state out. One job: the rules.
// Used by the live loop (main.js, real input) and by the shot stager
// (shots.js, autopilot intent) — the same rules, the same frames.
import { GOAL, PITCH, TEAMS, TUNE } from './config.js';
import { ballSpeed, canTrap, createBall, dribbleBall, kickBall, stepBall } from './ball.js';
import { allPlayers, dampPlayer, steerPlayer, tiredMul, updateStamina } from './players.js';
import { autoSwitch, stepAI } from './ai.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, kickoff, onGoal, stepClock, stepGoal } from './match.js';

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

function bestReceiver(m, from, aim) {
  // The teammate best aligned with the aim direction from the passer.
  const mates = m.teams[from.team].filter((p) => p !== from);
  let best = null; let bestScore = -Infinity;
  for (const p of mates) {
    const dx = p.x - from.x; const dy = p.y - from.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx * aim.x + dy * aim.y) / d; // 1 = straight ahead
    const score = align * 2 - d / 500;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  return best;
}

export function stepSim(ctx, intent, dt) {
  const { match: m, world, rng, audio } = ctx;
  const events = [];
  if (m.screen !== SCREEN_PLAY && m.screen !== SCREEN_GOAL) return events;

  // Goal celebration: freeze, count down, then kick off to the conceder.
  if (m.screen === SCREEN_GOAL) {
    if (stepGoal(m, dt)) {
      const conceder = m.lastScorer === 'ember' ? 'tide' : 'ember';
      kickoff(m, conceder, rng);
      events.push('kickoff');
    }
    return events;
  }

  // Kickoff freeze.
  if (m.kickoffTimer > 0) {
    m.kickoffTimer -= dt;
    return events;
  }

  const controlled = m.controlled;
  const ball = m.ball;

  // --- Controlled player: move / sprint / stamina.
  const move = intent.move || { x: 0, y: 0 };
  const sprinting = !!intent.sprint && controlled.stamina > 0 && (move.x !== 0 || move.y !== 0);
  const speed = controlled.speed * (sprinting ? TUNE.sprintMul : 1) * tiredMul(controlled);
  if (move.x !== 0 || move.y !== 0) {
    steerPlayer(controlled, controlled.x + move.x * 60, controlled.y + move.y * 60, speed, dt);
  } else {
    dampPlayer(controlled, dt);
  }
  updateStamina(controlled, sprinting, dt);
  world.clampToPitch(controlled, 13);

  // --- Pass: X or click — to the aimed teammate (or toward the click point).
  if (intent.pass && ball.owner === controlled) {
    let target = null;
    if (intent.pass.player) target = intent.pass.player;
    else if (intent.pass.x !== undefined) {
      const mates = m.teams[controlled.team].filter((p) => p !== controlled);
      let bd = Infinity;
      for (const p of mates) {
        const d = Math.hypot(p.x - intent.pass.x, p.y - intent.pass.y);
        if (d < bd) { bd = d; target = p; }
      }
      if (bd > 90) target = null; // clicked open space: pass toward it
    }
    let tx; let ty;
    if (target) {
      tx = target.x + target.vx * TUNE.passLead;
      ty = target.y + target.vy * TUNE.passLead;
    } else if (intent.pass.x !== undefined) {
      tx = intent.pass.x; ty = intent.pass.y;
    } else {
      const aim = (move.x !== 0 || move.y !== 0) ? move : { x: controlled.facing, y: 0 };
      target = bestReceiver(m, controlled, aim);
      if (target) { tx = target.x + target.vx * TUNE.passLead; ty = target.y + target.vy * TUNE.passLead; }
      else { tx = controlled.x + aim.x * 200; ty = controlled.y + aim.y * 200; }
    }
    kickBall(ball, tx, ty, TUNE.passSpeed * (0.9 + controlled.stamina / 500), 0);
    if (audio) audio.pass();
    events.push('pass');
    if (target) m.controlled = target;
  }

  // --- Shoot: charged release toward the opponent's goal.
  if (intent.shoot !== null && intent.shoot !== undefined && ball.owner === controlled) {
    const power = intent.shoot; // 0..1
    const goal = world.attackGoal(controlled.team);
    const aimY = PITCH.cy + (controlled.y - PITCH.cy) * 0.3 + (rng() - 0.5) * 110;
    const tired = tiredMul(controlled);
    const speedShot = (TUNE.shootMin + (TUNE.shootMax - TUNE.shootMin) * power) * tired;
    const arc = TUNE.shotArc * power * tired;
    kickBall(ball, goal.x, aimY, speedShot, arc);
    if (audio) audio.kick(power);
    events.push('shot');
    m.controlled = autoSwitch(m.teams, controlled, ball);
  }

  // --- Tackle: poke the ball loose from a nearby carrier.
  if (intent.tackle && controlled.tackleCd <= 0) {
    controlled.tackleCd = TUNE.tackleCooldown;
    const carrier = ball.owner;
    if (carrier && carrier.team !== controlled.team) {
      const d = Math.hypot(carrier.x - controlled.x, carrier.y - controlled.y);
      if (d < TUNE.tackleRange + 14) {
        ball.owner = null;
        ball.vx = (ball.x - carrier.x) * 5 + (rng() - 0.5) * 200;
        ball.vy = (ball.y - carrier.y) * 5 + (rng() - 0.5) * 200;
        if (audio) audio.tackle();
        events.push('tackle');
      }
    }
  }

  // --- Everyone else thinks.
  stepAI(m.teams, m.controlled, ball, dt, rng);

  // --- Ball: dribble with its owner, or fly free.
  if (ball.owner) {
    dribbleBall(ball, ball.owner, dt);
  } else {
    stepBall(ball, world, dt);
    // Goalkeeper save: a fast ball on target that reaches the keeper's
    // reach is parried — unless it is placed in a corner the keeper
    // cannot cover. The keeper tracks the ball, so central shots are
    // saved and corner shots score.
    const bs = ballSpeed(ball);
    if (bs > 300) {
      for (const key of ['ember', 'tide']) {
        const gk = m.teams[key].find((p) => p.role === 'GK');
        const towardGoal = (key === 'ember' && ball.vx < 0) || (key === 'tide' && ball.vx > 0);
        if (towardGoal && Math.abs(ball.x - gk.x) < 46 && Math.abs(ball.y - gk.y) < 30) {
          ball.vx = -ball.vx * 0.45;
          ball.vy += (rng() - 0.5) * 280;
          ball.vz = Math.min(ball.vz + 12, 30);
          if (audio) audio.tackle();
          events.push('save');
          break;
        }
      }
    }
    // Trapping: the nearest close, slow-enough player takes it.
    if (ball.z < 26) {
      let best = null; let bd = Infinity;
      for (const p of allPlayers(m.teams)) {
        if (p.role === 'GK' && Math.abs(p.x - ball.x) > 200) continue;
        const d = Math.hypot(p.x - ball.x, p.y - ball.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (best && bd < 26 && ballSpeed(ball) < 420) {
        ball.owner = best;
        ball.vx = 0; ball.vy = 0;
        if (best.team === 'ember') m.controlled = best;
        else m.controlled = autoSwitch(m.teams, m.controlled, ball);
        events.push('trap');
      }
    }
  }

  // --- Goals.
  const scorer = world.goalScored(ball);
  if (scorer) {
    onGoal(m, scorer);
    if (audio) audio.goalCheer();
    events.push(`goal:${scorer}`);
    return events;
  }

  // --- Clock.
  if (stepClock(m, dt) === 'fulltime') {
    if (audio) audio.whistle(true);
    events.push('fulltime');
  }
  return events;
}
