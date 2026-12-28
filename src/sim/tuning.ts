/** Every number that a playtest can change. Meters, seconds, radians. "designer": do not change it without asking him. */
export const T = {
  eye: 1.1,
  bee: { hearts: 3 /* designer */, walk: 7.5, fly: 10.5, fast: 19, fastTime: 1.6, up: 7, grip: 8, jump: 8.8, gravity: 20, floatFall: 2.4, moon: 0.45, ceiling: 11, safe: 1.6, radius: 0.55 },
  flower: { reach: 2.6, honey: 6, back: 5, share: 0.4 },
  sting: { pause: 0.32, near: 5, nearCone: 0.9, far: 45, farCone: 0.2, speed: 40, cost: 1 },
  honey: { cost: 8, speed: 20, splash: 2.6, hold: 5 /* designer */, holdBoss: 3, bossRest: 7, stomp: 10, lose: 0.1 },
  box: { reach: 3, throwSpeed: 19, home: 6 },
  /** The designer wants strong bears: they do not get tired after one hop. `again`: the short crouch before the next hop of a row. `weave`: they run in curves, so a sting from far away can miss. */
  bear: { speed: 4.5, sight: 23, hopRange: 7, crouch: 0.6, again: 0.28, hop: 0.6, rest: 0.55, weave: 2.6, far: 2 /* so many stings from far away beat it, but one from near */, mad: 2.5, rage: 1.7, hit: 1.9, damage: 1 /* designer */ },
  bat: { speed: 4.4, sight: 26, keep: 9, pause: 2.5, screech: 0.7, goo: 12, blind: 2, damage: 0.5 },
  baby: { speed: 5.4, sight: 18, damage: 0.5 },
  boss: { intro: 2, wait: 1.35, warn: 0.95, tired: 1.5 /* designer: not tired for long */, safe: 2.4, damage: 1, king: 0.5 /* designer */, charge: 13, roll: 9.5, dive: 13.5, ringSpeed: 9.5, ringEnd: 17, rock: 14.5, walk: 3.4 },
  item: { reach: 2, power: 10 /* designer */, magnet: 10 /* designer */, pull: 13, bubble: 8, rise: 1.8, whistle: 15, helperSpeed: 12, helperSight: 14, chest: 2.4 },
  /** Shapes made of honey. `slow`: how fast the game runs while the wheel is open. `warn`: the last seconds, when a shape wobbles. */
  sculpt: {
    most: 3 /* designer */, slow: 0.25, warn: 4, lure: 17, lick: 1.4,
    wall: { cost: 15, life: 15, ahead: 4.4, w: 3.8, h: 2.6, d: 0.7 },
    step: { cost: 10, life: 18, ahead: 3.3, w: 2.8, h: 1.3, d: 2.8 },
    bear: { cost: 20, life: 14, ahead: 4.5, w: 1.5, h: 1.8, d: 1.5 },
  },
  /**
   * The open world. `sky`: how high the bee can fly. `meet`: seconds near an animal until it is a friend. `calm`: a bee that is faster scares shy animals.
   * `steal`: honey that a thief takes. `bloom`, `back`: seconds until flowers and thieves come back. `gift`, `brave`: how often friends help.
   */
  wild: { half: 72, long: 300, sky: 26, animals: 10, near: 4.6, meet: 1.5, calm: 7.5, points: 10, steal: 15, flee: 6.6, bloom: 40, back: 22, gift: 30, brave: 7 },
} as const;
export type Mode = 'normal' | 'hard';
/** `hops`: how many times a bear hops before it rests. */
export const MODES: Record<Mode, { warn: number; speed: number; extra: number; hops: number }> = { normal: { warn: 1, speed: 1, extra: 0, hops: 2 }, hard: { warn: 0.7, speed: 1.25, extra: 1, hops: 3 } };
