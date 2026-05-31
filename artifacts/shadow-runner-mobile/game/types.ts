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
  worldX: number;
  lane: Lane;
  width: number;
  height: number;
  type: "block" | "spike" | "bar";
}

export interface Gem {
  id: number;
  worldX: number;
  lane: Lane;
  collected: boolean;
}

export interface GameDimensions {
  W: number;
  H: number;
  lanes: { 0: number; 1: number; 2: number };
  playerX: number;
  charW: number;
  charH: number;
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
  inputLog: LaneChange[];
  clones: Clone[];
  obstacles: Obstacle[];
  gemObjects: Gem[];
  nextCloneId: number;
  nextObstacleId: number;
  nextGemId: number;
  lastObstacleTime: number;
  lastGemTime: number;
  lastCloneTime: number;
  cloneSpawnCount: number;
  deathFlash: number;
  invulnerable: number;
  dims: GameDimensions;
}
