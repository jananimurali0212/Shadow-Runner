export type Lane = 0 | 1 | 2;

export interface LaneChange {
  time: number;
  lane: Lane;
}

export interface Clone {
  id: number;
  color: string;
  y: number;
  targetY: number;
  currentLane: Lane;
  inputSegment: Array<{ relTime: number; lane: Lane }>;
  loopDuration: number;
  loopStart: number;
  alpha: number;
}

export interface Obstacle {
  id: number;
  x: number;
  lane: Lane;
  width: number;
  height: number;
  type: "block" | "spike" | "bar";
}

export interface Gem {
  id: number;
  x: number;
  lane: Lane;
  collected: boolean;
  y: number;
  pulsePhase: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface GameState {
  phase: "menu" | "playing" | "dead";
  time: number;
  score: number;
  gems: number;
  bestScore: number;
  scrollX: number;
  scrollSpeed: number;
  playerLane: Lane;
  playerY: number;
  playerTargetY: number;
  playerX: number;
  inputLog: LaneChange[];
  clones: Clone[];
  obstacles: Obstacle[];
  gemObjects: Gem[];
  particles: Particle[];
  nextCloneId: number;
  nextObstacleId: number;
  nextGemId: number;
  nextParticleId: number;
  lastObstacleTime: number;
  lastGemTime: number;
  lastCloneTime: number;
  cloneSpawnCount: number;
  deathFlash: number;
  bgStars: Array<{ x: number; y: number; speed: number; size: number }>;
  bgBuildings: Array<{ x: number; width: number; height: number; lane: number; color: string }>;
  invulnerable: number;
}
