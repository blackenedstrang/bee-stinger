import { CHARACTERS } from './characters';
import type { Art } from './types';
import { WORLD } from './world';

export type { Art } from './types';

/** Every picture of the game, by key. */
export const ART: Record<string, Art> = { ...CHARACTERS, ...WORLD };
