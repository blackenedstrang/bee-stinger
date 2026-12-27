/** The worlds of the levels, and the beehive between them. */
import * as THREE from 'three';
import type { MakeScenery } from './contract';
import { freeAll } from './scenery/kit';
import { Land } from './scenery/land';
import { LOOKS, backdrop, makeSky, ridges } from './scenery/themes';
export { makeHive } from './scenery/hive';

export const makeScenery: MakeScenery = (world) => {
  const look = LOOKS[world.theme](), land = new Land(world, look), root = land.root, { clock } = land;
  root.name = `scenery-${world.theme}`;
  if (look.sky) root.add(makeSky(look.sky, clock));
  if (look.ridges) { const list = look.ridges; root.add(backdrop((m) => ridges(m, list))); }
  const parts = look.extra(land); land.build(); root.add(...parts);

  const [sky, ground, power] = look.hemi; root.add(new THREE.HemisphereLight(sky, ground, power));
  const sun = new THREE.DirectionalLight(look.sun.color, look.sun.power); sun.position.set(...look.sun.from); root.add(sun);
  const lamp = look.lamp ? new THREE.PointLight(look.lamp[0], look.lamp[1], look.lamp[2], 1.4) : null; if (lamp) root.add(lamp);
  const arena = world.zones.find((q) => q.kind === 'arena');
  if (look.arenaLamp && arena) { const z = (arena.z0 + arena.z1) / 2, s = world.slice(z), l = new THREE.PointLight(look.arenaLamp[0], look.arenaLamp[1], look.arenaLamp[2], 1.6); l.position.set(s.cx, s.floor + 9, z); root.add(l); }

  const spin = parts.filter((p) => p.userData.spin);
  // Nothing of the land moves by itself, so its places are computed once.
  root.updateMatrixWorld(true); root.traverse((o) => { if (!spin.includes(o) && o !== lamp) o.matrixAutoUpdate = false; });
  return {
    root, fog: { color: new THREE.Color(look.fog[0]), near: look.fog[1], far: look.fog[2] },
    update(time, eye, less) {
      clock.uTime.value = time; clock.uEye.value.copy(eye);
      if (lamp) lamp.position.set(eye.x, eye.y + 1.2, eye.z);
      for (let k = 0; k < spin.length; k++) spin[k]!.rotation.z = time * (spin[k]!.userData.spin as number);
      land.cull(eye, less);
    },
    dispose() { freeAll(root); land.noise.dispose(); root.removeFromParent(); },
  };
};
