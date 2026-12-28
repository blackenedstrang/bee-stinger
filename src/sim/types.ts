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
  /** The wheel of shapes is open: 'open' without a choice, or the shape under the thumb. The game slows down meanwhile. */
  wheel?: 'open' | ShapeKind;
  /** The thumb let go over this shape: put it in front of the bee. */
  place?: ShapeKind;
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
  /** Only for bears: stings from far away that it took, and the seconds that it stays furious because of the last one. */
  sore: number; mad: number;
  /** Only in the open world: the honey that it stole. It runs away with it, and a sting brings the honey back. */
  loot?: number;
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
export interface Shot extends Vec { id: number; kind: 'sting' | 'honey' | 'goo' | 'rock' | 'ring'; vx: number; vy: number; vz: number; r: number; t: number; /** Only for the super stinger: the enemies that it went through. The boss is 0. */ past?: number[] }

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
export interface Pad extends Vec { w: number; d: number; dx: number; period: number; phase: number; x0: number; /** A place to find something, not a part of the way. */ ledge?: boolean }
export interface Post extends Vec { on: boolean }
/** A bee that flies with the player and talks. */
export interface Friend extends Vec { line: string; said: boolean }
/** A solid thing that nobody walks through: a tree, a rock, a pillar. The view picks the model that fits the world. */
export interface Solid extends Vec { r: number; h: number; look: 'tree' | 'rock' | 'pillar'; seed: number }
export interface Zone { kind: ZoneKind; z0: number; z1: number }
export type ZoneKind = 'start' | 'nest' | 'wild' | 'flowers' | 'bears' | 'siren' | 'boxes' | 'lever' | 'bats' | 'bounce' | 'rings' | 'pits' | 'arena' | 'end';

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
  | { type: 'hurt' } | { type: 'back' } | { type: 'won' }
  /** The bee opened a treasure chest and found the hat with this number. */
  | { type: 'hat'; hat: number }
  /** Only in the open world: an animal is a friend now, and the bee flies through a gate to another land. */
  | { type: 'friend'; pal: Pal } | { type: 'travel'; to: number };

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
  readonly items: readonly Item[]; readonly chest: Chest | null; readonly helpers: readonly Helper[]; readonly drops: readonly Drop[]; readonly gear: Gear;
  readonly shapes: readonly Shape[]; readonly ghost: Ghost | null;
  /** Both are empty in a level. */
  readonly animals: readonly Animal[]; readonly gates: readonly Gate[];
  /** z of the start (0) and of the far end (negative). */
  readonly endZ: number;
  slice(z: number): Slice;
  /** Height of the ground, or of the bottom of a pit. */
  ground(x: number, z: number): number;
}

/** The beehive between the levels. The doors stand in a circle around the middle of a round room. */
export interface HiveDoor extends Vec { n: number; theme: Theme; yaw: number; open: boolean; done: boolean }
/** Two places in the room: the mirror with the hats, and the platform for the statue. */
export interface HiveSpot extends Vec { kind: 'mirror' | 'statue'; yaw: number }
export interface HiveView { readonly spots: readonly HiveSpot[]; readonly bee: Bee; readonly doors: readonly HiveDoor[]; readonly radius: number; readonly height: number; readonly finished: number; readonly crowned: boolean; readonly time: number }

/* ---------- the open world ---------- */

export type AnimalKind = 'bunny' | 'fox' | 'hedgehog' | 'deer' | 'frog' | 'turtle' | 'penguin' | 'bird';
/** A friend as the save keeps it. `key` is its land and its number there. */
export interface Pal { key: string; kind: AnimalKind; name: string }
export interface Animal extends Vec, Pal {
  yaw: number; home: Vec; friend: boolean; follows: boolean;
  /** 0 to 1: how well it knows the bee. */
  love: number;
  /** Seconds left: it jumps for joy, or it runs away. */
  happy: number; scared: number;
  speed: number; /** Height over the ground. */ up: number;
}
export interface Gate extends Vec { to: number; theme: Theme; yaw: number }

/* ---------- items ---------- */

export type ItemKind = 'shield' | 'gold' | 'heart' | 'super' | 'magnet' | 'whistle' | 'bubble' | 'key';
/** `got`: seconds since the bee took it, or -1 while it still waits. */
export interface Item extends Vec { kind: ItemKind; got: number; zone: number }
/** The hidden chest of a level. `open`: seconds since it was opened, or -1. */
export interface Chest extends Vec { yaw: number; hat: number; open: number }
/** What the bee carries: a shield, a key, and the seconds that are left of each power. */
export interface Gear { shield: boolean; key: boolean; power: number; magnet: number; bubble: number }
/** A friend bee that came because of the whistle. `stung`: seconds since its last sting. `left`: seconds until it flies home. */
export interface Helper extends Vec { id: number; yaw: number; left: number; stung: number; speed: number }
/** A drop of honey on its way from a flower to the bee. */
export interface Drop extends Vec { id: number; t: number; flower: Flower }

/* ---------- things made of honey ---------- */

export type ShapeKind = 'wall' | 'step' | 'bear';
/** y is the bottom, except for a step: there it is the top. `t` runs from 0 to `life`, then the shape is melted. `foot` is the ground under it. */
export interface Shape extends Vec { id: number; kind: ShapeKind; yaw: number; t: number; life: number; foot: number; /** Seconds since something hit it or the bee went through it. */ hit: number }
/** Where the chosen shape would stand. `why` says what is wrong. */
export interface Ghost extends Vec { kind: ShapeKind; yaw: number; foot: number; ok: boolean; why: '' | 'honey' | 'place' }
