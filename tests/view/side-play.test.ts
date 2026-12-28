import { expect, it, vi } from 'vitest';
import { HOME, LEVELS } from '../../src/sim/levels';
import { createRobot } from '../../src/sim/robot';
import { World } from '../../src/sim/world';
import { freshZoom } from '../../src/core/views';
import { CameraRig, levelRoom } from '../../src/view/camera';
import { SideSteer, worldToPad } from '../../src/view/steer';

vi.setConfig({ testTimeout: 60_000 });
/**
 * The side view is a full way to play: the robot knows where to go, but here it can use only the stick and the buttons.
 * The controls of the side view turn the bee and aim.
 */
it.each([HOME, ...LEVELS].map((d) => [d.n, d] as const))('level %i can be won with the stick of the side view', (n, def) => {
  const w = new World(def), robot = createRobot(1, true), steer = new SideSteer(), rig = new CameraRig('side'), room = levelRoom(w), dt = 1 / 60;
  let t = 0;
  for (; t < 400 && w.phase !== 'done'; t += dt) {
    rig.update(dt, w.bee, room, freshZoom('side'), false);
    const p = robot(w, dt), yaw = w.bee.yaw + p.lookX, c = Math.cos(yaw), s = Math.sin(yaw);
    const q = worldToPad({ x: c * p.x * 0.8 - s * p.z, z: -s * p.x * 0.8 - c * p.z }, rig.wayYaw);
    w.step(dt, steer.step({ ...p, ...q, lookX: 0, lookY: 0 }, w, rig.wayYaw, dt));
  }
  if (process.env.SHOW) console.log(`level ${n}: ${w.phase}, ${t.toFixed(0)} s, ${w.deaths} deaths, zone ${w.zone} ${w.zones[w.zone]?.kind}, bee ${w.bee.x.toFixed(1)} ${w.bee.y.toFixed(1)} ${w.bee.z.toFixed(1)} yaw ${w.bee.yaw.toFixed(2)}, held ${!!w.bee.held}`);
  expect(w.phase).toBe('done');
});
