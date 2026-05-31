import { GameState, Clone, Obstacle, Gem, Particle } from "./types";
import {
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  LANES,
  PLAYER_X,
  CHAR_W,
  CHAR_H,
  GROUND_Y,
  PLATFORM_H,
} from "./constants";

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawCharacter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  alpha: number,
  isPlayer: boolean,
  time: number
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  const cx = x - CHAR_W / 2;
  const cy = y - CHAR_H;

  const runCycle = Math.sin(time * 0.012) * 3;

  if (!isPlayer) {
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
  } else {
    ctx.shadowColor = "#00ffff";
    ctx.shadowBlur = 22;
  }

  // Body
  ctx.fillStyle = color;
  drawRoundRect(ctx, cx + 4, cy + 16, CHAR_W - 8, CHAR_H - 20, 4);
  ctx.fill();

  // Head
  ctx.fillStyle = color;
  drawRoundRect(ctx, cx + 8, cy, CHAR_W - 16, 18, 5);
  ctx.fill();

  // Eyes
  ctx.fillStyle = isPlayer ? "#00ffff" : "rgba(255,255,255,0.9)";
  ctx.shadowColor = isPlayer ? "#00ffff" : "white";
  ctx.shadowBlur = 6;
  ctx.fillRect(cx + 11, cy + 5, 4, 5);
  ctx.fillRect(cx + CHAR_W - 19, cy + 5, 4, 5);

  ctx.shadowBlur = 0;

  // Legs (animated)
  ctx.fillStyle = color;
  const legColor = isPlayer ? "#0891b2" : color;
  ctx.fillStyle = legColor;
  ctx.fillRect(cx + 6, cy + CHAR_H - 16, 10, 14 + runCycle);
  ctx.fillRect(cx + CHAR_W - 16, cy + CHAR_H - 16, 10, 14 - runCycle);

  // Glow outline for player
  if (isPlayer) {
    ctx.strokeStyle = "#00ffff";
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = alpha * 0.5;
    drawRoundRect(ctx, cx + 3, cy - 1, CHAR_W - 6, CHAR_H + 2, 5);
    ctx.stroke();
  }

  ctx.restore();
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  scrollX: number,
  time: number
) {
  const screenX = obs.x - scrollX;
  if (screenX > CANVAS_WIDTH + 100 || screenX + obs.width < -100) return;

  const laneY = LANES[obs.lane];
  const y = laneY - obs.height;

  ctx.save();
  ctx.shadowColor = "#ff3333";
  ctx.shadowBlur = 14;

  if (obs.type === "spike") {
    ctx.fillStyle = "#cc2222";
    for (let i = 0; i < 3; i++) {
      const sx = screenX + i * (obs.width / 3) + obs.width / 6;
      ctx.beginPath();
      ctx.moveTo(sx - 14, laneY);
      ctx.lineTo(sx + 14, laneY);
      ctx.lineTo(sx, laneY - obs.height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#ff6666";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  } else if (obs.type === "bar") {
    // Floating horizontal bar
    const pulse = Math.sin(time * 0.003) * 3;
    ctx.fillStyle = "#aa1111";
    drawRoundRect(ctx, screenX, y + pulse, obs.width, obs.height, 3);
    ctx.fill();
    ctx.strokeStyle = "#ff4444";
    ctx.lineWidth = 2;
    drawRoundRect(ctx, screenX, y + pulse, obs.width, obs.height, 3);
    ctx.stroke();

    // Warning stripes
    ctx.fillStyle = "rgba(255,150,0,0.25)";
    for (let i = 0; i < obs.width; i += 20) {
      ctx.fillRect(screenX + i, y + pulse, 10, obs.height);
    }
  } else {
    // Block
    const gradient = ctx.createLinearGradient(screenX, y, screenX, y + obs.height);
    gradient.addColorStop(0, "#cc2222");
    gradient.addColorStop(1, "#7a0000");
    ctx.fillStyle = gradient;
    drawRoundRect(ctx, screenX, y, obs.width, obs.height, 4);
    ctx.fill();
    ctx.strokeStyle = "#ff4444";
    ctx.lineWidth = 2;
    drawRoundRect(ctx, screenX, y, obs.width, obs.height, 4);
    ctx.stroke();
    // Cross mark
    ctx.strokeStyle = "rgba(255,100,100,0.4)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(screenX + 6, y + 6);
    ctx.lineTo(screenX + obs.width - 6, y + obs.height - 6);
    ctx.moveTo(screenX + obs.width - 6, y + 6);
    ctx.lineTo(screenX + 6, y + obs.height - 6);
    ctx.stroke();
  }

  ctx.restore();
}

function drawGem(
  ctx: CanvasRenderingContext2D,
  gem: Gem,
  scrollX: number,
  time: number
) {
  if (gem.collected) return;
  const screenX = gem.x - scrollX;
  if (screenX > CANVAS_WIDTH + 60 || screenX < -60) return;

  const laneY = LANES[gem.lane];
  const pulse = Math.sin(time * 0.006 + gem.pulsePhase) * 5;
  const gx = screenX;
  const gy = laneY - 28 + pulse;
  const size = 14;

  ctx.save();
  ctx.shadowColor = "#ffd700";
  ctx.shadowBlur = 20;

  ctx.beginPath();
  ctx.moveTo(gx, gy - size);
  ctx.lineTo(gx + size * 0.7, gy - size * 0.3);
  ctx.lineTo(gx + size * 0.7, gy + size * 0.3);
  ctx.lineTo(gx, gy + size);
  ctx.lineTo(gx - size * 0.7, gy + size * 0.3);
  ctx.lineTo(gx - size * 0.7, gy - size * 0.3);
  ctx.closePath();

  const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, size);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.3, "#ffd700");
  g.addColorStop(1, "#ff8c00");
  ctx.fillStyle = g;
  ctx.fill();

  ctx.strokeStyle = "#fff176";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (const p of particles) {
    const alpha = p.life / p.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(0, p.size * alpha), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawBackground(ctx: CanvasRenderingContext2D, state: GameState) {
  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
  sky.addColorStop(0, "#020617");
  sky.addColorStop(0.6, "#0a0a1a");
  sky.addColorStop(1, "#0f0a1f");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Stars
  ctx.fillStyle = "#ffffff";
  for (const star of state.bgStars) {
    const sx = ((star.x - state.scrollX * star.speed) % CANVAS_WIDTH + CANVAS_WIDTH) % CANVAS_WIDTH;
    ctx.globalAlpha = 0.6 + Math.sin(state.time * 0.002 + star.x) * 0.3;
    ctx.beginPath();
    ctx.arc(sx, star.y, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Buildings
  for (const b of state.bgBuildings) {
    const bx = ((b.x - state.scrollX * 0.18) % (CANVAS_WIDTH * 2) + CANVAS_WIDTH * 2) % (CANVAS_WIDTH * 2) - 200;
    ctx.fillStyle = b.color;
    ctx.fillRect(bx, CANVAS_HEIGHT - GROUND_Y + 20 - b.height, b.width, b.height);

    // Windows
    ctx.fillStyle = "rgba(255, 230, 100, 0.25)";
    for (let wy = CANVAS_HEIGHT - GROUND_Y + 20 - b.height + 12; wy < CANVAS_HEIGHT - GROUND_Y + 10; wy += 18) {
      for (let wx = bx + 6; wx < bx + b.width - 10; wx += 14) {
        if (Math.sin(wx * 3.7 + wy * 1.3) > 0.1) {
          ctx.fillRect(wx, wy, 8, 10);
        }
      }
    }
  }

  // Ground floor glow
  ctx.save();
  ctx.shadowColor = "#0ea5e9";
  ctx.shadowBlur = 30;
  ctx.fillStyle = "#0c1a2e";
  ctx.fillRect(0, GROUND_Y, CANVAS_WIDTH, CANVAS_HEIGHT - GROUND_Y);
  ctx.restore();

  // Ground line glow
  const glowLine = ctx.createLinearGradient(0, GROUND_Y - 2, 0, GROUND_Y + 4);
  glowLine.addColorStop(0, "#38bdf8");
  glowLine.addColorStop(1, "transparent");
  ctx.fillStyle = glowLine;
  ctx.fillRect(0, GROUND_Y - 2, CANVAS_WIDTH, 6);

  // Lane platforms
  for (let lane = 0; lane < 3; lane++) {
    const ly = LANES[lane];
    const scrolledX = state.scrollX * 0.5;

    ctx.save();
    ctx.shadowColor = "#1d4ed8";
    ctx.shadowBlur = 12;

    // Dashed lane line
    ctx.setLineDash([40, 20]);
    ctx.strokeStyle = "rgba(56, 189, 248, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, ly + 8);
    ctx.lineTo(CANVAS_WIDTH, ly + 8);
    ctx.stroke();
    ctx.setLineDash([]);

    // Platform segments
    const segW = 80;
    const gap = 20;
    const period = segW + gap;
    const offset = scrolledX % period;
    for (let px = -period + offset; px < CANVAS_WIDTH + period; px += period) {
      const g = ctx.createLinearGradient(px, ly, px, ly + PLATFORM_H);
      g.addColorStop(0, lane === 1 ? "#1e40af" : "#1e3a5f");
      g.addColorStop(1, "transparent");
      ctx.fillStyle = g;
      drawRoundRect(ctx, px, ly, segW, PLATFORM_H, 3);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawHUD(ctx: CanvasRenderingContext2D, state: GameState) {
  // Top HUD bar
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(0, 0, CANVAS_WIDTH, 52);
  ctx.strokeStyle = "rgba(56,189,248,0.3)";
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 51, CANVAS_WIDTH, 1);
  ctx.restore();

  // Time
  const secs = Math.floor(state.time / 1000);
  const mins = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, "0");
  ctx.save();
  ctx.font = "bold 22px 'Courier New', monospace";
  ctx.fillStyle = "#38bdf8";
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 8;
  ctx.fillText(`${mins}:${s}`, 20, 33);
  ctx.restore();

  // Clones count
  const cloneCount = state.clones.length;
  ctx.save();
  ctx.font = "13px 'Courier New', monospace";
  ctx.fillStyle = "#a78bfa";
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = 6;
  ctx.fillText(`CLONES: ${cloneCount}`, 120, 22);
  ctx.fillStyle = "rgba(167,139,250,0.6)";
  ctx.fillText(`next: ${Math.ceil((10000 - ((state.time - state.lastCloneTime))) / 1000)}s`, 120, 38);
  ctx.restore();

  // Gems
  ctx.save();
  ctx.font = "bold 18px 'Courier New', monospace";
  ctx.fillStyle = "#fbbf24";
  ctx.shadowColor = "#fbbf24";
  ctx.shadowBlur = 10;
  ctx.textAlign = "center";
  ctx.fillText(`◆ ${state.gems}`, CANVAS_WIDTH / 2, 33);
  ctx.restore();

  // Score
  ctx.save();
  ctx.font = "bold 20px 'Courier New', monospace";
  ctx.fillStyle = "#34d399";
  ctx.shadowColor = "#34d399";
  ctx.shadowBlur = 8;
  ctx.textAlign = "right";
  ctx.fillText(`${Math.floor(state.score)}`, CANVAS_WIDTH - 20, 33);
  ctx.fillStyle = "rgba(52,211,153,0.5)";
  ctx.font = "11px 'Courier New', monospace";
  ctx.fillText(`SCORE`, CANVAS_WIDTH - 20, 46);
  ctx.restore();

  // Clone warning
  if (cloneCount >= 6) {
    const pulse = 0.6 + Math.sin(state.time * 0.005) * 0.4;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.font = "bold 12px 'Courier New', monospace";
    ctx.fillStyle = "#f87171";
    ctx.shadowColor = "#f87171";
    ctx.shadowBlur = 10;
    ctx.textAlign = "center";
    ctx.fillText(
      cloneCount >= 12 ? "⚠ CRITICAL MASS" : "⚠ CLONE SURGE",
      CANVAS_WIDTH / 2,
      CANVAS_HEIGHT - 10
    );
    ctx.restore();
  }

  // Speed indicator
  const speedPct = (state.scrollSpeed - 320) / (800 - 320);
  ctx.save();
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.fillRect(CANVAS_WIDTH - 100, 8, 80, 6);
  const speedColor = speedPct > 0.7 ? "#f87171" : speedPct > 0.4 ? "#fbbf24" : "#34d399";
  ctx.fillStyle = speedColor;
  ctx.shadowColor = speedColor;
  ctx.shadowBlur = 6;
  ctx.fillRect(CANVAS_WIDTH - 100, 8, 80 * speedPct, 6);
  ctx.font = "9px 'Courier New', monospace";
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.textAlign = "right";
  ctx.fillText("SPD", CANVAS_WIDTH - 20, 26);
  ctx.restore();
}

function drawMenu(ctx: CanvasRenderingContext2D, bestScore: number, time: number) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,5,0.8)";
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Title
  const pulse = 0.85 + Math.sin(time * 0.003) * 0.15;
  ctx.globalAlpha = pulse;
  ctx.font = "bold 56px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#00ffff";
  ctx.shadowColor = "#00ffff";
  ctx.shadowBlur = 40;
  ctx.fillText("SHADOW RUN", CANVAS_WIDTH / 2, 160);

  ctx.globalAlpha = 1;
  ctx.font = "18px 'Courier New', monospace";
  ctx.fillStyle = "#94a3b8";
  ctx.shadowBlur = 0;
  ctx.fillText("Your past haunts you.", CANVAS_WIDTH / 2, 200);

  // Instructions
  ctx.font = "14px 'Courier New', monospace";
  ctx.fillStyle = "#64748b";
  ctx.fillText("Every 10 seconds, a clone of your actions appears.", CANVAS_WIDTH / 2, 250);
  ctx.fillText("Survive long enough and your clones crowd the world.", CANVAS_WIDTH / 2, 272);

  ctx.font = "14px 'Courier New', monospace";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText("[ W / ↑ ]  Move Up      [ S / ↓ ]  Move Down", CANVAS_WIDTH / 2, 320);

  // Start button
  const btnPulse = 0.7 + Math.sin(time * 0.004) * 0.3;
  ctx.globalAlpha = btnPulse;
  ctx.font = "bold 22px 'Courier New', monospace";
  ctx.fillStyle = "#22d3ee";
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 20;
  ctx.fillText("▶  PRESS SPACE TO START", CANVAS_WIDTH / 2, 390);

  if (bestScore > 0) {
    ctx.globalAlpha = 1;
    ctx.font = "14px 'Courier New', monospace";
    ctx.fillStyle = "#fbbf24";
    ctx.shadowColor = "#fbbf24";
    ctx.shadowBlur = 8;
    ctx.fillText(`BEST: ${Math.floor(bestScore)}`, CANVAS_WIDTH / 2, 430);
  }

  ctx.restore();
}

function drawDeathScreen(ctx: CanvasRenderingContext2D, state: GameState) {
  ctx.save();
  ctx.fillStyle = `rgba(80,0,0,${Math.min(0.7, state.deathFlash * 0.02)})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  ctx.fillStyle = "rgba(0,0,0,0.7)";
  ctx.fillRect(CANVAS_WIDTH / 2 - 220, CANVAS_HEIGHT / 2 - 120, 440, 260);

  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 2;
  ctx.shadowColor = "#f87171";
  ctx.shadowBlur = 20;
  ctx.strokeRect(CANVAS_WIDTH / 2 - 220, CANVAS_HEIGHT / 2 - 120, 440, 260);

  ctx.font = "bold 40px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "#f87171";
  ctx.shadowBlur = 30;
  ctx.fillText("YOU DIED", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 60);

  ctx.font = "18px 'Courier New', monospace";
  ctx.fillStyle = "#34d399";
  ctx.shadowColor = "#34d399";
  ctx.shadowBlur = 10;
  ctx.fillText(`SCORE: ${Math.floor(state.score)}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 15);

  ctx.fillStyle = "#94a3b8";
  ctx.shadowBlur = 0;
  ctx.font = "14px 'Courier New', monospace";
  const secs = Math.floor(state.time / 1000);
  const mins = Math.floor(secs / 60);
  const s = String(secs % 60).padStart(2, "0");
  ctx.fillText(`Survived: ${mins}:${s}  |  Clones: ${state.clones.length}  |  Gems: ${state.gems}`, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 15);

  if (state.score > state.bestScore - 1) {
    ctx.fillStyle = "#fbbf24";
    ctx.shadowColor = "#fbbf24";
    ctx.shadowBlur = 12;
    ctx.font = "bold 14px 'Courier New', monospace";
    ctx.fillText("✦ NEW BEST SCORE ✦", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 45);
  }

  const btnPulse = 0.7 + Math.sin(state.time * 0.005) * 0.3;
  ctx.globalAlpha = btnPulse;
  ctx.font = "bold 18px 'Courier New', monospace";
  ctx.fillStyle = "#22d3ee";
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 15;
  ctx.fillText("PRESS SPACE TO RETRY", CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 90);

  ctx.restore();
}

export function render(ctx: CanvasRenderingContext2D, state: GameState) {
  ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  drawBackground(ctx, state);
  drawParticles(ctx, state.particles);

  for (const obs of state.obstacles) {
    drawObstacle(ctx, obs, state.scrollX, state.time);
  }
  for (const gem of state.gemObjects) {
    drawGem(ctx, gem, state.scrollX, state.time);
  }

  // Draw clones
  for (const clone of state.clones) {
    drawCharacter(ctx, PLAYER_X, clone.y, clone.color, clone.alpha * 0.82, false, state.time);
  }

  // Draw player
  if (state.phase !== "dead" || state.deathFlash < 10) {
    const invulnFlash = state.invulnerable > 0 && Math.floor(state.time / 80) % 2 === 0;
    if (!invulnFlash) {
      drawCharacter(ctx, PLAYER_X, state.playerY, "#00e5ff", 1, true, state.time);
    }
  }

  drawHUD(ctx, state);

  if (state.phase === "menu") {
    drawMenu(ctx, state.bestScore, state.time);
  } else if (state.phase === "dead") {
    drawDeathScreen(ctx, state);
  }

  // Death flash
  if (state.deathFlash > 0 && state.phase === "playing") {
    ctx.save();
    ctx.fillStyle = `rgba(255,50,50,${state.deathFlash * 0.04})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    ctx.restore();
  }
}
