import type { Attack, BossKind } from './types';

/** The mix of attacks of each boss. The list starts again at its end. */
export const PLAN: Record<BossKind, { flies: boolean; attacks: Attack[]; size: number; jump: number }> = {
  boulder: { flies: false, attacks: ['throw', 'slam'], size: 2, jump: 7 },
  crystal: { flies: true, attacks: ['throw', 'dive'], size: 1.8, jump: 0 },
  siren: { flies: false, attacks: ['charge', 'call', 'slam'], size: 2, jump: 7 },
  lava: { flies: false, attacks: ['throw', 'slam', 'charge'], size: 2, jump: 7 },
  leaf: { flies: false, attacks: ['roll', 'throw'], size: 2, jump: 7 },
  goo: { flies: true, attacks: ['throw', 'dive', 'call'], size: 1.8, jump: 0 },
  snow: { flies: false, attacks: ['roll', 'slam', 'throw'], size: 2, jump: 7 },
  jungle: { flies: false, attacks: ['charge', 'throw', 'call', 'slam'], size: 2, jump: 7 },
  moon: { flies: false, attacks: ['slam', 'throw', 'slam', 'call'], size: 2, jump: 11 },
  king: { flies: false, attacks: ['slam', 'throw', 'charge', 'call', 'roll'], size: 2.4, jump: 10 },
};
