/** Brings the corners of the hive together: the 3D rooms, their pages, the pictures, and what is stored. main.ts only calls it. */
import * as THREE from 'three';
import { audio } from './audio';
import { LEVEL_COUNT, type SaveStore } from './core/save';
import { Statue } from './core/statue';
import type { Ui } from './ui';
import { hatsPage, statuePage } from './ui/corners';
import { picture as photo, setCamera } from './ui/pictures';
import { Extras } from './view/extras';
import { HAT_NAMES, makeHat } from './view/models/hats';
import { makeBox } from './view/props';
import { makeItem } from './view/props/items';
import { makeShape } from './view/props/sculpt';
import type { Stage } from './view/stage';
import { picture } from './view/studio';
import { Workshop } from './view/workshop';
import type { ItemKind, ShapeKind } from './sim/types';

/** The picture of one thing: what it is, and from where the camera looks. */
function shoot(renderer: THREE.WebGLRenderer, key: string): string {
  const [what, name] = key.split('-') as [string, string];
  if (what === 'hat') { const hat = makeHat(Number(name)); return hat ? picture(renderer, hat, Math.PI - 0.35, 0.15) : ''; }
  // The hat for the drawn bee of the pages: the brim is always at three quarters of the height.
  if (what === 'worn') { const hat = makeHat(Number(name)); return hat ? picture(renderer, hat, Math.PI + 0.45, 0.12, 256, { y: 0.3, tall: 1.11 }) : ''; }
  if (what === 'item') { const p = makeItem(name as ItemKind); p.set({ time: name === 'whistle' ? 0.55 : 0, got: -1 }); return picture(renderer, p.root, name === 'whistle' ? 0.2 : 0.35, 0.15, 128); }
  if (what === 'shape') { const p = makeShape(name as ShapeKind); p.set({ t: 5, left: 60, hit: 9, time: 0, deep: 1 }); return picture(renderer, p.root, Math.PI - 0.45, name === 'step' ? 0.55 : 0.2, 192); }
  if (what === 'blocks') {
    const g = new THREE.Group(), box = new THREE.BoxGeometry(0.94, 0.94, 0.94);
    for (const [x, y, z, c] of [[0, 0, 0, 0xffc42e], [1, 0, 0, 0xf08a1c], [0, 0, 1, 0xf08a1c], [0, 1, 0, 0xe8557f]] as const) { const m = new THREE.Mesh(box, new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); g.add(m); }
    return picture(renderer, g, 0.7, 0.5);
  }
  return picture(renderer, makeBox('meadow').root, 0.6, 0.4);
}

export function createCorners(stage: Stage, store: SaveStore, storage: Storage | null) {
  const statue = new Statue(storage);
  let workshop: Workshop | null = null, page: HTMLElement | null = null, color = 1;
  setCamera((key) => shoot(stage.renderer, key));
  stage.extras = new Extras(() => store.data, statue);
  const room = () => (workshop ??= new Workshop(stage.renderer, statue));
  return {
    statue,
    /** Takes the pictures of the wheel and of the items while a level loads, so that nothing stutters later. */
    warmUp(): void { for (const key of ['shape-wall', 'shape-step', 'shape-bear', 'item-key', 'item-shield', 'item-super', 'item-magnet', 'item-whistle', 'item-bubble', 'box']) photo(key); },
    hats(ui: Ui): void {
      const crown = store.data.finished >= LEVEL_COUNT;
      room().open('hats', store.data.hat, crown);
      ui.showCorner((back) => page = hatsPage({
        crown, names: HAT_NAMES, hats: store.data.hats, hat: store.data.hat, back,
        hand: { drag: (x) => room().drag(-x, 0) },
        wear(n) { store.wear(n); room().wear(n); audio.sfx(n ? 'collect' : 'blob'); },
      }));
    },
    statuePage(ui: Ui): void {
      room().open('statue', 0);
      ui.showCorner((back) => page = statuePage({
        color, back,
        pick(c) { color = c; },
        clear() { statue.clear(); audio.sfx('melt'); },
        hand: {
          drag: (x, y) => room().drag(x, y),
          tap(x, y) {
            const { block, free } = room().aim(x, y);
            if (color === 0) { if (block && statue.take(block.x, block.y, block.z)) audio.sfx('pop'); } else if (free && statue.put(free.x, free.y, free.z, color)) audio.sfx('blob');
          },
        },
      }));
    },
    /** Draws the room while its page is open. False if the game draws itself. */
    frame(dt: number): boolean {
      if (!page?.isConnected) { page = null; return false; }
      room().frame(dt);
      return true;
    },
  };
}
