// The world: pitch geometry, goals, floodlights, crowd stands.
// One job: where things are, and whether a point is in play.
import { PITCH, GOAL, PALETTE } from './config.js';

export function createWorld(rng) {
  // Crowd: fixed dots in the two stands, each with a team tint or neutral.
  const crowd = [];
  const tints = ['#ff9d5c', '#5cd6c6', '#ffd21a', '#e8e8f0', '#ff6b6b', '#7fb2ff'];
  for (let i = 0; i < 620; i += 1) {
    const top = rng() < 0.5;
    crowd.push({
      x: 30 + rng() * 1220,
      y: top ? 14 + rng() * 78 : 630 + rng() * 76,
      r: 2.2 + rng() * 2.2,
      color: tints[Math.floor(rng() * tints.length)],
      phase: rng() * Math.PI * 2,
      speed: 2 + rng() * 3,
    });
  }
  // Mow stripes + speckle noise, baked once into an offscreen canvas.
  const stripeCanvas = document.createElement('canvas');
  stripeCanvas.width = PITCH.width;
  stripeCanvas.height = PITCH.height;
  const sc = stripeCanvas.getContext('2d');
  const stripeW = 86;
  for (let x = 0; x < PITCH.width; x += stripeW) {
    sc.fillStyle = (Math.floor(x / stripeW) % 2 === 0) ? PALETTE.pitchA : PALETTE.pitchB;
    sc.fillRect(x, 0, stripeW, PITCH.height);
  }
  for (let i = 0; i < 2600; i += 1) {
    sc.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    sc.fillRect(rng() * PITCH.width, rng() * PITCH.height, 2, 2);
  }

  return {
    crowd,
    stripeCanvas,
    goalMouth(team) {
      // Returns {x (line), y0, y1, dir} for a team's goal.
      const cy = PITCH.cy;
      if (team === 'ember') {
        // Ember defends the LEFT goal, attacks right.
        return { x: PITCH.left, y0: cy - GOAL.mouth / 2, y1: cy + GOAL.mouth / 2, dir: -1 };
      }
      return { x: PITCH.right, y0: cy - GOAL.mouth / 2, y1: cy + GOAL.mouth / 2, dir: 1 };
    },
    attackGoal(team) {
      return team === 'ember' ? this.goalMouth('tide') : this.goalMouth('ember');
    },
    // True when the ball crossed a goal line inside the mouth.
    goalScored(ball) {
      if (ball.x < PITCH.left - 4 && ball.y > PITCH.cy - GOAL.mouth / 2 && ball.y < PITCH.cy + GOAL.mouth / 2) return 'tide';
      if (ball.x > PITCH.right + 4 && ball.y > PITCH.cy - GOAL.mouth / 2 && ball.y < PITCH.cy + GOAL.mouth / 2) return 'ember';
      return null;
    },
    clampToPitch(p, r) {
      p.x = Math.max(PITCH.left + r, Math.min(PITCH.right - r, p.x));
      p.y = Math.max(PITCH.top + r, Math.min(PITCH.bottom - r, p.y));
    },
    // Keep a player out of the goal nets' side walls (they may run behind the
    // goal line only inside the mouth).
    inside(p, r) {
      return p.x > PITCH.left - GOAL.depth - r && p.x < PITCH.right + GOAL.depth + r
        && p.y > PITCH.top - r && p.y < PITCH.bottom + r;
    },
  };
}
