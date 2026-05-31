import { GameState, GameDimensions, Lane, Shadow, Obstacle, PowerUp, PositionRecord } from "./types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";

const INITIAL_SCROLL_SPEED = 260;
const MAX_SCROLL_SPEED = 800;
const SPEED_RAMP = 12;

const INITIAL_SHADOW_DELAY = 6200;
const SHADOW_ACCEL = 14;
const SHADOW_MAX_GAP_RATIO = 0.78;
const COLLISION_SHRINK = 5;
const LANE_SWITCH_SPEED = 11;
const FLY_SWITCH_SPEED = 14;

const OBSTACLE_BASE_INTERVAL = 1700;
const GEM_BASE_INTERVAL = 1900;
const POWERUP_INTERVAL = 9000;

export const POWERUP_FLYING_DURATION = 6000;
export const POWERUP_TICKET_INVULN = 2200;

const HS_KEY = "shadow_run_hs_v2";

export async function loadHighScore(): Promise<number> {
  try {
    const val = await AsyncStorage.getItem(HS_KEY);
    return val ? parseInt(val, 10) : 0;
  } catch {
    return 0;
  }
}

export async function saveHighScore(score: number): Promise<void> {
  try {
    await AsyncStorage.setItem(HS_KEY, Math.floor(score).toString());
  } catch {}
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function randomLane(): Lane {
  return Math.floor(Math.random() * 3) as Lane;
}

export function makeDimensions(W: number, H: number): GameDimensions {
  return {
    W,
    H,
    lanes: { 0: H * 0.22, 1: H * 0.50, 2: H * 0.78 },
    flyLaneY: H * 0.06,
    playerX: W * 0.2,
    charW: Math.max(18, Math.round(W * 0.034)),
    charH: Math.max(24, Math.round(H * 0.1)),
  };
}

export function makeInitialState(dims: GameDimensions, bestScore = 0): GameState {
  return {
    phase: "menu",
    time: 0,
    score: 0,
    gems: 0,
    bestScore,
    scrollX: 0,
    scrollSpeed: INITIAL_SCROLL_SPEED,
    playerLane: 1,
    playerY: dims.lanes[1],
    playerTargetY: dims.lanes[1],
    isFlying: false,
    flyingTimer: 0,
    ticketTimer: 0,
    shadow: {
      y: dims.lanes[1],
      delay: INITIAL_SHADOW_DELAY,
      closeness: 0,
      screenX: dims.playerX * 0.15,
    },
    positionHistory: [],
    obstacles: [],
    gemObjects: [],
    powerUps: [],
    nextObstacleId: 0,
    nextGemId: 0,
    nextPowerUpId: 0,
    lastObstacleTime: -OBSTACLE_BASE_INTERVAL,
    lastGemTime: -GEM_BASE_INTERVAL,
    lastPowerUpTime: -POWERUP_INTERVAL * 0.6,
    deathFlash: 0,
    invulnerable: 0,
    ticketFlash: 0,
    dims,
    deathReason: null,
  };
}

export function startGame(state: GameState): GameState {
  const best = state.bestScore;
  const dims = state.dims;
  const fresh = makeInitialState(dims, best);
  fresh.phase = "playing";
  return fresh;
}

export function handleInput(state: GameState, action: "up" | "down" | "start"): GameState {
  if (action === "start") {
    if (state.phase === "menu" || state.phase === "dead") return startGame(state);
    return state;
  }
  if (state.phase !== "playing") return state;

  let newLane = state.playerLane;
  if (action === "up" && state.playerLane > 0) newLane = (state.playerLane - 1) as Lane;
  else if (action === "down" && state.playerLane < 2) newLane = (state.playerLane + 1) as Lane;

  if (newLane !== state.playerLane) {
    state.playerLane = newLane;
    if (!state.isFlying) {
      state.playerTargetY = state.dims.lanes[newLane];
    }
  }
  return state;
}

function spawnObstacle(state: GameState) {
  if (state.ticketTimer > 0) return;
  const { W } = state.dims;
  const worldX = state.scrollX + W + 100;
  if (state.obstacles.some(o => o.worldX > worldX - W * 0.5)) return;

  const lane = randomLane();
  const lastSame = state.obstacles.filter(o => o.lane === lane);
  if (lastSame.length > 0 && worldX - Math.max(...lastSame.map(o => o.worldX)) < W * 0.75) return;

  const typeRoll = Math.random();
  const type: Obstacle["type"] = typeRoll > 0.65 ? "spike" : typeRoll > 0.4 ? "bar" : "block";
  const { H } = state.dims;

  state.obstacles.push({
    id: state.nextObstacleId++,
    worldX,
    lane,
    width: type === "spike" ? W * 0.09 : W * 0.065,
    height: type === "bar" ? H * 0.04 : H * 0.1,
    type,
  });
}

function spawnGem(state: GameState) {
  const { W } = state.dims;
  const worldX = state.scrollX + W + 60;
  const lane = randomLane();
  if (state.obstacles.some(o => o.lane === lane && Math.abs(o.worldX - worldX) < 110)) return;
  if (state.powerUps.some(p => !p.collected && Math.abs(p.worldX - worldX) < 100)) return;
  state.gemObjects.push({ id: state.nextGemId++, worldX, lane, collected: false });
}

function spawnPowerUp(state: GameState) {
  const { W } = state.dims;
  const worldX = state.scrollX + W + 120;
  const lane = randomLane();
  if (state.obstacles.some(o => o.lane === lane && Math.abs(o.worldX - worldX) < 150)) return;
  const type: PowerUpType = Math.random() > 0.5 ? "wings" : "ticket";
  state.powerUps.push({ id: state.nextPowerUpId++, worldX, lane, type, collected: false });
}

function updateShadow(state: GameState, dt: number) {
  const { dims } = state;

  state.positionHistory.push({ time: state.time, y: state.playerY });

  const maxAge = INITIAL_SHADOW_DELAY + 1000;
  if (state.positionHistory.length > 600) {
    state.positionHistory = state.positionHistory.filter(p => state.time - p.time < maxAge);
  }

  const newDelay = Math.max(
    0,
    INITIAL_SHADOW_DELAY - (state.time / 1000) * SHADOW_ACCEL
  );
  state.shadow.delay = newDelay;
  state.shadow.closeness = 1 - newDelay / INITIAL_SHADOW_DELAY;

  const targetTime = state.time - state.shadow.delay;
  const before = state.positionHistory.filter(p => p.time <= targetTime);
  const after = state.positionHistory.find(p => p.time > targetTime);
  const beforeEntry = before[before.length - 1];

  if (beforeEntry && after) {
    const t = (targetTime - beforeEntry.time) / (after.time - beforeEntry.time);
    state.shadow.y = lerp(beforeEntry.y, after.y, t);
  } else if (beforeEntry) {
    state.shadow.y = lerp(state.shadow.y, beforeEntry.y, dt * 8);
  } else {
    state.shadow.y = lerp(state.shadow.y, dims.lanes[1], dt * 4);
  }

  const maxGap = dims.playerX * SHADOW_MAX_GAP_RATIO;
  const targetX = dims.playerX - maxGap * (1 - state.shadow.closeness);
  state.shadow.screenX = lerp(state.shadow.screenX, targetX, dt * 3);

  if (newDelay <= 0 || state.shadow.screenX >= dims.playerX - dims.charW * 0.4) {
    killPlayer(state, "shadow");
  }
}

function checkCollisions(state: GameState) {
  if (state.invulnerable > 0 || state.isFlying) return;
  const { playerX, charW, charH } = state.dims;

  const px = playerX - charW / 2 + COLLISION_SHRINK;
  const pw = charW - COLLISION_SHRINK * 2;
  const py = state.playerY - charH + COLLISION_SHRINK;
  const ph = charH - COLLISION_SHRINK;

  for (const obs of state.obstacles) {
    const ox = obs.worldX - state.scrollX;
    const oy = state.dims.lanes[obs.lane] - obs.height;
    if (px < ox + obs.width && px + pw > ox && py < oy + obs.height && py + ph > oy) {
      killPlayer(state, "obstacle");
      return;
    }
  }
}

function checkPickups(state: GameState) {
  const { playerX, charW, charH } = state.dims;
  const px = playerX - charW / 2;
  const py = state.playerY - charH;

  for (const gem of state.gemObjects) {
    if (gem.collected) continue;
    const gx = gem.worldX - state.scrollX;
    const gy = state.dims.lanes[gem.lane];
    if (Math.hypot(px + charW / 2 - gx, py + charH / 2 - gy) < charW * 1.8) {
      gem.collected = true;
      state.gems++;
      state.score += 50;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }

  for (const pu of state.powerUps) {
    if (pu.collected) continue;
    const gx = pu.worldX - state.scrollX;
    const gy = state.dims.lanes[pu.lane];
    if (Math.hypot(px + charW / 2 - gx, py + charH / 2 - gy) < charW * 2.4) {
      pu.collected = true;
      if (pu.type === "wings") {
        state.isFlying = true;
        state.flyingTimer = POWERUP_FLYING_DURATION;
        state.playerTargetY = state.dims.flyLaneY;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
      } else {
        state.obstacles = [];
        state.ticketTimer = POWERUP_TICKET_INVULN;
        state.ticketFlash = 1;
        state.invulnerable = 1800;
        state.score += 100;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }
  }
}

function killPlayer(state: GameState, reason: "obstacle" | "shadow") {
  if (state.phase !== "playing") return;
  state.phase = "dead";
  state.deathFlash = 20;
  state.deathReason = reason;
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveHighScore(state.score);
  }
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

export function update(state: GameState, dt: number): GameState {
  if (state.phase === "menu") {
    state.time += dt * 1000;
    return state;
  }
  if (state.phase === "dead") {
    state.time += dt * 1000;
    if (state.deathFlash > 0) state.deathFlash -= dt * 28;
    if (state.ticketFlash > 0) state.ticketFlash = Math.max(0, state.ticketFlash - dt * 2);
    return state;
  }

  state.time += dt * 1000;
  state.scrollSpeed = Math.min(MAX_SCROLL_SPEED, INITIAL_SCROLL_SPEED + (state.time / 1000) * SPEED_RAMP);
  state.scrollX += state.scrollSpeed * dt;
  state.score += dt * state.scrollSpeed * 0.045;

  if (state.invulnerable > 0) state.invulnerable -= dt * 1000;
  if (state.ticketFlash > 0) state.ticketFlash = Math.max(0, state.ticketFlash - dt * 1.2);
  if (state.ticketTimer > 0) state.ticketTimer -= dt * 1000;

  if (state.flyingTimer > 0) {
    state.flyingTimer -= dt * 1000;
    if (state.flyingTimer <= 0) {
      state.isFlying = false;
      state.flyingTimer = 0;
      state.playerTargetY = state.dims.lanes[state.playerLane];
    }
  }

  const switchSpeed = state.isFlying ? FLY_SWITCH_SPEED : LANE_SWITCH_SPEED;
  state.playerY = lerp(state.playerY, state.playerTargetY, dt * switchSpeed);

  const obstInterval = Math.max(650, OBSTACLE_BASE_INTERVAL - (state.time / 1000) * 4.5);
  if (state.time - state.lastObstacleTime >= obstInterval) {
    spawnObstacle(state);
    state.lastObstacleTime = state.time;
  }

  const gemInterval = Math.max(800, GEM_BASE_INTERVAL - (state.time / 1000) * 3);
  if (state.time - state.lastGemTime >= gemInterval) {
    spawnGem(state);
    state.lastGemTime = state.time;
  }

  if (state.time - state.lastPowerUpTime >= POWERUP_INTERVAL) {
    spawnPowerUp(state);
    state.lastPowerUpTime = state.time;
  }

  updateShadow(state, dt);
  checkCollisions(state);
  checkPickups(state);

  const cleanX = state.scrollX - 160;
  state.obstacles = state.obstacles.filter(o => o.worldX + o.width > cleanX);
  state.gemObjects = state.gemObjects.filter(g => g.worldX > cleanX);
  state.powerUps = state.powerUps.filter(p => p.worldX > cleanX || p.collected);

  return state;
}

type PowerUpType = "wings" | "ticket";
