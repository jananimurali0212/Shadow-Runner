import { GameState, GameDimensions, Lane, Clone, Obstacle, Gem, LaneChange } from "./types";
import * as Haptics from "expo-haptics";

const INITIAL_SCROLL_SPEED = 280;
const MAX_SCROLL_SPEED = 720;
const SPEED_RAMP = 10;
const CLONE_SPAWN_INTERVAL = 10000;
const CLONE_SEGMENT_DURATION = 10000;
const OBSTACLE_BASE_INTERVAL = 1600;
const GEM_BASE_INTERVAL = 1800;
const LANE_SWITCH_SPEED = 12;
const COLLISION_SHRINK = 6;

export const CLONE_COLORS = [
  "#a855f7", "#6366f1", "#ec4899", "#0ea5e9",
  "#14b8a6", "#f97316", "#84cc16", "#e11d48",
  "#7c3aed", "#0891b2", "#059669", "#d97706",
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.min(1, t);
}

function randomLane(): Lane {
  return Math.floor(Math.random() * 3) as Lane;
}

export function makeDimensions(W: number, H: number): GameDimensions {
  return {
    W,
    H,
    lanes: {
      0: H * 0.22,
      1: H * 0.50,
      2: H * 0.78,
    },
    playerX: W * 0.18,
    charW: Math.round(W * 0.034),
    charH: Math.round(H * 0.1),
  };
}

export function makeInitialState(dims: GameDimensions): GameState {
  return {
    phase: "menu",
    time: 0,
    score: 0,
    gems: 0,
    bestScore: 0,
    scrollX: 0,
    scrollSpeed: INITIAL_SCROLL_SPEED,
    playerLane: 1,
    playerY: dims.lanes[1],
    playerTargetY: dims.lanes[1],
    inputLog: [],
    clones: [],
    obstacles: [],
    gemObjects: [],
    nextCloneId: 0,
    nextObstacleId: 0,
    nextGemId: 0,
    lastObstacleTime: -1600,
    lastGemTime: -2000,
    lastCloneTime: 0,
    cloneSpawnCount: 0,
    deathFlash: 0,
    invulnerable: 0,
    dims,
  };
}

export function startGame(state: GameState): GameState {
  const best = state.bestScore;
  const dims = state.dims;
  const fresh = makeInitialState(dims);
  fresh.bestScore = best;
  fresh.phase = "playing";
  fresh.lastCloneTime = 0;
  return fresh;
}

export function handleInput(state: GameState, action: "up" | "down" | "start"): GameState {
  if (action === "start") {
    if (state.phase === "menu" || state.phase === "dead") {
      return startGame(state);
    }
    return state;
  }
  if (state.phase !== "playing") return state;

  let newLane = state.playerLane;
  if (action === "up" && state.playerLane > 0) {
    newLane = (state.playerLane - 1) as Lane;
  } else if (action === "down" && state.playerLane < 2) {
    newLane = (state.playerLane + 1) as Lane;
  }

  if (newLane !== state.playerLane) {
    state.playerLane = newLane;
    state.playerTargetY = state.dims.lanes[newLane];
    state.inputLog.push({ time: state.time, lane: newLane });
  }
  return state;
}

function spawnObstacle(state: GameState) {
  const { W, H } = state.dims;
  const worldX = state.scrollX + W + 80;

  const minGap = W * 0.55;
  if (state.obstacles.some(o => o.worldX > worldX - minGap)) return;

  const lane = randomLane();

  const lastSame = state.obstacles.filter(o => o.lane === lane);
  if (lastSame.length > 0) {
    const lastX = Math.max(...lastSame.map(o => o.worldX));
    if (worldX - lastX < W * 0.8) return;
  }

  const typeRoll = Math.random();
  const type: Obstacle["type"] = typeRoll > 0.65 ? "spike" : typeRoll > 0.4 ? "bar" : "block";

  const baseW = W * 0.065;
  const baseH = H * 0.1;

  state.obstacles.push({
    id: state.nextObstacleId++,
    worldX,
    lane,
    width: type === "spike" ? baseW * 1.4 : baseW,
    height: type === "bar" ? baseH * 0.4 : baseH,
    type,
  });
}

function spawnGem(state: GameState) {
  const { W } = state.dims;
  const worldX = state.scrollX + W + 60;
  const lane = randomLane();

  if (state.obstacles.some(o => o.lane === lane && Math.abs(o.worldX - worldX) < 100)) return;

  state.gemObjects.push({
    id: state.nextGemId++,
    worldX,
    lane,
    collected: false,
  });
}

function spawnClone(state: GameState) {
  const segStart = state.time - CLONE_SEGMENT_DURATION;

  const segmentInputs = state.inputLog
    .filter(l => l.time >= segStart && l.time < state.time)
    .map(l => ({ relTime: l.time - segStart, lane: l.lane }));

  const before = state.inputLog.filter(l => l.time < segStart);
  const startLane: Lane = before.length > 0 ? before[before.length - 1].lane : 1;

  const fullSegment = [
    { relTime: 0, lane: startLane },
    ...segmentInputs,
  ];

  const color = CLONE_COLORS[state.cloneSpawnCount % CLONE_COLORS.length];
  const initialY = state.dims.lanes[startLane];

  state.clones.push({
    id: state.nextCloneId++,
    color,
    y: initialY,
    targetY: initialY,
    currentLane: startLane,
    inputSegment: fullSegment,
    loopDuration: CLONE_SEGMENT_DURATION,
    loopStart: state.time,
    alpha: 0,
  });
  state.cloneSpawnCount++;

  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

function updateClones(state: GameState, dt: number) {
  for (const clone of state.clones) {
    if (clone.alpha < 1) clone.alpha = Math.min(1, clone.alpha + dt * 2.5);

    const loopTime =
      ((state.time - clone.loopStart) % clone.loopDuration + clone.loopDuration) % clone.loopDuration;

    let targetLane: Lane = 1;
    for (const change of clone.inputSegment) {
      if (change.relTime <= loopTime) targetLane = change.lane;
      else break;
    }

    clone.currentLane = targetLane;
    clone.targetY = state.dims.lanes[targetLane];
    clone.y = lerp(clone.y, clone.targetY, dt * LANE_SWITCH_SPEED);
  }
}

function checkCollisions(state: GameState) {
  if (state.invulnerable > 0) return;
  const { playerX, charW, charH } = state.dims;

  const px = playerX - charW / 2 + COLLISION_SHRINK;
  const pw = charW - COLLISION_SHRINK * 2;
  const py = state.playerY - charH + COLLISION_SHRINK;
  const ph = charH - COLLISION_SHRINK;

  // Obstacles
  for (const obs of state.obstacles) {
    const ox = obs.worldX - state.scrollX;
    const oy = state.dims.lanes[obs.lane] - obs.height;
    if (px < ox + obs.width && px + pw > ox && py < oy + obs.height && py + ph > oy) {
      killPlayer(state);
      return;
    }
  }

  // Clones
  for (const clone of state.clones) {
    if (clone.alpha < 0.4) continue;
    const cs = COLLISION_SHRINK + 4;
    const cx = playerX - charW / 2 + cs;
    const cw = charW - cs * 2;
    const cy = clone.y - charH + cs;
    const ch = charH - cs;
    if (px < cx + cw && px + pw > cx && py < cy + ch && py + ph > cy) {
      killPlayer(state);
      return;
    }
  }
}

function killPlayer(state: GameState) {
  state.phase = "dead";
  state.deathFlash = 15;
  if (state.score > state.bestScore) state.bestScore = state.score;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

function checkGems(state: GameState) {
  const { playerX, charW, charH } = state.dims;

  for (const gem of state.gemObjects) {
    if (gem.collected) continue;
    const gx = gem.worldX - state.scrollX;
    const gy = state.dims.lanes[gem.lane];
    const dist = Math.hypot(playerX - gx, state.playerY - gy);
    if (dist < charW * 1.6) {
      gem.collected = true;
      state.gems++;
      state.score += 50;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }
}

export function update(state: GameState, dt: number): GameState {
  if (state.phase === "menu") {
    state.time += dt * 1000;
    return state;
  }

  if (state.phase === "dead") {
    state.time += dt * 1000;
    if (state.deathFlash > 0) state.deathFlash -= dt * 25;
    return state;
  }

  state.time += dt * 1000;

  state.scrollSpeed = Math.min(MAX_SCROLL_SPEED, INITIAL_SCROLL_SPEED + (state.time / 1000) * SPEED_RAMP);
  state.scrollX += state.scrollSpeed * dt;
  state.score += dt * state.scrollSpeed * 0.05;

  if (state.invulnerable > 0) state.invulnerable -= dt * 1000;

  state.playerY = lerp(state.playerY, state.playerTargetY, dt * LANE_SWITCH_SPEED);

  // Clone spawn
  if (state.time - state.lastCloneTime >= CLONE_SPAWN_INTERVAL) {
    if (state.lastCloneTime > 0) spawnClone(state);
    state.lastCloneTime = state.time;
  }

  // Obstacle spawn
  const obstInterval = Math.max(700, OBSTACLE_BASE_INTERVAL - (state.time / 1000) * 4);
  if (state.time - state.lastObstacleTime >= obstInterval) {
    spawnObstacle(state);
    state.lastObstacleTime = state.time;
  }

  // Gem spawn
  const gemInterval = Math.max(900, GEM_BASE_INTERVAL - (state.time / 1000) * 3);
  if (state.time - state.lastGemTime >= gemInterval) {
    spawnGem(state);
    state.lastGemTime = state.time;
  }

  updateClones(state, dt);
  checkCollisions(state);
  checkGems(state);

  // Cleanup
  const cleanX = state.scrollX - 150;
  state.obstacles = state.obstacles.filter(o => o.worldX + o.width > cleanX);
  state.gemObjects = state.gemObjects.filter(g => g.worldX > cleanX);

  return state;
}
