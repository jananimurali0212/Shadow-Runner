export type Lane = 0 | 1 | 2;

export interface LaneChange {
  time: number;
  lane: Lane;
}

export interface Shadow {
  y: number;
  delay: number;
  closeness: number;
  screenX: number;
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

export type PowerUpType = "wings" | "ticket";

export interface PowerUp {
  id: number;
  worldX: number;
  lane: Lane;
  type: PowerUpType;
  collected: boolean;
}

export interface PositionRecord {
  time: number;
  y: number;
}

export interface GameDimensions {
  W: number;
  H: number;
  lanes: { 0: number; 1: number; 2: number };
  flyLaneY: number;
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
  isFlying: boolean;
  flyingTimer: number;
  ticketTimer: number;
  shadow: Shadow;
  positionHistory: PositionRecord[];
  obstacles: Obstacle[];
  gemObjects: Gem[];
  powerUps: PowerUp[];
  nextObstacleId: number;
  nextGemId: number;
  nextPowerUpId: number;
  lastObstacleTime: number;
  lastGemTime: number;
  lastPowerUpTime: number;
  deathFlash: number;
  invulnerable: number;
  ticketFlash: number;
  dims: GameDimensions;
  deathReason: "obstacle" | "shadow" | null;
}
