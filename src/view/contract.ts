/** What the parts of src/view give to each other. */
import type { Object3D, Color, Vector3 } from 'three';
import type { BossKind, BossState, Attack, FoeKind, FoeState, HiveView, Theme, WorldView } from '../sim/types';

export interface Pose {
  state: FoeState | BossState; attack?: Attack; t: number;
  /** Seconds since the start, and the speed over the ground in m/s, for walking and wing beats. */
  time: number; speed: number;
  /** 0 to 1: how white the model flashes after a hit. */
  flash: number; siren?: boolean;
}
/** A model stands with its feet at y = 0 and looks toward negative z. */
export interface Model { root: Object3D; height: number; pose(p: Pose): void; dispose(): void }

/* models.ts */
export type MakeFoe = (kind: FoeKind, theme: Theme) => Model;
export type MakeBoss = (kind: BossKind) => Model;
/** look: a worker bee, the king with a crown, or a sleepy bee. */
export type MakeBee = (look: 'worker' | 'king' | 'sleepy') => Model;
/** The part of the own body that the player sees: two front legs, the stinger, the tips of the feelers. It is a child of the camera. */
export interface Body { root: Object3D; pose(p: { time: number; speed: number; flying: boolean; stung: number; holding: boolean; armed: boolean; crowned: boolean }): void }
export type MakeBody = () => Body;

/* scenery.ts */
export interface Scenery {
  root: Object3D;
  fog: { color: Color; near: number; far: number };
  /** `less`: this many meters less of the fine plants. The camera behind the bee already shows more of them on the near side. */
  update(time: number, eye: Vector3, less?: number): void;
  dispose(): void;
}
export type MakeScenery = (world: WorldView) => Scenery;
export type MakeHive = (hive: HiveView) => Scenery;
