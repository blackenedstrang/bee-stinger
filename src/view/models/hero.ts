/** The own bee of the player for the views from outside. It has the body of the friendly bees and its own moves. */
import { b, cast } from './bee';
import { Rig, clamp, ease, mix } from './rig';

const { sin, cos, PI, abs, max, exp } = Math;
/** The bee is this much larger than a friend, so that a child sees it well. */
const SIZE = 1.5;
/** The height of its middle in the model. */
const MIDDLE = 0.46;

export interface HeroPose {
  time: number;
  /** Meters a second: forward, to the right, and up. */
  ahead: number; side: number; up: number;
  /** Radians a second, positive to the left. */
  turn: number;
  /** In the air, by flying or by jumping. */
  air: boolean; fly: boolean; fast: boolean;
  /** Seconds since the last sting, the last throw, and the last hurt. */
  stung: number; threw: number; hurt: number;
  armed: boolean; holding: boolean; /** The player chooses a shape of honey: the front legs knead it. */ making: boolean; crowned: boolean; happy: boolean; blind: boolean; safe: boolean;
}
/** The bee stands and waits: in the mirror and in the room of the hats. */
export const calm = (): HeroPose => ({ time: 0, ahead: 0, side: 0, up: 0, turn: 0, air: false, fly: false, fast: false, stung: 9, threw: 9, hurt: 9, armed: false, holding: false, making: false, crowned: false, happy: false, blind: false, safe: false });
export interface Hero { root: Rig['root']; pose(p: HeroPose): void; dispose(): void }

let made: ReturnType<typeof cast> | undefined;

export function makeHero(): Hero {
  made ??= cast('hero');
  const r = new Rig(made.mold, made.defs);
  r.root.children[0]!.scale.multiplyScalar(SIZE);
  let last = -1, step = 0, still = 0, air = 0, go = 0, side = 0, up = 0, turn = 0, hold = 0, ready = 0, crown = 0, dash = 0, joy = 0, make = 0;
  const pose = (p: HeroPose): void => {
    const t = p.time, dt = last < 0 ? 0 : clamp(t - last, 0, 0.1); last = t;
    const soft = (now: number, to: number, rate: number) => mix(now, to, 1 - exp(-rate * dt));
    air = soft(air, p.air ? 1 : 0, 11); go = soft(go, clamp(p.ahead / 9, -1, 1.5), 8); side = soft(side, clamp(p.side / 8, -1, 1), 8); up = soft(up, clamp(p.up / 7, -1, 1), 9); turn = soft(turn, clamp(p.turn / 4, -1, 1), 7);
    hold = soft(hold, p.holding ? 1 : 0, 12); ready = soft(ready, p.armed && !p.holding ? 1 : 0, 9); dash = soft(dash, p.fast ? 1 : 0, 9); joy = soft(joy, p.happy ? 1 : 0, 6); make = soft(make, p.making && !p.holding ? 1 : 0, 12);
    crown = soft(crown, p.crowned ? 1 : 0, 5); if (dt === 0) crown = p.crowned ? 1 : 0;
    const speed = clamp(Math.hypot(go, side)), ground = 1 - air, walk = ground * clamp(speed * 1.6);
    still = speed > 0.05 || air > 0.5 || p.stung < 1 ? 0 : still + dt;
    step = (step + dt * (5 + 12 * speed) * (walk > 0.02 ? 1 : 0)) % (PI * 2 * 32);
    const s = sin(step), c = cos(step), hover = sin(t * 3.4) * air, q = p.stung;
    // The sting: the back part swings under the bee and forward, and the whole bee jumps ahead.
    const kick = q < 0.07 ? ease(0, 0.07, q) : q < 0.42 ? 1 - ease(0.13, 0.42, q) : 0, curl = max(kick, ready * (0.2 + 0.24 * air));
    const toss = p.threw < 0.09 ? ease(0, 0.09, p.threw) : p.threw < 0.5 ? 1 - ease(0.16, 0.5, p.threw) : 0;
    const ouch = p.hurt < 0.75 ? 1 - ease(0.35, 0.75, p.hurt) : 0, spin = p.hurt < 0.6 ? ease(0, 0.6, p.hurt) : 1;
    const rest = ground * (1 - walk), rub = still > 3 ? max(0, sin(((still - 3) % 6) * PI / 2)) * ((still - 3) % 6 < 2 ? 1 : 0) : 0, breath = sin(t * 2.6);

    r.begin();
    // The whole bee: it leans into its way, rises, and rolls over when something hits it.
    const lean = -go * (0.34 + 0.12 * dash) * air + up * 0.4 * air, bank = -side * 0.42 * air + turn * 0.3 * air;
    const roll = bank + 0.09 * c * walk + (air > 0.4 && p.hurt < 0.6 ? spin * PI * 2 : 0.3 * sin(p.hurt * 30) * ouch);
    // It rolls around its middle, and on the ground it stands up a little when the back part swings down.
    r.p(b.base, 0.012 * sin(t * 1.4) * air + sin(roll) * MIDDLE, 0.05 * hover + (0.035 * abs(s) + 0.01) * walk + 0.1 * air + 0.1 * ouch * ground + joy * 0.2 * abs(sin(t * 7)) + 0.3 * curl * ground + (1 - cos(roll)) * MIDDLE, -0.42 * kick * (1 - 0.4 * hold));
    r.r(b.base, lean + 0.3 * kick * ground, joy * sin(t * 3.5) * 0.7, roll);
    r.s(b.base, -0.05 * dash, -0.05 * dash, 0.1 * dash);
    r.r(b.body, 0.05 + 0.05 * hover + 0.42 * curl + 0.12 * hold - 0.2 * toss - 0.18 * ouch, 0.07 * s * walk, 0);
    r.s(b.body, 0.018 * breath * rest, 0.03 * breath * rest + 0.03 * hover - 0.12 * ouch, 0);
    // The head stays level while the body leans.
    r.r(b.head, -0.06 - lean * 0.75 - 0.36 * curl - 0.1 * hold + 0.04 * breath + (p.blind ? 0 : 0.12 * sin(still * 1.3) * clamp(still)), 0.16 * turn + 0.05 * s * walk + (p.blind ? 0.5 * sin(t * 17) : 0) + 0.3 * sin(t * 0.7) * rest * clamp(still * 0.5), -bank * 0.6 - 0.05 * c * walk + 0.06 * sin(t * 1.1));
    r.r(b.tail, 0.1 + 0.08 * hover - up * 0.25 * air + 0.16 * go * air + 2.05 * curl - 0.12 * hold, 0.16 * c * walk + 0.05 * sin(t * 1.9) + 0.2 * side * air - 0.2 * turn, 0);
    r.p(b.tail, 0, -0.04 * curl, -0.05 * curl);
    r.s(b.tail, -0.06 * kick + 0.02 * breath * rest, -0.06 * kick + 0.02 * breath * rest, 0.12 * kick);

    for (let k = 0; k < 2; k++) {
      const e = k ? 1 : -1, tw = ((t + k * 1.7) % 3.7) / 0.35, twitch = tw < 1 ? sin(tw * PI * 4) * 0.3 * (1 - tw) : 0;
      r.r(b.antL + k, 0.1 * sin(t * 3.1 + k) + 0.45 * clamp(go) + 0.3 * dash - 0.35 * ready * (1 - kick) - 0.5 * ouch + 0.1 * s * walk, 0, -e * (0.08 + 0.06 * sin(t * 2.2 + k)) + twitch);
      const blink = (t % 3.3) / 0.16, open = ouch > 0.2 || p.blind ? 0 : 1 - 0.14 * max(ready, kick);
      r.r(b.lidL + k, mix(-1.5, 0.62, open) - (blink < 1 ? sin(blink * PI) * 1.9 * open : 0), 0, -e * 0.32 * max(ready, kick));
      r.r(b.eyeL + k, -0.1 * up, 0.25 * turn + 0.2 * sin(t * 0.7) * rest, 0);
      r.p(b.browL + k, 0, 0.012 - 0.03 * max(ready, kick) + 0.02 * joy, 0); r.r(b.browL + k, 0, 0, e * (0.12 + 0.4 * max(ready, kick)) - e * 0.4 * ouch);
      // Six legs: three and three step together on the ground, and all hang back in the air.
      const f = e * s, g = -e * s, lift = (v: number) => 0.055 * max(0, v) * walk, carry = max(hold, toss * 1.1, make), hang = air * (1 - carry);
      const arms = (0.62 * f * walk * (1 - carry) + (-0.35 * clamp(go) + 0.12 * sin(t * 3.4 - 1 + k)) * hang + 1.42 * hold + 1.9 * toss * (1 - hold) + (1.25 + 0.4 * sin(t * 11 + k * PI)) * make - 0.6 * kick + joy * 0.4 + rub * (1.05 + 0.25 * sin(t * 16 + k * PI))) * (1 - ouch * 0.7);
      r.r(b.armL + k, arms, -e * 0.35 * rub, e * (0.1 * ground + 0.2 * hang + 0.85 * ouch - 0.16 * hold - 0.3 * rub + joy * (2.2 + 0.3 * sin(t * 14)))); r.p(b.armL + k, 0, lift(e * c) * (1 - carry), -0.03 * hold);
      r.r(b.legL + k, 0.62 * g * walk - (0.25 + 0.5 * clamp(go)) * air + 0.12 * sin(t * 3.4 - 1.6 + k) * air + 0.25 * hold * air, 0, e * (0.14 * ground + 0.12 * air + 0.7 * ouch)); r.p(b.legL + k, 0, lift(-e * c), 0);
      r.r(b.backL + k, 0.55 * f * walk - (0.5 + 0.55 * clamp(go)) * air + 0.14 * sin(t * 3.4 - 2.1 + k) * air - 0.12 * curl * ground, 0, e * (0.18 * ground + 0.12 * air + 0.7 * ouch)); r.p(b.backL + k, 0, lift(e * c), 0);
      // The wings fly, or lie folded on the back and tremble now and then.
      const flutter = max(air, kick * 0.8, joy, still % 4 > 3.4 ? 0.5 : 0), wide = 0.62 + 0.12 * hold;
      for (let n = 0; n < 3; n++) r.r(b.wing + k * 3 + n, -0.12 * dash * flutter, -e * mix(1.05, -0.18 + 0.5 * dash + 0.22 * clamp(go), flutter), e * mix(0.16 + n * 0.05 + 0.04 * s * walk, 0.42 + wide * sin(t * 49 + n * 2.1), flutter));
    }
    r.s(b.mouth, 0.3 * joy, 0.35 + 0.5 * joy + 0.6 * kick + 0.8 * ouch + 0.25 * max(0, sin(t * 1.3)), 0);
    r.show(b.jar, max(0.001, crown)); r.r(b.jar, 0.06 * hover, 0, 0.05 * sin(t * 3.1) * speed);
    r.end(dt, false);
    // After a hit it blinks as long as nothing can hurt it.
    r.flash = p.hurt < 0.12 ? 1 : p.safe && p.hurt < 2 && sin(t * 26) > 0.3 ? 0.5 : 0;
  };
  return { root: r.root, pose, dispose: () => r.dispose() };
}
