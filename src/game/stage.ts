import type Phaser from 'phaser';
import { ROWS, spanAt, type ParsedLevel } from '../core/level';
import { TILE, VIEW_HEIGHT } from '../core/tuning';
import type { Place } from '../core/types';
import { artSize, picture } from './textures';

/** The camera shows this much more ground below the level. So the thumbs cover soil and not the bears. */
const DEEP = 90;

interface Layer { place: Place; near: boolean; imgs: Phaser.GameObjects.Image[]; alpha: number }
interface Worker { img: Phaser.GameObjects.Image; x: number; y: number; v: number; t: number }

/** Everything that the player only looks at: ground tiles, backgrounds, worker bees, the sky border. */
export class Stage {
  private layers: Layer[] = [];
  private columns: { x: number; imgs: Phaser.GameObjects.Image[]; on: boolean }[] = [];
  private workers: Worker[] = [];
  view = { x: 0, y: 0, w: 0, h: 0 };
  private cx = 0;
  private cy = 0;
  private started = false;
  private shakeLeft = 0;

  constructor(private scene: Phaser.Scene, private level: ParsedLevel) {
    const places = [...new Set(level.spans.map((s) => s.chunk.place))];
    const first = level.spans[0]!.chunk.place;
    for (const place of places) for (const near of [false, true]) {
      const key = `bg_${place}_${near ? 'near' : 'far'}`;
      const imgs = [0, 1, 2].map(() => picture(scene, 0, 0, key, near ? -19 : -20).setOrigin(0, 0));
      this.layers.push({ place, near, imgs, alpha: place === first ? 1 : 0 });
    }
    const grid = level.grid;
    for (let c = 0; c < level.cols; c += 8) this.columns.push({ x: c * TILE, imgs: [], on: true });
    const add = (c: number, img: Phaser.GameObjects.Image) => this.columns[Math.floor(c / 8)]!.imgs.push(img);
    for (let c = 0; c < level.cols; c++) {
      const place = spanAt(level, (c + 0.5) * TILE).chunk.place;
      for (let r = 0; r < ROWS; r++) {
        const ch = grid[r]![c]!;
        const x = (c + 0.5) * TILE, y = (r + 0.5) * TILE;
        if (ch === '#') add(c, picture(scene, x, y, `tile_${place}_${r > 0 && grid[r - 1]![c] !== '#' ? 'top' : 'in'}`, 0));
        if (ch === '=') add(c, picture(scene, x, r * TILE + 12, `thin_${place}`, 1));
      }
      if (grid[ROWS - 1]![c] === '#') for (const r of [ROWS, ROWS + 1]) add(c, picture(scene, (c + 0.5) * TILE, (r + 0.5) * TILE, `tile_${place}_in`, 0));
      if (place === 'forest' || place === 'moon') add(c, picture(scene, c * TILE + 32, 10 + (c % 3) * 5, 'dust', 2).setScale(1.5).setAlpha(place === 'moon' ? 0.25 : 0.6));
    }
    // A dark line around the ground, so that walls and undersides are clear.
    const line = (c: number, x: number, y: number, w: number, h: number) => add(c, scene.add.rectangle(x, y, w, h, 0x3b2314).setDepth(1) as unknown as Phaser.GameObjects.Image);
    const solid = (c: number, r: number) => r < 0 || r >= ROWS || c < 0 || c >= level.cols || grid[r]![c] === '#';
    for (let c = 0; c < level.cols; c++) for (let r = 0; r < ROWS; r++) {
      if (grid[r]![c] !== '#') continue;
      const x = c * TILE, y = r * TILE;
      if (!solid(c - 1, r)) line(c, x + 1.5, y + 32, 3, TILE);
      if (!solid(c + 1, r)) line(c, x + TILE - 1.5, y + 32, 3, TILE);
      if (r === ROWS - 1) for (const d of [-1, 1]) if (!solid(c + d, r)) line(c, d < 0 ? x + 1.5 : x + TILE - 1.5, y + TILE * 2, 3, TILE * 2);
      if (!solid(c, r + 1)) line(c, x + 32, y + TILE - 1.5, TILE, 3);
    }
    const n = 6;
    for (let i = 0; i < n; i++) this.workers.push({ img: picture(scene, 0, 0, 'bgbee1', -18).setAlpha(0.8), x: i * 260 + Math.random() * 120, y: 130 + Math.random() * 280, v: (i % 2 ? 1 : -1) * (24 + Math.random() * 26), t: Math.random() * 9 });
  }

  shake(n: number): void { this.shakeLeft = Math.max(this.shakeLeft, n); }

  /** Moves the camera to the bee and the backgrounds with the camera. */
  render(bx: number, by: number, facing: number, dt: number): void {
    const cam = this.scene.cameras.main;
    const zoom = cam.height / VIEW_HEIGHT;
    if (Math.abs(cam.zoom - zoom) > 0.001) cam.setZoom(zoom);
    const w = cam.width / zoom, h = VIEW_HEIGHT;
    const tx = bx + facing * 90, ty = by - 40;
    if (!this.started) { this.cx = tx; this.cy = ty; this.started = true; }
    const k = 1 - Math.exp(-dt * 5);
    this.cx += (tx - this.cx) * k;
    this.cy += (ty - this.cy) * k;
    this.cx = Math.min(Math.max(this.cx, w / 2), Math.max(w / 2, this.level.width - w / 2));
    this.cy = Math.min(Math.max(this.cy, h / 2), this.level.height + DEEP - h / 2);
    let sx = 0, sy = 0;
    if (this.shakeLeft > 0.2) { sx = (Math.random() - 0.5) * this.shakeLeft; sy = (Math.random() - 0.5) * this.shakeLeft; this.shakeLeft *= Math.exp(-dt * 7); }
    const snap = (v: number) => Math.round(v * zoom) / zoom;
    sx += snap(this.cx + sx - w / 2) - (this.cx + sx - w / 2);
    sy += snap(this.cy + sy - h / 2) - (this.cy + sy - h / 2);
    cam.setScroll(this.cx + sx - cam.width / 2, this.cy + sy - cam.height / 2);
    const left = this.cx + sx - w / 2, top = this.cy + sy - h / 2;
    this.view = { x: left, y: top, w, h };

    const here = spanAt(this.level, this.cx).chunk.place;
    for (const l of this.layers) {
      l.alpha += ((l.place === here ? 1 : 0) - l.alpha) * Math.min(1, dt * 4);
      if (l.place === here && !l.near) l.alpha = Math.max(l.alpha, 0.02);
      const s = artSize(`bg_${l.place}_far`);
      const f = l.near ? 0.45 : 0.18;
      let off = -((left * f) % s.w);
      if (off > 0) off -= s.w;
      const y = top * 0.45;
      l.imgs.forEach((img, i) => img.setPosition(left + off + i * (s.w - 1), l.near ? y : top - 64).setAlpha(l.alpha).setVisible(l.alpha > 0.01 && off + i * s.w < w));
    }
    for (const c of this.columns) {
      const on = c.x < left + w + TILE && c.x + 8 * TILE > left - TILE;
      if (on !== c.on) { c.on = on; for (const i of c.imgs) i.setVisible(on); }
    }
    for (const b of this.workers) {
      b.t += dt;
      b.x += b.v * dt;
      const range = w + 200;
      const px = ((((b.x - left * 0.35) % range) + range) % range) - 100;
      b.img.setTexture(Math.floor(b.t * 10) % 2 ? 'bgbee1' : 'bgbee2').setFlipX(b.v < 0).setPosition(left + px, top + b.y + Math.sin(b.t * 2) * 14);
    }
  }
}
