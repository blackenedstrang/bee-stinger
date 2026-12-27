/** All characters of the game, made in code. See models/ for the parts. */
import type { MakeBee, MakeBody, MakeBoss, MakeFoe } from './contract';
import { makeBee as bee } from './models/bee';
import { makeBody as body } from './models/body';
import { makeBoss as boss, makeFoe as foe } from './models/foes';

export const makeFoe: MakeFoe = foe;
export const makeBoss: MakeBoss = boss;
export const makeBee: MakeBee = bee;
export const makeBody: MakeBody = body;
