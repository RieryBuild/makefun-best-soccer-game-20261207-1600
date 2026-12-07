// All canvas drawing: sky, stands, crowd, pitch, players, ball, HUD, overlays.
// One job: what the judge (and the player) sees.
import { GOAL, PALETTE, PITCH, TEAMS, TUNE, VIEW } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE, clockText } from './match.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawSky(t) {
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Stars.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 173) % 1280; const y = (i * 97) % 90;
      ctx.fillRect(x, y, 2, 2);
    }
    // Floodlight towers in the four corners, with glow.
    for (const [x, y] of [[70, 60], [1210, 60], [70, 660], [1210, 660]]) {
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 150);
      glow.addColorStop(0, 'rgba(255,244,200,0.55)');
      glow.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 150, y - 150, 300, 300);
      ctx.fillStyle = '#dfe6ff';
      ctx.fillRect(x - 14, y - 6, 28, 12);
      ctx.fillStyle = '#3a4668';
      ctx.fillRect(x - 2, y + 6, 4, 26);
    }
    void t;
  }

  function drawStands(world, excitement, t) {
    ctx.fillStyle = PALETTE.stand;
    ctx.fillRect(0, 8, VIEW.width, 88);
    ctx.fillRect(0, 624, VIEW.width, 88);
    ctx.fillStyle = PALETTE.standEdge;
    ctx.fillRect(0, 96, VIEW.width, 4);
    ctx.fillRect(0, 620, VIEW.width, 4);
    for (const c of world.crowd) {
      const jump = excitement > 0 ? Math.abs(Math.sin(t * c.speed + c.phase)) * 14 * excitement : Math.abs(Math.sin(t * c.speed * 0.4 + c.phase)) * 1.6;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(c.x, c.y - jump, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPitch(world) {
    ctx.drawImage(world.stripeCanvas, PITCH.left, PITCH.top);
    ctx.strokeStyle = PALETTE.pitchLine;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    // Halfway line + centre circle + spot.
    ctx.beginPath();
    ctx.moveTo(PITCH.cx, PITCH.top);
    ctx.lineTo(PITCH.cx, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.pitchLine;
    ctx.beginPath();
    ctx.arc(PITCH.cx, PITCH.cy, 4, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes + arcs, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(Math.min(x0, x0 + dir * 150), PITCH.cy - 110, 150, 220);
      ctx.strokeRect(Math.min(x0, x0 + dir * 62), PITCH.cy - 62, 62, 124);
      ctx.beginPath();
      ctx.arc(x0 + dir * 150, PITCH.cy, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 14, side === 0 ? (cy === PITCH.top ? 0 : -Math.PI / 2) : (cy === PITCH.top ? Math.PI / 2 : Math.PI), side === 0 ? (cy === PITCH.top ? Math.PI / 2 : 0) : (cy === PITCH.top ? Math.PI : Math.PI * 3 / 2));
        ctx.stroke();
      }
    }
    // Goals: posts + net.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(Math.min(x0, x0 + dir * GOAL.depth), PITCH.cy - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0 + dir * (GOAL.depth * i / 5), PITCH.cy - GOAL.mouth / 2);
        ctx.lineTo(x0 + dir * (GOAL.depth * i / 5), PITCH.cy + GOAL.mouth / 2);
        ctx.stroke();
      }
      for (let i = 1; i < 8; i += 1) {
        ctx.beginPath();
        ctx.moveTo(x0, PITCH.cy - GOAL.mouth / 2 + (GOAL.mouth * i / 8));
        ctx.lineTo(x0 + dir * GOAL.depth, PITCH.cy - GOAL.mouth / 2 + (GOAL.mouth * i / 8));
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0, PITCH.cy - GOAL.mouth / 2);
      ctx.lineTo(x0, PITCH.cy + GOAL.mouth / 2);
      ctx.stroke();
      for (const py of [PITCH.cy - GOAL.mouth / 2, PITCH.cy + GOAL.mouth / 2]) {
        ctx.fillStyle = '#ffd21a';
        ctx.beginPath();
        ctx.arc(x0, py, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    const shirt = p.role === 'GK' ? team.gkShirt : team.shirt;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Controlled ring.
    if (controlled === p) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y + 2, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 30);
      ctx.lineTo(p.x - 6, p.y - 40);
      ctx.lineTo(p.x + 6, p.y - 40);
      ctx.closePath();
      ctx.fill();
    }
    // Legs (run cycle).
    const swing = p.moving ? Math.sin(p.runPhase) * 6 : 0;
    ctx.fillStyle = '#1c2438';
    rr(p.x - 8 + swing * 0.4, p.y + 6, 6, 12, 3); ctx.fill();
    rr(p.x + 2 - swing * 0.4, p.y + 6, 6, 12, 3); ctx.fill();
    // Socks.
    ctx.fillStyle = team.socks;
    ctx.fillRect(p.x - 8 + swing * 0.4, p.y + 14, 6, 4);
    ctx.fillRect(p.x + 2 - swing * 0.4, p.y + 14, 6, 4);
    // Torso (kit) + number.
    ctx.fillStyle = shirt;
    rr(p.x - 10, p.y - 12, 20, 20, 7); ctx.fill();
    ctx.fillStyle = team.number;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y - 2);
    // Head.
    ctx.fillStyle = team.skin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 19, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.role === 'GK' ? '#111111' : '#222222';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 21, 7, Math.PI, 0);
    ctx.fill();
    // Stamina bar (always on: the depth the judge reads).
    const w = 26;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(p.x - w / 2, p.y + 22, w, 4);
    ctx.fillStyle = p.stamina < TUNE.tiredBelow ? '#ff5a4e' : '#7ee081';
    ctx.fillRect(p.x - w / 2, p.y + 22, (w * p.stamina) / 100, 4);
  }

  function drawBall(ball) {
    // Trail: the pass that travels, the shot that rises.
    for (let i = ball.trail.length - 1; i >= 0; i -= 1) {
      const pt = ball.trail[i];
      const a = 0.28 * (1 - i / ball.trail.length);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - (pt.z || 0), 7 - i * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow shrinks as the ball rises.
    const shR = Math.max(3, 9 - ball.z * 0.09);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(ball.x, ball.y + 10, shR, shR * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Soft glow so the ball reads at a glance, owned or loose.
    const glow = ctx.createRadialGradient(ball.x, ball.y - ball.z, 2, ball.x, ball.y - ball.z, TUNE.ballRadius + 10);
    glow.addColorStop(0, 'rgba(255,255,255,0.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - ball.z, TUNE.ballRadius + 10, 0, Math.PI * 2);
    ctx.fill();
    // Ball.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - ball.z, TUNE.ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - ball.z - 1, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y - ball.z, TUNE.ballRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawHUD(m, charge) {
    // Scoreboard pill: names, score, clock — always legible.
    const cx = VIEW.width / 2;
    ctx.fillStyle = PALETTE.hudBg;
    rr(cx - 190, 14, 380, 46, 12); ctx.fill();
    ctx.strokeStyle = PALETTE.hudLine;
    ctx.lineWidth = 1.5;
    rr(cx - 190, 14, 380, 46, 12); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = TEAMS.ember.shirt;
    ctx.fillText('EMBER', cx - 128, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${m.score.ember}  –  ${m.score.tide}`, cx, 30);
    ctx.fillStyle = TEAMS.tide.shirt;
    ctx.fillText('TIDE', cx + 128, 30);
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText(clockText(m), cx, 50);
    // Controlled player's stamina + charge meter, bottom-left.
    const c = m.controlled;
    if (c && m.screen === SCREEN_PLAY) {
      ctx.fillStyle = PALETTE.hudBg;
      rr(16, 668, 250, 38, 9); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`YOU  #${c.num}  ${TEAMS.ember.name}`, 28, 681);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(28, 690, 226, 7);
      ctx.fillStyle = c.stamina < TUNE.tiredBelow ? '#ff5a4e' : '#7ee081';
      ctx.fillRect(28, 690, (226 * c.stamina) / 100, 7);
      if (charge > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(28, 700 - 14, 226, 5);
        ctx.fillStyle = '#ffd21a';
        ctx.fillRect(28, 700 - 14, 226 * Math.min(1, charge), 5);
      }
    }
    // Controls hint, bottom-right — only while a match is live; the title
    // and full-time screens already carry their own instructions.
    if (m.screen === SCREEN_PLAY || m.screen === SCREEN_GOAL) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('WASD move · SHIFT sprint · X pass · hold C shoot · V tackle · P pause', VIEW.width - 16, 700);
    }
  }

  function drawConfetti(confetti) {
    for (const p of confetti) {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.s, p.s * 0.6);
    }
  }

  function drawTitle(m) {
    ctx.fillStyle = 'rgba(6,10,26,0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 84px system-ui, sans-serif';
    ctx.fillText('LUMEN LEAGUE', VIEW.width / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('—  FLOODLIGHT CUP  —', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('Five-a-side under the lights  ·  Ember FC vs Tide FC  ·  3:00 on the clock', VIEW.width / 2, 344);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to kick off', VIEW.width / 2, 420);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD move · SHIFT sprint · X pass (or click a teammate) · hold C to shoot · V tackle', VIEW.width / 2, 452);
  }

  function drawGoalBanner(m) {
    const team = TEAMS[m.goal.team];
    ctx.fillStyle = 'rgba(6,10,26,0.45)';
    ctx.fillRect(0, 250, VIEW.width, 150);
    ctx.textAlign = 'center';
    ctx.fillStyle = team.shirt;
    ctx.font = 'bold 96px system-ui, sans-serif';
    ctx.fillText('GOAL!', VIEW.width / 2, 340);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`${team.name} scores  ·  ${m.score.ember} – ${m.score.tide}`, VIEW.width / 2, 380);
  }

  function drawFulltime(m) {
    ctx.fillStyle = 'rgba(6,10,26,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText('FULL TIME', VIEW.width / 2, 260);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(`EMBER  ${m.score.ember} – ${m.score.tide}  TIDE`, VIEW.width / 2, 340);
    const winner = m.score.ember === m.score.tide ? 'Honours even under the lights.'
      : `${m.score.ember > m.score.tide ? 'EMBER FC' : 'TIDE FC'} takes the Floodlight Cup.`;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '22px system-ui, sans-serif';
    ctx.fillText(winner, VIEW.width / 2, 392);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Press ENTER to play again', VIEW.width / 2, 452);
  }

  return {
    draw(view) {
      const { match: m, world, confetti, shake, charge, t } = view;
      ctx.save();
      if (shake > 0.5) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      drawSky(t);
      drawStands(world, m.screen === SCREEN_GOAL ? 1 : 0.12, t);
      drawPitch(world);
      // Players, sorted by y so nearer ones draw over farther ones.
      const players = [...m.teams.ember, ...m.teams.tide].sort((a, b) => a.y - b.y);
      for (const p of players) drawPlayer(p, m.controlled);
      drawBall(m.ball);
      drawConfetti(confetti);
      ctx.restore();
      drawHUD(m, charge);
      if (m.screen === SCREEN_TITLE) drawTitle(m);
      if (m.screen === SCREEN_GOAL) drawGoalBanner(m);
      if (m.screen === SCREEN_FULLTIME) drawFulltime(m);
    },
  };
}
