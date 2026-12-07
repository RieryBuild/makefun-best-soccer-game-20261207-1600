// The match: screens, clock, goals, full time. One job: what phase the
// match is in and what the score is.
import { MATCH_SECONDS, PITCH, TUNE } from './config.js';
import { createBall } from './ball.js';
import { createTeams } from './players.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

export function createMatch(rng) {
  return {
    screen: SCREEN_TITLE,
    teams: createTeams(rng),
    ball: createBall(),
    score: { ember: 0, tide: 0 },
    clock: MATCH_SECONDS, // counts down
    goal: null, // {team, timer} while celebrating
    lastScorer: null,
    controlled: null, // set by main.js (Ember FW #10 starts with the ball)
    kickoffTimer: 0,
    over: false,
  };
}

// Line both teams up and give the kickoff to `teamKey`'s forward.
export function kickoff(m, teamKey, rng) {
  m.teams = createTeams(rng);
  m.ball = createBall();
  const taker = m.teams[teamKey].find((p) => p.role === 'FW' && p.num === 10);
  const partner = m.teams[teamKey].find((p) => p.role === 'FW' && p.num === 9);
  m.ball.x = PITCH.cx; m.ball.y = PITCH.cy;
  m.ball.owner = taker;
  taker.x = PITCH.cx - (teamKey === 'ember' ? 22 : -22);
  taker.y = PITCH.cy;
  if (partner) { partner.x = PITCH.cx - (teamKey === 'ember' ? 60 : -60); partner.y = PITCH.cy + 46; }
  // The user always controls Ember's #10 to start.
  m.controlled = m.teams.ember.find((p) => p.num === 10);
  m.kickoffTimer = TUNE.kickoffPause;
  m.goal = null;
}

export function clockText(m) {
  const s = Math.max(0, Math.ceil(m.clock));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// Advance the clock; returns 'fulltime' when the match ends.
export function stepClock(m, dt) {
  if (m.screen !== SCREEN_PLAY) return null;
  m.clock -= dt;
  if (m.clock <= 0) {
    m.clock = 0;
    m.screen = SCREEN_FULLTIME;
    m.over = true;
    return 'fulltime';
  }
  return null;
}

// A goal was scored by `teamKey`: freeze play, celebrate, then kick off.
export function onGoal(m, teamKey) {
  m.score[teamKey] += 1;
  m.lastScorer = teamKey;
  m.goal = { team: teamKey, timer: TUNE.goalCelebrate };
  m.screen = SCREEN_GOAL;
  m.ball.owner = null;
}

export function stepGoal(m, dt) {
  if (m.screen !== SCREEN_GOAL || !m.goal) return false;
  m.goal.timer -= dt;
  if (m.goal.timer <= 0) {
    m.screen = SCREEN_PLAY;
    return true; // caller re-kicks off to the conceding team
  }
  return false;
}
