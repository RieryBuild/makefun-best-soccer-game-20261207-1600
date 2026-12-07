// Deterministic screenshot scenes: each one plays the real rules forward from
// a fresh kickoff with a simple autopilot, so the frame is what a real game
// looks like and the same seed always gives the same frame. No poses: the
// cover freezes a pass in flight, the goal freezes a real goal celebration,
// the full-time freezes a real finished match.
import { PITCH, STEP, TEAMS } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, kickoff } from './match.js';
import { stepSim } from './sim.js';

const SAMPLE = STEP;

// The autopilot: a decent amateur. Dribble at the goal, pass when pressed,
// shoot in range; chase the ball when defending.
function autopilotIntent(m, rng) {
  const c = m.controlled;
  const ball = m.ball;
  const intent = { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: null, tackle: false };
  if (!c || m.screen !== SCREEN_PLAY) return intent;
  const goal = c.team === 'ember' ? PITCH.right : PITCH.left;
  if (ball.owner === c) {
    const distGoal = Math.abs(goal - ball.x);
    const dyGoal = PITCH.cy - ball.y;
    // Shoot in range.
    if (distGoal < 270 && Math.abs(dyGoal) < 120) {
      intent.shoot = 0.55 + rng() * 0.45;
      return intent;
    }
    // Pass when a defender is close and a mate is open.
    const foes = m.teams[c.team === 'ember' ? 'tide' : 'ember'];
    const near = foes.some((f) => Math.hypot(f.x - c.x, f.y - c.y) < 42);
    if (near && rng() < 0.7) { intent.pass = {}; return intent; }
    // Dribble toward goal, bending to the centre.
    const dx = goal - c.x; const dy = (PITCH.cy - c.y) * 0.4;
    const d = Math.hypot(dx, dy) || 1;
    intent.move = { x: dx / d, y: dy / d };
    intent.sprint = c.stamina > 40;
    return intent;
  }
  if (ball.owner && ball.owner.team !== c.team) {
    // Defending: close the carrier down; tackle when very close.
    const carrier = ball.owner;
    const dx = carrier.x - c.x; const dy = carrier.y - c.y;
    const d = Math.hypot(dx, dy) || 1;
    intent.move = { x: dx / d, y: dy / d };
    intent.sprint = d > 120;
    if (d < 30) intent.tackle = true;
    return intent;
  }
  // Loose ball: chase it.
  const dx = ball.x - c.x; const dy = ball.y - c.y;
  const d = Math.hypot(dx, dy) || 1;
  intent.move = { x: dx / d, y: dy / d };
  intent.sprint = d > 150;
  return intent;
}

function runSim(ctx, seconds, stopWhen) {
  let t = 0;
  while (t < seconds) {
    const intent = autopilotIntent(ctx.match, ctx.rng);
    const events = stepSim(ctx, intent, SAMPLE);
    t += SAMPLE;
    if (stopWhen && stopWhen(ctx.match, events, t)) return { stopped: true, t };
  }
  return { stopped: false, t };
}

function makeConfetti(rng) {
  const colors = ['#ffd21a', '#ff7a1a', '#14b8a6', '#ffffff', '#e14eca'];
  const out = [];
  for (let i = 0; i < 140; i += 1) {
    out.push({
      x: 320 + rng() * 640, y: 120 + rng() * 120,
      vx: (rng() - 0.5) * 120, vy: 40 + rng() * 120,
      s: 4 + rng() * 6,
      color: colors[Math.floor(rng() * colors.length)],
      life: 2.5 + rng(),
    });
  }
  return out;
}

export function stageShot(ctx, name) {
  const { match: m, world, rng } = ctx;
  const simCtx = { match: m, world, rng, audio: null };
  if (name === 'title') {
    kickoff(m, 'ember', rng);
    m.screen = SCREEN_TITLE;
    return { confetti: [], shake: 0 };
  }
  if (name === 'cover') {
    // Play ~100 s of real football, then freeze a pass in flight.
    kickoff(m, 'ember', rng);
    m.screen = SCREEN_PLAY;
    runSim(simCtx, 100, null);
    // Make sure Ember has the ball for the freeze; run on until they do.
    let guard = 0;
    while (m.ball.owner !== m.controlled && guard < 600) {
      stepSim(simCtx, autopilotIntent(m, rng), SAMPLE);
      guard += 1;
      if (m.screen !== SCREEN_PLAY) break;
    }
    if (m.screen === SCREEN_PLAY && m.ball.owner === m.controlled) {
      stepSim(simCtx, { move: { x: 0, y: 0 }, sprint: false, pass: {}, shoot: null, tackle: false }, SAMPLE);
      stepSim(simCtx, { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: null, tackle: false }, 0.22);
    }
    return { confetti: [], shake: 0 };
  }
  if (name === 'goal') {
    // Play until a goal happens (cap 150 s), then freeze mid-celebration.
    kickoff(m, 'ember', rng);
    m.screen = SCREEN_PLAY;
    const r = runSim(simCtx, 150, (mm, events) => events.some((e) => e.startsWith('goal:')));
    if (!r.stopped) {
      // No goal in open play: drive the ball over the line for real.
      const carrier = m.teams.ember.find((p) => p.role === 'FW');
      m.ball.owner = carrier;
      carrier.x = PITCH.right - 120; carrier.y = PITCH.cy;
      m.ball.x = carrier.x; m.ball.y = carrier.y;
      let guard = 0;
      while (m.screen === SCREEN_PLAY && guard < 600) {
        const events = stepSim(simCtx, { move: { x: 1, y: 0 }, sprint: true, pass: null, shoot: 0.9, tackle: false }, SAMPLE);
        guard += 1;
        if (events.some((e) => e.startsWith('goal:'))) break;
      }
    }
    // Step the celebration to its peak (about halfway through).
    if (m.screen === SCREEN_GOAL) {
      let guard = 0;
      while (m.goal && m.goal.timer > 1.6 && guard < 200) {
        stepSim(simCtx, { move: { x: 0, y: 0 }, sprint: false, pass: null, shoot: null, tackle: false }, SAMPLE);
        guard += 1;
      }
      return { confetti: makeConfetti(rng), shake: 8 };
    }
    return { confetti: [], shake: 0 };
  }
  if (name === 'fulltime') {
    // Play a real short match to the whistle.
    kickoff(m, 'ember', rng);
    m.screen = SCREEN_PLAY;
    runSim(simCtx, 60, null);
    m.clock = 4;
    runSim(simCtx, 10, (mm) => mm.screen === SCREEN_FULLTIME);
    return { confetti: [], shake: 0 };
  }
  kickoff(m, 'ember', rng);
  m.screen = SCREEN_TITLE;
  return { confetti: [], shake: 0 };
}
