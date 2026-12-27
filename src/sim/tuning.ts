/** Every number that a playtest can change. Meters, seconds, radians. "designer": do not change it without asking him. */
export const T = {
  eye: 1.1,
  bee: { hearts: 3 /* designer */, walk: 7.5, fly: 10.5, fast: 19, fastTime: 1.6, up: 7, grip: 8, jump: 8.8, gravity: 20, floatFall: 2.4, moon: 0.45, ceiling: 11, safe: 1.6, radius: 0.55 },
  flower: { reach: 2.6, honey: 6, back: 5, share: 0.4 },
  sting: { pause: 0.32, near: 5, nearCone: 0.9, far: 45, farCone: 0.2, speed: 40, cost: 1 },
  honey: { cost: 8, speed: 20, splash: 2.6, hold: 5 /* designer */, holdBoss: 3, bossRest: 7, stomp: 10, lose: 0.1 },
  box: { reach: 3, throwSpeed: 19, home: 6 },
  bear: { speed: 3.4, sight: 19, hopRange: 6, crouch: 0.75, hop: 0.6, rest: 1.5, hit: 1.9, damage: 1 /* designer */ },
  bat: { speed: 3.6, sight: 24, keep: 9, pause: 3.4, screech: 0.8, goo: 10, blind: 2, damage: 0.5 },
  baby: { speed: 4.6, sight: 17, damage: 0.5 },
  boss: { intro: 2, wait: 1.9, warn: 1.15, tired: 2.6, safe: 2.4, damage: 0.5 /* designer, for the king */, charge: 11.5, roll: 8.5, dive: 12, ringSpeed: 8.5, ringEnd: 17, rock: 13, walk: 2.6 },
  item: { reach: 2, power: 10 /* designer */, magnet: 10 /* designer */, pull: 13, bubble: 8, rise: 1.8, whistle: 15, helperSpeed: 12, helperSight: 14, chest: 2.4 },
  /** Shapes made of honey. `slow`: how fast the game runs while the wheel is open. `warn`: the last seconds, when a shape wobbles. */
  sculpt: {
    most: 3 /* designer */, slow: 0.25, warn: 4, lure: 17, lick: 1.4,
    wall: { cost: 15, life: 15, ahead: 4.4, w: 3.8, h: 2.6, d: 0.7 },
    step: { cost: 10, life: 18, ahead: 3.3, w: 2.8, h: 1.3, d: 2.8 },
    bear: { cost: 20, life: 14, ahead: 4.5, w: 1.5, h: 1.8, d: 1.5 },
  },
} as const;
export type Mode = 'normal' | 'hard';
export const MODES: Record<Mode, { warn: number; speed: number; extra: number }> = { normal: { warn: 1, speed: 1, extra: 0 }, hard: { warn: 0.7, speed: 1.25, extra: 1 } };
