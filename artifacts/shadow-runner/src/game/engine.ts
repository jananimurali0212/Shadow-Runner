import {
  GameState,
  Lane,
  Clone,
  Obstacle,
  Gem,
  Particle,
  LaneChange,
} from "./types";
import {
  LANES,
  PLAYER_X,
  CHAR_W,
  CHAR_H,
  CANVAS_WIDTH,
  CANVAS_HEIGHT,
  INITIAL_SCROLL_SPEED,
  MAX_SCROLL_SPEED,
  SPEED_RAMP,
  CLONE_SPAWN_INTERVAL,
  CLONE_SEGMENT_DURATION,
  OBSTACLE_SPAWN_INTERVAL,
  GEM_SPAWN_INTERVAL,
  COLLISION_SHRINK,
  CLONE_COLORS,
  GROUND_Y,
  OBSTACLE_MIN_GAP,
  LANE_SWITCH_SPEED,
} from "./constants";

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * Math.min(1, t);
}

function randomInt(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomLane(): Lane {
  return randomInt(0, 2) as Lane;
}

function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number
) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 140;
    state.particles.push({
      id: state.nextParticleId++,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 600 + Math.random() * 400,
      maxLife: 600 + Math.random() * 400,
      color,
      size: 2 + Math.random() * 4,
    });
  }
}

function makeInitialBuildings(): GameState["bgBuildings"] {
  const buildings: GameState["bgBuildings"] = [];
  for (let i = 0; i < 30; i++) {
    const colors = ["#0a1628", "#091220", "#0d1f3c", "#071020", "#0e1a2e"];
    buildings.push({
      x: i * 120 + Math.random() * 80,
      width: 60 + Math.random() * 80,
      height: 60 + Math.random() * 160,
      lane: i,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
  return buildings;
}

function makeInitialStars(): GameState["bgStars"] {
  const stars: GameState["bgStars"] = [];
  for (let i = 0; i < 100; i++) {
    stars.push({
      x: Math.random() * CANVAS_WIDTH * 3,
      y: Math.random() * (GROUND_Y - 80),
      speed: 0.05 + Math.random() * 0.15,
      size: Math.random() < 0.8 ? 1 : 2,
    });
  }
  return stars;
}

export function makeInitialState(): GameState {
  return {
    phase: "menu",
    time: 0,
    score: 0,
    gems: 0,
    bestScore: 0,
    scrollX: 0,
    scrollSpeed: INITIAL_SCROLL_SPEED,
    playerLane: 1,
    playerY: LANES[1],
    playerTargetY: LANES[1],
    playerX: PLAYER_X,
    inputLog: [],
    clones: [],
    obstacles: [],
    gemObjects: [],
    particles: [],
    nextCloneId: 0,
    nextObstacleId: 0,
    nextGemId: 0,
    nextParticleId: 0,
    lastObstacleTime: -1500,
    lastGemTime: -2000,
    lastCloneTime: 0,
    cloneSpawnCount: 0,
    deathFlash: 0,
    bgStars: makeInitialStars(),
    bgBuildings: makeInitialBuildings(),
    invulnerable: 0,
  };
}

export function startGame(state: GameState): GameState {
  const best = state.bestScore;
  const bg = state.bgStars;
  const buildings = state.bgBuildings;
  const fresh = makeInitialState();
  fresh.bestScore = best;
  fresh.bgStars = bg;
  fresh.bgBuildings = buildings;
  fresh.phase = "playing";
  fresh.lastCloneTime = 0;
  return fresh;
}

function spawnObstacle(state: GameState) {
  const worldX = state.scrollX + CANVAS_WIDTH + 100;

  // Check min gap from last obstacle
  const recent = state.obstacles.filter(
    (o) => o.x > worldX - OBSTACLE_MIN_GAP
  );
  if (recent.length > 0) return;

  const lane = randomLane();

  // Make sure we don't place 3 obstacles in same lane consecutively
  const lastSameLane = state.obstacles.filter((o) => o.lane === lane);
  if (lastSameLane.length > 0) {
    const lastX = Math.max(...lastSameLane.map((o) => o.x));
    if (worldX - lastX < 600) return;
  }

  const typeRoll = Math.random();
  let type: Obstacle["type"] = "block";
  if (typeRoll > 0.7) type = "spike";
  else if (typeRoll > 0.45) type = "bar";

  let width = 48;
  let height = 44;

  if (type === "spike") {
    width = 80;
    height = 36;
  } else if (type === "bar") {
    width = 60;
    height = 20;
  }

  state.obstacles.push({
    id: state.nextObstacleId++,
    x: worldX,
    lane,
    width,
    height,
    type,
  });
}

function spawnGem(state: GameState) {
  const worldX = state.scrollX + CANVAS_WIDTH + 80;
  const lane = randomLane();

  // Don't overlap obstacles
  const hasObstacle = state.obstacles.some(
    (o) => o.lane === lane && Math.abs(o.x - worldX) < 120
  );
  if (hasObstacle) return;

  state.gemObjects.push({
    id: state.nextGemId++,
    x: worldX,
    lane,
    collected: false,
    y: LANES[lane],
    pulsePhase: Math.random() * Math.PI * 2,
  });
}

function spawnClone(state: GameState) {
  const spawnTime = state.time;
  const segStart = spawnTime - CLONE_SEGMENT_DURATION;

  // Get the input segment for this clone (last 10s)
  const segmentInputs = state.inputLog
    .filter((l) => l.time >= segStart && l.time < spawnTime)
    .map((l) => ({
      relTime: l.time - segStart,
      lane: l.lane,
    }));

  // Find starting lane for this clone (what lane was player in at segStart)
  let startLane: Lane = 1;
  const before = state.inputLog.filter((l) => l.time < segStart);
  if (before.length > 0) {
    startLane = before[before.length - 1].lane;
  }

  // Build full segment with initial lane at t=0
  const fullSegment: Array<{ relTime: number; lane: Lane }> = [
    { relTime: 0, lane: startLane },
    ...segmentInputs,
  ];

  const colorIndex = state.cloneSpawnCount % CLONE_COLORS.length;
  const color = CLONE_COLORS[colorIndex];

  const initialY = LANES[startLane];

  const clone: Clone = {
    id: state.nextCloneId++,
    color,
    y: initialY,
    targetY: initialY,
    currentLane: startLane,
    inputSegment: fullSegment,
    loopDuration: CLONE_SEGMENT_DURATION,
    loopStart: spawnTime,
    alpha: 0,
  };

  state.clones.push(clone);
  state.cloneSpawnCount++;

  spawnParticles(state, PLAYER_X, initialY, color, 20);
}

function updateClones(state: GameState, dt: number) {
  for (const clone of state.clones) {
    // Fade in
    if (clone.alpha < 1) {
      clone.alpha = Math.min(1, clone.alpha + dt * 2);
    }

    const loopTime =
      ((state.time - clone.loopStart) % clone.loopDuration + clone.loopDuration) %
      clone.loopDuration;

    // Find current target lane from input segment
    let targetLane: Lane = 1;
    for (const change of clone.inputSegment) {
      if (change.relTime <= loopTime) {
        targetLane = change.lane;
      } else {
        break;
      }
    }

    const targetY = LANES[targetLane];
    clone.targetY = targetY;
    clone.currentLane = targetLane;
    clone.y = lerp(clone.y, targetY, dt * LANE_SWITCH_SPEED);
  }
}

function checkCollisions(state: GameState) {
  if (state.invulnerable > 0) return;

  const px = PLAYER_X - CHAR_W / 2 + COLLISION_SHRINK;
  const pw = CHAR_W - COLLISION_SHRINK * 2;
  const py = state.playerY - CHAR_H + COLLISION_SHRINK;
  const ph = CHAR_H - COLLISION_SHRINK;

  // Check obstacle collisions
  for (const obs of state.obstacles) {
    const ox = obs.x - state.scrollX;
    const oy = LANES[obs.lane] - obs.height;

    if (
      px < ox + obs.width &&
      px + pw > ox &&
      py < oy + obs.height &&
      py + ph > oy
    ) {
      killPlayer(state);
      return;
    }
  }

  // Check clone collisions
  for (const clone of state.clones) {
    if (clone.alpha < 0.5) continue;
    const cy = clone.y - CHAR_H + COLLISION_SHRINK + 4;
    const ch = CHAR_H - COLLISION_SHRINK - 4;
    const cx = PLAYER_X - CHAR_W / 2 + COLLISION_SHRINK + 4;
    const cw = CHAR_W - COLLISION_SHRINK * 2 - 8;

    if (
      px < cx + cw &&
      px + pw > cx &&
      py < cy + ch &&
      py + ph > cy
    ) {
      killPlayer(state);
      return;
    }
  }
}

function killPlayer(state: GameState) {
  state.phase = "dead";
  state.deathFlash = 20;
  spawnParticles(state, PLAYER_X, state.playerY, "#00ffff", 30);
  spawnParticles(state, PLAYER_X, state.playerY, "#ff4444", 20);
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
  }
}

function checkGems(state: GameState) {
  const px = PLAYER_X - CHAR_W / 2;
  const py = state.playerY - CHAR_H;

  for (const gem of state.gemObjects) {
    if (gem.collected) continue;
    const gx = gem.x - state.scrollX;
    const gy = LANES[gem.lane] - 28;

    const dist = Math.hypot(px + CHAR_W / 2 - gx, py + CHAR_H / 2 - gy);
    if (dist < 32) {
      gem.collected = true;
      state.gems++;
      state.score += 50;
      spawnParticles(state, gx, gy, "#ffd700", 12);
    }
  }
}

export function handleInput(state: GameState, action: "up" | "down" | "start") {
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
    state.playerTargetY = LANES[newLane];

    state.inputLog.push({ time: state.time, lane: newLane });
  }

  return state;
}

export function update(state: GameState, dt: number): GameState {
  if (state.phase === "menu") {
    state.time += dt * 1000;
    return state;
  }

  if (state.phase === "dead") {
    state.time += dt * 1000;
    if (state.deathFlash > 0) state.deathFlash -= dt * 30;

    // Update particles
    updateParticles(state, dt);
    return state;
  }

  // Playing
  state.time += dt * 1000;

  // Speed ramp
  state.scrollSpeed = Math.min(
    MAX_SCROLL_SPEED,
    INITIAL_SCROLL_SPEED + (state.time / 1000) * SPEED_RAMP
  );

  state.scrollX += state.scrollSpeed * dt;

  // Score
  state.score += dt * state.scrollSpeed * 0.05;

  // Invulnerability countdown
  if (state.invulnerable > 0) state.invulnerable -= dt * 1000;

  // Player movement
  state.playerY = lerp(state.playerY, state.playerTargetY, dt * LANE_SWITCH_SPEED);

  // Clone spawning
  if (state.time - state.lastCloneTime >= CLONE_SPAWN_INTERVAL) {
    if (state.lastCloneTime > 0) {
      spawnClone(state);
    }
    state.lastCloneTime = state.time;
  }

  // Obstacle spawning
  const obstacleInterval = Math.max(
    800,
    OBSTACLE_SPAWN_INTERVAL - (state.time / 1000) * 4
  );
  if (state.time - state.lastObstacleTime >= obstacleInterval) {
    spawnObstacle(state);
    state.lastObstacleTime = state.time;
  }

  // Gem spawning
  const gemInterval = Math.max(
    1000,
    GEM_SPAWN_INTERVAL - (state.time / 1000) * 3
  );
  if (state.time - state.lastGemTime >= gemInterval) {
    spawnGem(state);
    state.lastGemTime = state.time;
  }

  // Update clones
  updateClones(state, dt);

  // Collisions
  checkCollisions(state);

  // Gem collection
  checkGems(state);

  // Update particles
  updateParticles(state, dt);

  // Cleanup off-screen objects
  const cleanX = state.scrollX - 200;
  state.obstacles = state.obstacles.filter((o) => o.x + o.width > cleanX);
  state.gemObjects = state.gemObjects.filter((g) => g.x > cleanX);
  state.particles = state.particles.filter((p) => p.life > 0);

  return state;
}

function updateParticles(state: GameState, dt: number) {
  for (const p of state.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 200 * dt;
    p.life -= dt * 1000;
  }
}
