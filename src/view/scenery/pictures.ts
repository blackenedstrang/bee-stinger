/** Small painted pictures of the worlds, for the doors of the beehive. All of them share one large picture. */
import { placeOf } from '../../core/save';
import * as THREE from 'three';
import type { Theme } from '../../sim/types';
import { canvas, seeded } from './kit';

type G = CanvasRenderingContext2D;
const CELL = 256;
export const COLS = 4, ROWS = 6;
const poly = (g: G, c: string, ...p: number[]): void => { g.fillStyle = c; g.beginPath(); for (let k = 0; k < p.length; k += 2) g.lineTo(p[k]!, p[k + 1]!); g.fill(); };
const dot = (g: G, c: string, x: number, y: number, r: number, ry = r): void => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
const sky = (g: G, ...c: string[]): void => { const l = g.createLinearGradient(0, 0, 0, 256); c.forEach((q, k) => l.addColorStop(k / (c.length - 1), q)); g.fillStyle = l; g.fillRect(0, 0, 256, 256); };
const hill = (g: G, c: string, y: number, a: number, f: number, p: number): void => { g.fillStyle = c; g.beginPath(); g.moveTo(-60, 300); for (let x = -60; x <= 316; x += 6) g.lineTo(x, y + Math.sin(x * f + p) * a); g.lineTo(316, 300); g.fill(); };
const glow = (g: G, c: string, x: number, y: number, r: number): void => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, c); l.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); };
const fir = (g: G, c: string, x: number, y: number, h: number, snow?: string): void => { for (let k = 0; k < 4; k++) { const w = h * 0.3 * (1 - k * 0.2), t = y - h * (0.1 + k * 0.2); poly(g, c, x - w, t, x + w, t, x, t - h * 0.36); if (snow) poly(g, snow, x - w * 0.5, t - h * 0.18, x + w * 0.5, t - h * 0.18, x, t - h * 0.36); } };
const tree = (g: G, c: string, c2: string, x: number, y: number, r: number): void => { poly(g, '#6a4630', x - r * 0.18, y, x + r * 0.18, y, x + r * 0.1, y - r * 1.4, x - r * 0.1, y - r * 1.4); for (const [a, b, q] of [[-0.6, -1.5, 0.7], [0.6, -1.5, 0.7], [0, -2.1, 0.85]] as const) { dot(g, c, x + a * r, y + b * r, q * r); dot(g, c2, x + a * r - r * 0.15, y + b * r - r * 0.2, q * r * 0.6); } };
const shroom = (g: G, c: string, x: number, y: number, r: number): void => { poly(g, '#f4e8ff', x - r * 0.2, y, x + r * 0.2, y, x + r * 0.14, y - r * 1.6, x - r * 0.14, y - r * 1.6); g.fillStyle = c; g.beginPath(); g.ellipse(x, y - r * 1.4, r, r * 0.85, 0, Math.PI, 0); g.fill(); for (const [a, b] of [[-0.4, -1.8], [0.3, -1.95], [0.55, -1.6]] as const) dot(g, 'rgba(255,255,255,.85)', x + a * r, y + b * r, r * 0.13); };
const gem = (g: G, c: string, c2: string, x: number, y: number, h: number, up = -1): void => { const w = h * 0.16; poly(g, c, x - w, y, x + w, y, x + w, y + up * h * 0.7, x, y + up * h, x - w, y + up * h * 0.7); poly(g, c2, x - w, y, x - w * 0.1, y, x - w * 0.1, y + up * h * 0.96, x - w, y + up * h * 0.7); };

/** For each world: the far part and the near part. The near part leaves its background empty. */
const PAINT: Record<Theme, [(g: G) => void, (g: G) => void]> = {
  meadow: [
    (g) => { sky(g, '#2f8fe8', '#8fd4fa', '#e4f8ff'); dot(g, '#fff6b8', 66, 62, 24); for (const [x, y] of [[150, 58], [190, 84], [40, 108]] as const) for (let k = 0; k < 4; k++) dot(g, '#fff', x + k * 14 - 20, y - (k % 2) * 9, 17, 12); hill(g, '#8fd08a', 164, 12, 0.03, 1); },
    (g) => { hill(g, '#5dba3a', 186, 11, 0.026, 3); tree(g, '#3f9a34', '#7fd04c', 62, 196, 24); tree(g, '#e88bb0', '#ffc8dc', 206, 192, 19); hill(g, '#79cf46', 212, 7, 0.03, 0); for (const [x, y] of [[108, 214], [150, 224], [40, 232], [190, 232]] as const) { for (let k = 0; k < 7; k++) dot(g, '#fff', x + Math.cos(k * 0.9) * 9, y + Math.sin(k * 0.9) * 9, 5); dot(g, '#ffc62e', x, y, 5); } },
  ],
  crystal: [
    (g) => { sky(g, '#1c0f4a', '#4a2a98', '#2a78b8'); glow(g, 'rgba(120,255,245,.7)', 128, 150, 110); for (const [x, h] of [[90, 60], [128, 90], [160, 70]] as const) gem(g, '#7a4ad0', '#a884f0', x, 196, h); },
    (g) => { hill(g, '#3a2478', 200, 6, 0.05, 1); for (const [x, h, a, b] of [[34, 120, '#2ab8c8', '#8cfff6'], [66, 76, '#9a4ae0', '#dcb0ff'], [206, 110, '#d84ab0', '#ffa8e4'], [232, 150, '#7a3ad8', '#c89cff'], [178, 54, '#2ab8c8', '#a0fff8']] as const) gem(g, a, b, x, 222, h); for (const [x, h] of [[60, 60], [110, 40], [200, 66]] as const) gem(g, '#6a3ac0', '#a478ec', x, 0, h, 1); },
  ],
  night: [
    (g) => { sky(g, '#060b2c', '#1a3478', '#3f68b0'); glow(g, 'rgba(170,205,255,.8)', 86, 76, 84); dot(g, '#fbf8e2', 86, 76, 33); dot(g, '#e4e0c4', 76, 70, 7); dot(g, '#e4e0c4', 96, 88, 5); const r = seeded(4); for (let k = 0; k < 50; k++) dot(g, '#fff', r() * 256, r() * 130, 0.7 + r()); for (let k = 0; k < 14; k++) fir(g, '#142c5c', k * 20, 196, 56 + ((k * 37) % 30)); },
    (g) => { hill(g, '#173c50', 204, 6, 0.03, 2); fir(g, '#1c4a66', 40, 216, 138); fir(g, '#235a78', 214, 214, 116); fir(g, '#1c4a66', 170, 206, 74); for (const [x, y] of [[104, 176], [140, 150], [74, 198], [190, 184]] as const) { glow(g, 'rgba(255,235,110,.9)', x, y, 14); dot(g, '#fff6b0', x, y, 2.6); } shroom(g, '#5cd0ff', 118, 228, 13); shroom(g, '#5cd0ff', 146, 236, 9); },
  ],
  lava: [
    (g) => { sky(g, '#2a0c10', '#7a1e0c', '#ff7a1c'); glow(g, 'rgba(255,190,70,.9)', 128, 190, 120); poly(g, '#ffb02a', 118, 60, 138, 60, 146, 210, 108, 210); poly(g, '#fff0a0', 124, 60, 132, 60, 136, 210, 120, 210); },
    (g) => { for (let k = 0; k < 9; k++) { const x = k < 5 ? k * 20 - 8 : 160 + (k - 5) * 26, h = 60 + ((k * 53) % 70) + Math.abs(x - 118) * 0.4; poly(g, '#2e2632', x, 256, x + 22, 256, x + 22, 236 - h, x + 11, 230 - h, x, 236 - h); poly(g, '#574650', x, 236 - h, x + 11, 230 - h, x + 22, 236 - h, x + 11, 242 - h); } hill(g, '#ff8a1c', 226, 5, 0.06, 0); hill(g, '#ffd84a', 238, 4, 0.08, 1); for (const [x, y] of [[90, 120], [150, 90], [170, 150], [104, 170]] as const) dot(g, '#ffd060', x, y, 3); },
  ],
  autumn: [
    (g) => { sky(g, '#6a55b4', '#f58a68', '#ffd890'); glow(g, 'rgba(255,225,130,1)', 150, 150, 80); dot(g, '#fff0b0', 150, 150, 21); hill(g, '#c0707e', 170, 14, 0.04, 0); },
    (g) => { hill(g, '#c8622a', 194, 9, 0.03, 2); tree(g, '#d8401e', '#ff7a3c', 52, 210, 32); tree(g, '#e8961c', '#ffcc4c', 206, 208, 36); hill(g, '#e08c34', 218, 5, 0.04, 0); for (const [x, y, r] of [[120, 232, 15], [150, 238, 11]] as const) { dot(g, '#f07a18', x, y, r, r * 0.8); dot(g, '#ffa53a', x, y, r * 0.45, r * 0.78); poly(g, '#5e7a2c', x - 2, y - r * 0.7, x + 2, y - r * 0.7, x + 3, y - r * 1.2); } for (const [x, y] of [[100, 90], [130, 128], [84, 146], [176, 100]] as const) dot(g, '#f0a02c', x, y, 6, 3); },
  ],
  mushroom: [
    (g) => { sky(g, '#1c1440', '#17605c', '#4ab87a'); glow(g, 'rgba(255,140,210,.75)', 80, 120, 90); glow(g, 'rgba(190,255,110,.7)', 184, 140, 90); shroom(g, '#3aa890', 128, 200, 34); },
    (g) => { hill(g, '#1f6a48', 212, 6, 0.04, 0); shroom(g, '#ff62b0', 62, 224, 46); shroom(g, '#a4f048', 200, 222, 40); shroom(g, '#4fe8c4', 132, 236, 22); for (let k = 0; k < 16; k++) dot(g, k % 2 ? '#d8ff9a' : '#ffb8e4', (k * 61) % 256, 40 + ((k * 47) % 150), 2.4); },
  ],
  snow: [
    (g) => { sky(g, '#1c3488', '#7c96e4', '#f4d4e4'); g.globalAlpha = 0.65; for (const [c, y] of [['#5cf0c0', 44], ['#a88cf8', 74]] as const) { g.strokeStyle = c; g.lineWidth = 17; g.beginPath(); for (let x = -10; x < 270; x += 8) g.lineTo(x, y + Math.sin(x * 0.035) * 17); g.stroke(); } g.globalAlpha = 1; poly(g, '#a8b8ec', 10, 200, 76, 96, 140, 200); poly(g, '#fff', 54, 130, 76, 96, 98, 130); poly(g, '#98aae4', 110, 200, 186, 84, 262, 200); poly(g, '#fff', 160, 124, 186, 84, 212, 124); },
    (g) => { hill(g, '#dbe8fc', 200, 7, 0.03, 0); fir(g, '#3f8496', 44, 218, 112, '#fff'); fir(g, '#3f8496', 214, 214, 96, '#fff'); hill(g, '#fff', 224, 5, 0.035, 2); dot(g, '#fff', 132, 214, 20); dot(g, '#f4f8ff', 132, 184, 14); dot(g, '#2a2a3c', 127, 182, 2); dot(g, '#2a2a3c', 137, 182, 2); poly(g, '#ff8a2a', 132, 186, 132, 190, 146, 189); g.fillStyle = '#e0404a'; g.fillRect(119, 194, 26, 6); for (let k = 0; k < 34; k++) dot(g, '#fff', (k * 67) % 256, (k * 41) % 220, 2); },
  ],
  jungle: [
    (g) => { sky(g, '#4ab8b0', '#a4e4a4', '#e8f8b0'); glow(g, 'rgba(255,255,200,.9)', 150, 60, 80); poly(g, '#6ab890', 20, 210, 40, 90, 92, 84, 108, 210); poly(g, '#7cc49a', 160, 210, 176, 110, 226, 104, 240, 210); poly(g, '#eafcff', 58, 88, 74, 87, 78, 210, 54, 210); },
    (g) => { hill(g, '#3f8a30', 206, 8, 0.03, 1); for (const [x, y, s] of [[40, 220, 1], [214, 218, -1]] as const) { poly(g, '#8a6240', x - 7, y, x + 7, y, x + 4 + s * 12, y - 122, x - 4 + s * 12, y - 122); for (let k = 0; k < 7; k++) { const a = -0.2 + k * 0.58; g.strokeStyle = k % 2 ? '#3a9a34' : '#7ccf42'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + s * 12, y - 122); g.quadraticCurveTo(x + s * 12 + Math.cos(a) * 36, y - 136 - Math.sin(a) * 26, x + s * 12 + Math.cos(a) * 58, y - 108 - Math.sin(a) * 14); g.stroke(); } } hill(g, '#5cae3a', 226, 5, 0.05, 0); dot(g, '#f04a3a', 128, 222, 9); dot(g, '#ffd040', 128, 222, 4); dot(g, '#e05ad8', 98, 234, 7); },
  ],
  moon: [
    (g) => { sky(g, '#02030c', '#0a1030', '#2c3868'); const r = seeded(8); for (let k = 0; k < 70; k++) dot(g, '#fff', r() * 256, r() * 190, 0.6 + r() * 1.2); glow(g, 'rgba(90,170,255,.8)', 172, 78, 84); dot(g, '#2f8ff0', 172, 78, 47); dot(g, '#4fbf5e', 158, 68, 17, 12); dot(g, '#4fbf5e', 190, 96, 15, 9); dot(g, '#fff', 180, 56, 20, 5); dot(g, '#fff', 154, 94, 17, 4); },
    (g) => { hill(g, '#7c88ac', 204, 9, 0.03, 0); hill(g, '#a4b0d0', 222, 5, 0.04, 2); for (const [x, y, q] of [[70, 226, 21], [170, 236, 17], [120, 244, 12]] as const) { dot(g, '#7884a8', x, y, q, q * 0.36); dot(g, '#c4cee6', x, y + 3, q * 0.9, q * 0.24); } dot(g, '#f8c840', 212, 210, 21, 17); dot(g, '#c88a24', 206, 206, 5); dot(g, '#c88a24', 220, 214, 4); poly(g, '#f4f1ea', 44, 208, 68, 208, 68, 160, 44, 160); poly(g, '#e5402f', 42, 160, 70, 160, 56, 126); poly(g, '#e5402f', 44, 208, 30, 216, 44, 180); poly(g, '#e5402f', 68, 208, 82, 216, 68, 180); dot(g, '#68d3ff', 56, 176, 7); },
  ],
  hive: [
    (g) => { sky(g, '#5cb0f0', '#ffd888', '#ffb030'); glow(g, 'rgba(255,255,210,.95)', 128, 90, 110); },
    (g) => {
      for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) { const x = c * 32 + (r % 2) * 16, y = r * 28 + 6; if (Math.hypot(x - 128, (y - 110) * 1.05) < 82) continue; g.fillStyle = '#e09a2c'; const h = (q: number) => { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.sin(k * 1.0472) * q, y + Math.cos(k * 1.0472) * q); g.fill(); }; h(18.5); g.fillStyle = (r * 5 + c * 3) % 7 < 3 ? '#ffd24a' : '#7a4212'; h(13); }
      poly(g, '#b86a1c', 0, 214, 256, 214, 256, 256, 0, 256); for (const x of [90, 128, 160]) { g.fillStyle = '#ffc020'; g.fillRect(x - 4, 28, 8, 40 + (x % 30)); dot(g, '#ffd850', x, 70 + (x % 30), 7, 9); }
    },
  ],
};
const ORDER: Theme[] = ['meadow', 'crystal', 'night', 'lava', 'autumn', 'mushroom', 'snow', 'jungle', 'moon', 'hive'];
/** The place of the far picture of a world. The near picture stands three rows lower. */
export const place = (t: Theme): [number, number] => { const k = ORDER.indexOf(t); return [k % COLS, Math.floor(k / COLS)]; };
export function pictures(): THREE.CanvasTexture {
  const t = canvas(CELL * COLS, CELL * ROWS, (g) => { for (const n of ORDER) { const [x, y] = place(n); PAINT[n].forEach((f, k) => { g.save(); g.beginPath(); g.rect(x * CELL, (y + k * 3) * CELL, CELL, CELL); g.clip(); g.translate(x * CELL, (y + k * 3) * CELL); f(g); g.restore(); }); } });
  t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
}
/** The signs over the doors: the numbers that the player sees, 2 to 11, and the sign for the open world. */
export function signs(): THREE.CanvasTexture {
  const t = canvas(1024, 768, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    for (let k = 0; k < 11; k++) {
      g.save(); g.translate((k % 4) * 256 + 128, Math.floor(k / 4) * 256 + 128); g.strokeStyle = '#5a2a08';
      if (k === 0) {
        const way = () => { g.beginPath(); for (let j = 0; j <= 60; j++) { const a = (j / 60) * Math.PI * 2, q = 1 + Math.sin(a) ** 2; g.lineTo((Math.cos(a) * 92) / q, (Math.sin(a) * Math.cos(a) * 122) / q); } g.closePath(); g.stroke(); };
        g.lineWidth = 50; way(); const h = g.createLinearGradient(-92, 0, 92, 0); ['#ff5a5a', '#ffc23a', '#5ae07a', '#4ab8ff', '#c07aff'].forEach((c, j) => h.addColorStop(j / 4, c)); g.strokeStyle = h; g.lineWidth = 26; way();
      } else {
        const l = g.createLinearGradient(0, -80, 0, 80); l.addColorStop(0, '#fffbd0'); l.addColorStop(0.5, '#ffd23a'); l.addColorStop(1, '#f08a10');
        g.font = `900 ${placeOf(k) > 9 ? 164 : 190}px "Arial Rounded MT Bold", "Nunito", Arial, sans-serif`; g.lineWidth = 34; g.strokeText(String(placeOf(k)), 0, 8); g.fillStyle = l; g.fillText(String(placeOf(k)), 0, 8);
      }
      g.restore();
    }
  });
  t.flipY = false; return t;
}
