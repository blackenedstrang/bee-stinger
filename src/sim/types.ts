/**
 * The contract between the rules (src/sim), the pictures (src/view), and the HTML layer (src/ui).
 * Distances are in meters, times in seconds, angles in radians.
 * x is right, y is up, and the course of a level runs toward negative z. Yaw 0 looks toward negative z,
 * a positive yaw turns to the left, a positive pitch looks up. This file imports nothing.
 */
export type Theme = 'meadow' | 'crystal' | 'night' | 'lava' | 'autumn' | 'mushroom' | 'snow' | 'jungle' | 'moon' | 'hive';
export const CAVES: readonly Theme[] = ['crystal', 'lava', 'mushroom'];

export interface Vec { x: number; y: number; z: number }

/** What the player does. `lookX` and `lookY` are the turn since the last step, in radians. */
export interface Input {
  /** -1 to 1: right is positive. */
  x: number;
  /** -1 to 1: forward is positive. */
  z: number;
  lookX: number; lookY: number;
  up: boolean; sting: boolean; honey: boolean; grab: boolean;
}

/** A place on the course: its middle, half its width, the floor, and the ceiling (Infinity in the open air). */
export interface Slice { cx: number; half: number; floor: number; ceil: number; pit: boolean }

export type FoeKind = 'bear' | 'bat' | 'baby';
/** sleep, walk, and crouch (about to hop), hop, rest, screech (about to throw), stuck (honey), down (falls over, then goes away). */
export type FoeState = 'sleep' | 'walk' | 'crouch' | 'hop' | 'rest' | 'screech' | 'stuck' | 'down';
export interface Foe extends Vec {
  id: number; kind: FoeKind; state: FoeState; yaw: number;
  /** Seconds in this state. */
  t: number;
  /** True while a bear holds the siren. */
  siren: boolean;
  vy: number; zone: number; helper: boolean;
}

export type BossKind = 'boulder' | 'crystal' | 'siren' | 'lava' | 'leaf' | 'goo' | 'snow' | 'jungle' | 'moon' | 'king';
/** wait: walks or flies about. warn: shows which attack comes. act: does it. tired: a good moment to hit. */
export type BossState = 'intro' | 'wait' | 'warn' | 'act' | 'tired' | 'stuck' | 'down';
/** slam: jumps and sends a ring over the ground. charge: runs. throw: three things. roll: rolls as a ball. dive: flies down. call: helpers come. */
export type Attack = 'slam' | 'charge' | 'throw' | 'roll' | 'dive' | 'call';
export interface Boss extends Vec {
  kind: BossKind; flies: boolean; state: BossState; attack: Attack; t: number; yaw: number;
  lives: number; max: number; vy: number;
  /** Seconds of blinking after a hit. Shots do nothing in this time. */
  safe: number;
}

/** sting and honey come from the bee. goo hides the view. rock hurts. ring grows on the ground: `r` is its radius. */
export interface Shot extends Vec { id: number; kind: 'sting' | 'honey' | 'goo' | 'rock' | 'ring'; vx: number; vy: number; vz: number; r: number; t: number }

export interface Flower extends Vec { full: boolean; arena: boolean }
export interface Box extends Vec { id: number; vx: number; vy: number; vz: number; held: boolean; home: Vec; yaw: number }
/** plate: a box or the bee holds it down. lever: a sting or a touch turns it. */
export interface Switch extends Vec { kind: 'plate' | 'lever'; on: boolean; door: number }
/** A gate over the whole width of the course. `open` goes from 0 to 1. `need` says what opens it. */
export interface Door { z: number; open: number; want: boolean; need: 'switch' | 'flowers' | 'foes' | 'boss' | 'none'; count: number; zone: number }
export interface Bouncer extends Vec { t: number }
/** A ring in the air or on the ground: the bee gets fast for a moment. */
export interface Ring extends Vec { yaw: number; used: number }
/** A platform in the air over a pit. Its top is at y. It moves by `dx` to both sides if `period` is not 0. */
export interface Pad extends Vec { w: number; d: number; dx: number; period: number; phase: number; x0: number }
export interface Post extends Vec { on: boolean }
/** A bee that flies with the player and talks. */
export interface Friend extends Vec { line: string; said: boolean }
/** A solid thing that nobody walks through: a tree, a rock, a pillar. The view picks the model that fits the world. */
export interface Solid extends Vec { r: number; h: number; look: 'tree' | 'rock' | 'pillar'; seed: number }
export interface Zone { kind: ZoneKind; z0: number; z1: number }
export type ZoneKind = 'start' | 'flowers' | 'bears' | 'siren' | 'boxes' | 'lever' | 'bats' | 'bounce' | 'rings' | 'pits' | 'arena' | 'end';

export interface Bee extends Vec {
  yaw: number; pitch: number; vx: number; vy: number; vz: number;
  grounded: boolean; flying: boolean;
  hearts: number; honey: number;
  /** Seconds left: cannot be hurt, black goo on the eyes, speed ring. */
  safe: number; blind: number; fast: number;
  /** Seconds since the last sting or shot, for the animation of the stinger. */
  stung: number;
  held: Box | null;
}

/** Short news for sounds, effects, and texts. The view and the sound read and then empty the list after each step. */
export type News =
  | { type: 'sfx'; name: string; at?: Vec }
  | { type: 'burst'; look: 'spark' | 'dust' | 'blood' | 'honey' | 'goo' | 'leaf' | 'star'; at: Vec }
  | { type: 'shake'; power: number }
  | { type: 'say'; line: string }
  | { type: 'tell'; text: string }
  | { type: 'hurt' } | { type: 'back' } | { type: 'won' };

/** The view reads this and changes nothing in it. */
export interface WorldView {
  readonly theme: Theme; readonly n: number; readonly seed: number; readonly fly: boolean;
  readonly time: number;
  readonly bee: Bee;
  readonly zones: readonly Zone[];
  readonly foes: readonly Foe[]; readonly boss: Boss | null; readonly shots: readonly Shot[];
  readonly flowers: readonly Flower[]; readonly boxes: readonly Box[]; readonly switches: readonly Switch[]; readonly doors: readonly Door[];
  readonly bouncers: readonly Bouncer[]; readonly rings: readonly Ring[]; readonly pads: readonly Pad[]; readonly posts: readonly Post[];
  readonly solids: readonly Solid[]; readonly friends: readonly Friend[];
  /** z of the start (0) and of the far end (negative). */
  readonly endZ: number;
  slice(z: number): Slice;
  /** Height of the ground, or of the bottom of a pit. */
  ground(x: number, z: number): number;
}

/** The beehive between the levels. The doors stand in a circle around the middle of a round room. */
export interface HiveDoor extends Vec { n: number; theme: Theme; yaw: number; open: boolean; done: boolean }
export interface HiveView { readonly bee: Bee; readonly doors: readonly HiveDoor[]; readonly radius: number; readonly height: number; readonly finished: number; readonly crowned: boolean; readonly time: number }
