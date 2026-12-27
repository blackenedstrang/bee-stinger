/**
 * Every number that a playtest can change lives in this file.
 * Distances are in world pixels. One tile is 64 pixels. Times are in milliseconds.
 * Values with the note "designer" come from the designer: do not change them without asking him.
 */
export const TILE = 64;
export const VIEW_HEIGHT = 640;

export const TUNING = {
  bee: {
    maxHearts: 3, // designer
    walkSpeed: 290,
    accel: 1900,
    drag: 1700,
    gravity: 1150,
    maxFall: 560,
    riseAccel: 1900,
    maxRise: 350,
    sinkSpeed: 120,
    diveSpeed: 460,
    jumpSpeed: 560,
    floatSpeed: 45,
    floatMs: 700,
    hurtBlinkMs: 1500,
    moonGravityScale: 0.55,
    coyoteMs: 110,
    jumpBufferMs: 130,
  },
  sting: { reach: 74, activeMs: 190, cooldownMs: 330, lunge: 200 },
  shot: { speed: 620, cooldownMs: 300, maxTurnDeg: 30, lifeMs: 1500 },
  honey: {
    max: 100,
    perFlower: 5,
    shotCost: 5,
    stickyCost: 10,
    stompLoss: 10,
    deathLossRatio: 0.1,
    stickyMs: 5000, // designer
    bossStickyMs: 2000,
    bossStickyImmuneMs: 6000,
    arenaRefillMs: 4500,
    /** A flower gives its honey when the bee comes this near, so there is no need to dive for it. */
    reach: 120,
    exitFlowerRatio: 0.3,
  },
  bear: {
    walkSpeed: 75,
    sightX: 460,
    stompRangeX: 135,
    crouchMs: 500,
    hopSpeed: 300,
    hopForward: 150,
    moonHopSpeed: 830,
    restMs: 750,
    damage: 1, // designer
  },
  bearBat: {
    speed: 95,
    sight: 520,
    keepDistance: 250,
    screechMs: 600,
    throwEveryMs: 2900,
    blobSpeed: 235,
    blindMs: 2000,
    damage: 1,
  },
  babyBat: { speed: 105, sight: 420, damage: 0.5 },
  boss: {
    lives: 5, // designer
    kingLives: 10, // designer
    helpers: 1,
    kingHelpers: 2,
    summonEveryMs: 12000,
    attackGapMs: 2300,
    warnMs: 1150,
    touchDamage: 0.5,
    quakeDamage: 0.5, // designer
    /** After a hit the boss blinks and shots do nothing, so that a fight is more than five quick taps. */
    hitSafeMs: 800,
    chargeSpeed: 340,
    jumpSpeed: 640,
    kingJumpSpeed: 980,
    logSpeed: 560,
    diveSpeed: 330,
  },
  siren: { bears: 5, atOnce: 2 },
  endless: { bossEvery: 10, maxStep: 8 },
  spikeDamage: 1,
} as const;

export type DifficultyMode = 'normal' | 'hard';

export interface Difficulty {
  /** Multiplies warning times before attacks. */
  warn: number;
  /** Multiplies enemy and boss speed. */
  speed: number;
  /** Multiplies the pause between boss attacks. */
  gap: number;
  /** True keeps the enemies that are marked "hard only" in the level maps. */
  extraEnemies: boolean;
  /** Keep every n-th checkpoint. */
  checkpointEvery: number;
}

export const DIFFICULTY: Record<DifficultyMode, Difficulty> = {
  normal: { warn: 1, speed: 1, gap: 1, extraEnemies: false, checkpointEvery: 1 },
  hard: { warn: 0.65, speed: 1.3, gap: 0.65, extraEnemies: true, checkpointEvery: 2 },
};
