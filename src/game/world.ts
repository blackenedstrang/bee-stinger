import type Phaser from 'phaser';
import type { Place } from '../core/types';
import type { Box } from './actor';
import type { Bee } from './bee';
import type { EnemyKind } from './enemies';
import type { Fx } from './fx';

/** What enemies and bosses can see and do. The level scene implements it. */
export interface World {
  scene: Phaser.Scene;
  /** Game time in ms. It stands still while the game is paused. */
  now: number;
  bee: Bee;
  fx: Fx;
  diff: { warn: number; speed: number; gap: number };
  /** True while the bee is down or a scene plays, so that enemies leave it alone. */
  beeGone: boolean;
  placeAt(x: number): Place;
  beeTouches(box: Box): boolean;
  hurtBee(damage: number, fromX: number, stealsHoney: boolean): void;
  shake(strength: number): void;
  /** True if there is ground in front and no wall or spikes. */
  canWalk(x: number, bottom: number, dir: 1 | -1, halfWidth: number): boolean;
  throwBlob(x: number, y: number, tx: number, ty: number, speed: number): void;
  throwLog(x: number, y: number, tx: number, ty: number): void;
  helperCount(): number;
  summon(kind: EnemyKind): void;
}
