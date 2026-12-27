import { TUNING } from './tuning';
import type { ExitRule } from './types';

const H = TUNING.honey;

export class Honey {
  constructor(public amount = 0) { this.amount = clamp(amount, 0, H.max); }
  collect(): void { this.amount = Math.min(H.max, this.amount + H.perFlower); }
  spend(cost: number): boolean {
    if (this.amount < cost) return false;
    this.amount -= cost;
    return true;
  }
  /** A bear stomp takes honey. Returns the amount that it took. */
  steal(): number {
    const n = Math.min(this.amount, H.stompLoss);
    this.amount -= n;
    return n;
  }
  /** The bee lost all hearts. */
  loseSome(): number {
    const n = Math.ceil(this.amount * H.deathLossRatio);
    this.amount -= n;
    return n;
  }
}

export class Hearts {
  now: number = TUNING.bee.maxHearts;
  private safeUntil = 0;
  /** Returns true if the hit counted. */
  hit(damage: number, time: number): boolean {
    if (time < this.safeUntil || this.now <= 0) return false;
    this.now = Math.max(0, this.now - damage);
    this.safeUntil = time + TUNING.bee.hurtBlinkMs;
    return true;
  }
  protect(time: number, ms: number): void { this.safeUntil = Math.max(this.safeUntil, time + ms); }
  isSafe(time: number): boolean { return time < this.safeUntil; }
  safeLeft(time: number): number { return Math.max(0, this.safeUntil - time); }
  refill(): void { this.now = TUNING.bee.maxHearts; }
  get dead(): boolean { return this.now <= 0; }
}

export function flowersNeeded(total: number): number {
  return Math.ceil(total * H.exitFlowerRatio);
}

export function isExitOpen(rule: ExitRule, s: { flowers: number; flowersTotal: number; enemiesLeft: number }): boolean {
  if (rule === 'open') return true;
  if (rule === 'flowers') return s.flowers >= flowersNeeded(s.flowersTotal);
  return s.enemiesLeft === 0;
}

/**
 * Direction of a shot. It flies the way the bee faces and turns toward the target by `maxDeg` at most.
 * Returns a unit vector.
 */
export function aim(from: { x: number; y: number }, facing: 1 | -1, target: { x: number; y: number } | null, maxDeg: number): { x: number; y: number } {
  if (!target) return { x: facing, y: 0 };
  const dx = (target.x - from.x) * facing;
  if (dx <= 0) return { x: facing, y: 0 };
  const max = (maxDeg * Math.PI) / 180;
  const a = clamp(Math.atan2(target.y - from.y, dx), -max, max);
  return { x: Math.cos(a) * facing, y: Math.sin(a) };
}

/** Position on a platform path from 0 to 1. It starts and ends slowly, so that riders stay on it. */
export function platformPhase(t: number, period: number): number {
  return (1 - Math.cos((2 * Math.PI * t) / period)) / 2;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
