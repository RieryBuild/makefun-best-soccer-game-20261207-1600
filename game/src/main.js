// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. The match moves
// between four screens: title, play, goal, full time.
// ?seed=N fixes the random pattern. ?shot=cover|goal|title|fulltime (with
// &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot. ?debug=1 exposes window.__lumen.
import { MATCH_SECONDS, STEP, TEAMS } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_TACKLE, createInput } from './input.js';
import { createWorld } from './world.js';
import { createMatch, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, kickoff } from './match.js';
import { createRenderer } from './render.js';
import { stepSim } from './sim.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const CONFETTI_COLORS = ['#ffd21a', '#ff7a1a', '#14b8a6', '#ffffff', '#e14eca'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const debug = params.get('debug') === '1';

const rng = createRandom(seed);
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(rng);
const match = createMatch(rng);
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

kickoff(match, 'ember', rng);

let t = 0;
let chargeTime = 0;
let wasCharging = false;
let paused = false;
let shake = 0;
let confetti = [];

function spawnConfetti() {
  confetti = [];
  for (let i = 0; i < 140; i += 1) {
    confetti.push({
      x: 320 + rng() * 640, y: 120 + rng() * 120,
      vx: (rng() - 0.5) * 120, vy: 40 + rng() * 120,
      s: 4 + rng() * 6,
      color: CONFETTI_COLORS[Math.floor(rng() * CONFETTI_COLORS.length)],
      life: 2.5 + rng(),
    });
  }
}

function stepConfetti(dt) {
  for (const p of confetti) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt; p.life -= dt;
  }
  confetti = confetti.filter((p) => p.life > 0 && p.y < 720);
}

function applyEvents(events) {
  for (const e of events) {
    if (e.startsWith('goal:')) {
      shake = 14;
      spawnConfetti();
    }
  }
}

// One fixed step of live play, from real input.
function stepLive(dt) {
  if (paused) return;
  const move = input.moveVector();
  const intent = {
    move,
    sprint: input.sprinting(),
    pass: null,
    shoot: null,
    tackle: input.takeAction(ACTION_TACKLE),
  };
  // Pass: X key, or a mouse click (teammate near the click, else toward it).
  if (input.takeAction(ACTION_PASS)) intent.pass = {};
  const click = input.takeClick();
  if (click && match.ball.owner === match.controlled) {
    const mates = match.teams.ember.filter((p) => p !== match.controlled);
    let best = null; let bd = Infinity;
    for (const p of mates) {
      const d = Math.hypot(p.x - click.x, p.y - click.y);
      if (d < bd) { bd = d; best = p; }
    }
    intent.pass = bd < 80 ? { player: best } : { x: click.x, y: click.y };
  }
  // Shoot: hold C to charge, release to shoot.
  const charging = input.shootCharging();
  if (charging) chargeTime += dt;
  if (wasCharging && !charging && chargeTime > 0.12) {
    intent.shoot = Math.min(1, chargeTime / 0.9);
    chargeTime = 0;
  }
  if (!charging) chargeTime = 0;
  wasCharging = charging;

  const events = stepSim({ match, world, rng, audio }, intent, dt);
  applyEvents(events);
  stepConfetti(dt);
  if (shake > 0) shake = Math.max(0, shake - dt * 26);
  input.endFrame();
}

function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - (frame.last || now)) / 1000 || 0);
  frame.last = now;
  t += dt;
  if (input.takeAction(ACTION_PAUSE) && match.screen === SCREEN_PLAY) paused = !paused;
  if (match.screen === SCREEN_TITLE) {
    if (input.confirmClicked()) {
      audio.unlock();
      audio.whistle();
      match.screen = SCREEN_PLAY;
    }
    input.endFrame();
  } else if (match.screen === SCREEN_FULLTIME) {
    if (input.confirmClicked()) {
      audio.unlock();
      const fresh = createMatch(rng);
      Object.assign(match, fresh);
      kickoff(match, 'ember', rng);
      match.screen = SCREEN_PLAY;
      audio.whistle();
    }
    input.endFrame();
  } else {
    let acc = dt;
    while (acc > 0) {
      const s = Math.min(STEP, acc);
      stepLive(s);
      acc -= s;
    }
  }
  renderer.draw({ match, world, confetti, shake, charge: Math.min(1, chargeTime / 0.9), t });
  status.textContent = match.screen === SCREEN_PLAY
    ? `Ember ${match.score.ember}, Tide ${match.score.tide}.`
    : match.screen;
  requestAnimationFrame(frame);
}

// Debug + play-test hooks (also how the shot stager drives the game).
window.__lumen = {
  state() {
    const b = match.ball;
    return {
      screen: match.screen,
      score: { ...match.score },
      clock: Math.round(match.clock * 10) / 10,
      ball: { x: Math.round(b.x), y: Math.round(b.y), z: Math.round(b.z), owner: b.owner ? `${b.owner.team}#${b.owner.num}` : null, speed: Math.round(Math.hypot(b.vx, b.vy)) },
      controlled: match.controlled ? { team: match.controlled.team, num: match.controlled.num, x: Math.round(match.controlled.x), y: Math.round(match.controlled.y), stamina: Math.round(match.controlled.stamina) } : null,
      players: match.teams.ember.length + match.teams.tide.length,
      paused,
    };
  },
  setClock(s) { match.clock = s; },
  kickoff(team) { kickoff(match, team || 'ember', rng); match.screen = SCREEN_PLAY; },
  start() { if (match.screen === SCREEN_TITLE) { match.screen = SCREEN_PLAY; audio.unlock(); } },
  confettiCount() { return confetti.length; },
};

if (shot) {
  const staged = stageShot({ match, world, rng, audio }, shot);
  confetti = staged.confetti || [];
  shake = staged.shake || 0;
  // Paint twice, then signal the screenshot.
  renderer.draw({ match, world, confetti, shake, charge: 0, t: 0 });
  requestAnimationFrame(() => {
    renderer.draw({ match, world, confetti, shake, charge: 0, t: 0.5 });
    window.__shotReady = true;
  });
} else {
  requestAnimationFrame(frame);
}
