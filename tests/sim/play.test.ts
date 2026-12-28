import { describe, expect, it } from 'vitest';
import { endlessLevel, HOME, LEVELS, type LevelDef } from '../../src/sim/levels';
import { createRobot } from '../../src/sim/robot';
import { World } from '../../src/sim/world';
import type { Mode } from '../../src/sim/tuning';

const DT = 1 / 60;
function play(def: LevelDef, mode: Mode = 'normal', skill = 1) {
  const w = new World(def, mode), robot = createRobot(skill);
  let fightAt = 0;
  while (w.phase !== 'done' && w.time < 900) { w.step(DT, robot(w, DT)); if (!fightAt && w.phase === 'fight') fightAt = w.time; if (w.news.length > 50) w.news.length = 0; }
  const text = `${def.n} ${def.theme}: ${w.phase} ${w.time.toFixed(0)}s fight from ${fightAt.toFixed(0)}s, lost ${w.deaths}, zone ${w.zone} ${w.zones[w.zone]!.kind}, at ${b(w)}, honey ${w.bee.honey}`;
  if (process.env.LOG) console.log(text);
  return { w, text };
}
const b = (w: World) => `${w.bee.x.toFixed(1)},${w.bee.y.toFixed(1)},${w.bee.z.toFixed(1)}`;

describe('a robot finishes every level', () => {
  it.each([HOME, ...LEVELS].map((d) => [d.name, d] as const))('%s', (_, d) => { const r = play(d); expect(r.w.phase, r.text).toBe('done'); expect(r.w.deaths, r.text).toBeLessThan(5); });
  it.each([HOME, ...LEVELS].map((d) => [d.name, d] as const))('%s, hard', (_, d) => { const r = play(d, 'hard', 1.3); expect(r.w.phase, r.text).toBe('done'); });
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])('endless round %i', (lap) => { const r = play(endlessLevel(4, lap)); expect(r.w.phase, r.text).toBe('done'); });
});
