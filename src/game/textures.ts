import Phaser from 'phaser';
import { ART } from '../art';

/** Pictures are drawn at twice the world size, because the camera shows the world at twice its size. */
const RES = 2;
const scaleFor = (key: string) => (key.startsWith('bg_') ? (key.endsWith('_near') ? 1.5 : 1.25) : RES);
const SKIP = /^(ui_|logo|icon|story_)/;

export async function drawTextures(textures: Phaser.Textures.TextureManager, onProgress: (part: number) => void): Promise<void> {
  const keys = Object.keys(ART).filter((k) => !SKIP.test(k));
  let done = 0;
  const one = async (key: string) => {
    const art = ART[key]!;
    const s = scaleFor(key);
    const w = Math.round(art.w * s), h = Math.round(art.h * s);
    const url = URL.createObjectURL(new Blob([art.svg.replace(/<svg([^>]*?)\swidth="[^"]*"/, '<svg$1').replace(/<svg([^>]*?)\sheight="[^"]*"/, '<svg$1').replace('<svg', `<svg width="${w}" height="${h}"`)], { type: 'image/svg+xml' }));
    try {
      const img = new Image(w, h);
      img.src = url;
      await img.decode();
      const tex = textures.createCanvas(key, w, h);
      if (tex) { tex.context.drawImage(img, 0, 0, w, h); tex.refresh(); }
    } finally {
      URL.revokeObjectURL(url);
    }
    onProgress(++done / keys.length);
  };
  for (let i = 0; i < keys.length; i += 8) await Promise.all(keys.slice(i, i + 8).map((key) => one(key).catch(() => one(key))));
  makeDark(textures);
}

/** A dark sheet with a soft hole. It covers the screen when black goo hits the bee. */
function makeDark(textures: Phaser.Textures.TextureManager): void {
  const n = 1024;
  const t = textures.createCanvas('dark', n, n);
  if (!t) return;
  const c = t.context;
  c.fillStyle = 'rgba(12,6,20,0.97)';
  c.fillRect(0, 0, n, n);
  c.globalCompositeOperation = 'destination-out';
  const g = c.createRadialGradient(n / 2, n / 2, 18, n / 2, n / 2, 62);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath(); c.arc(n / 2, n / 2, 64, 0, Math.PI * 2); c.fill();
  t.refresh();
}

/** Size of a picture in world pixels. */
export function artSize(key: string): { w: number; h: number } {
  const a = ART[key];
  return a ? { w: a.w, h: a.h } : { w: 64, h: 64 };
}

export function picture(scene: Phaser.Scene, x: number, y: number, key: string, depth = 0): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, key).setDepth(depth);
  return fit(img, key);
}

/** Shows another picture on the same image, in world size. */
export function fit(img: Phaser.GameObjects.Image, key: string): Phaser.GameObjects.Image {
  if (img.texture.key !== key) img.setTexture(key);
  const s = artSize(key);
  return img.setDisplaySize(s.w, s.h);
}
