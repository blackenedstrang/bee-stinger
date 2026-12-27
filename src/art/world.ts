import type { Art } from './types';

/*
 * Pictures of the world: backgrounds, tiles, things to touch, symbols, story scenes.
 * Everything is SVG text that small helpers put together. The random numbers have fixed seeds,
 * so each picture is the same at every start.
 */

type Place = 'hive' | 'forest' | 'cave' | 'moon';
/** Makes an id that starts with the key of the picture. */
type Id = (name: string) => string;
type Stop = [offset: number, color: string, opacity?: number];

const PLACES: Place[] = ['hive', 'forest', 'cave', 'moon'];
const INK = '#3b2314';
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- helpers

const n = (v: number): string => String(Math.round(v * 10) / 10);

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ink = (w = 3): string => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
const op = (v: number): string => `opacity="${v}"`;
const P = (d: string, fill: string, more = ''): string => `<path d="${d}" fill="${fill}" ${more}/>`;
/** A line without a fill. */
const S = (d: string, color: string, w: number, more = ''): string =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const C = (x: number, y: number, r: number, fill: string, more = ''): string =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${more}/>`;
const E = (x: number, y: number, rx: number, ry: number, fill: string, more = ''): string =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${more}/>`;
const R = (x: number, y: number, w: number, h: number, r: number, fill: string, more = ''): string =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${fill}" ${more}/>`;
const G = (body: string, more: string): string => `<g ${more}>${body}</g>`;
const at = (x: number, y: number, body: string, scale = 1, turn = 0): string =>
  G(body, `transform="translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''}${scale === 1 ? '' : ` scale(${Math.round(scale * 100) / 100})`}"`);
const use = (id: string, x: number, y: number, scale = 1, more = ''): string =>
  `<use href="#${id}" transform="translate(${n(x)} ${n(y)})${scale === 1 ? '' : ` scale(${Math.round(scale * 100) / 100})`}" ${more}/>`;

const stops = (list: Stop[]): string =>
  list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('');
/** Gradient from top to bottom. */
const down = (id: string, list: Stop[]): string => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(list)}</linearGradient>`;
/** Gradient from top to bottom in the units of the picture. */
const downAbs = (id: string, y0: number, y1: number, list: Stop[]): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y0}" x2="0" y2="${y1}">${stops(list)}</linearGradient>`;
const round = (id: string, list: Stop[], cx = 0.5, cy = 0.5, r = 0.5): string =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
const url = (id: string): string => `url(#${id})`;

function art(key: string, w: number, h: number, body: (id: Id) => string): Art {
  const inner = body((name) => `${key}-${name}`).replace(/ +\/>/g, '/>');
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>` };
}

/** Draws a thing again on the other side when it crosses the left or right edge. */
function wrap(w: number, x: number, r: number, draw: (x: number) => string): string {
  return draw(x) + (x - r < 0 ? draw(x + w) : '') + (x + r > w ? draw(x - w) : '');
}
/** The same for both directions, for the 64 pixel tiles. */
function wrap2(x: number, y: number, r: number, draw: (x: number, y: number) => string): string {
  let out = '';
  for (const dy of [-64, 0, 64]) {
    for (const dx of [-64, 0, 64]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r > 0 && px - r < 64 && py + r > 0 && py - r < 64) out += draw(px, py);
    }
  }
  return out;
}

/** A hexagon that stands on a corner, as a piece of a path. */
function hex(x: number, y: number, hw: number, r = hw * 1.1547): string {
  const s = r / 2;
  return `M${n(x)} ${n(y - r)}l${n(hw)} ${n(s)}v${n(r)}l${n(-hw)} ${n(s)}l${n(-hw)} ${n(-s)}v${n(-r)}z`;
}

/** A bear paw with its middle at 0,0, about 40 pixels wide. */
const paw = (fill: string, more = ''): string =>
  E(0, 8, 14, 11, fill, more) + E(-16, -4, 5, 7, fill, more) + E(-6, -13, 5, 7, fill, more) + E(6, -13, 5, 7, fill, more) + E(16, -4, 5, 7, fill, more);

/** The face of a bear with its middle at 0,0, about 60 pixels wide. */
const bearFace = (fur: string, dark: string, light: string, line: number): string =>
  C(-21, -19, 10, fur, ink(line)) + C(21, -19, 10, fur, ink(line)) + C(-21, -18, 4.5, dark) + C(21, -18, 4.5, dark) +
  P('M0-27C20-27 28-12 28 3C28 19 15 27 0 27C-15 27-28 19-28 3C-28-12-20-27 0-27Z', fur, ink(line)) +
  E(0, 13, 14, 10.5, light) + E(-10.5, -3, 5, 6, '#fff') + E(10.5, -3, 5, 6, '#fff') + C(-9, -2, 3, INK) + C(9, -2, 3, INK) +
  S('M-18-13L-6-9M18-13L6-9', INK, line + 0.5) + P('M-6 7Q0 4 6 7Q4 13 0 13Q-4 13-6 7Z', INK) + S('M-7 18Q0 13 7 18', INK, line - 0.5);

/** The stinger of the bee, points right, from 0,0 to `len`. */
const sting = (len: number, thick: number, line: number): string => {
  const t = thick / 2;
  return P(`M0 ${n(-t)}Q${n(len * 0.55)} ${n(-t * 0.9)} ${len} 0Q${n(len * 0.55)} ${n(t * 0.9)} 0 ${n(t)}Q${n(-t * 0.7)} 0 0 ${n(-t)}Z`, '#6b5a78', ink(line)) +
    P(`M2 ${n(-t * 0.6)}Q${n(len * 0.5)} ${n(-t * 0.55)} ${n(len * 0.86)} ${n(-t * 0.08)}L${n(len * 0.4)} ${n(-t * 0.1)}Q8 ${n(-t * 0.1)} 2 ${n(-t * 0.6)}Z`, '#cfc3da');
};

/** A honey pot. The bottom middle is at 0,0. It is 60 wide and 64 high. */
const pot = (id: string, line: number, quiet = false): string =>
  P('M-22-46C-36-34-34 0-20 0H20C34 0 36-34 22-46Z', quiet ? '#a8622a' : '#d9793a', line ? ink(line) : '') +
  P('M8-44C22-34 20-6 8-2H20C32-2 34-34 22-44Z', quiet ? '#8d4f21' : '#b85c26') +
  P(`M-24-50H24V-40Q21-26 16-38Q12-32 8-38Q3-14-3-36Q-9-30-13-38Q-19-28-24-40Z`, url(id), line ? ink(line) : '') +
  R(-27, -58, 54, 12, 6, quiet ? '#bd7535' : '#f0954e', line ? ink(line) : '');

// ---------------------------------------------------------------- tiles

const HEX_ROWS: [number, number][] = [[0, -16], [32, -16], [64, -16], [16, 16], [48, 16], [-16, 16], [80, 16], [0, 48], [32, 48], [64, 48], [16, 80], [48, 80]];

/** The pattern of the ground. It continues in all four directions. */
const GROUND: Record<Place, string> = {
  hive: R(0, 0, 64, 64, 0, '#eba83a') +
    P(HEX_ROWS.map(([x, y]) => hex(x, y, 13.4, 17.6)).join(''), '#cf8426') +
    P(HEX_ROWS.map(([x, y]) => hex(x, y + 2, 10.4, 13.6)).join(''), '#dd9530') +
    S(HEX_ROWS.map(([x, y]) => `M${x - 7} ${y - 3}v-4l6-4`).join(''), '#ffd987', 2.4, op(0.7)),
  forest: R(0, 0, 64, 64, 0, '#9c6539') +
    wrap2(10, 14, 16, (x, y) => E(x, y, 15, 9, '#8a5630')) + wrap2(46, 38, 18, (x, y) => E(x, y, 17, 10, '#8a5630')) + wrap2(16, 56, 12, (x, y) => E(x, y, 11, 6, '#8a5630')) +
    wrap2(36, 10, 8, (x, y) => E(x, y + 1.5, 7, 5, '#74452a') + E(x, y, 7, 5, '#c39a72') + E(x - 2, y - 1.5, 2.6, 1.5, '#dcbd9a')) +
    wrap2(14, 36, 8, (x, y) => E(x, y + 1.5, 5.5, 4, '#74452a') + E(x, y, 5.5, 4, '#b98d64')) +
    wrap2(54, 56, 8, (x, y) => E(x, y + 1.5, 6.5, 4.6, '#74452a') + E(x, y, 6.5, 4.6, '#c39a72') + E(x - 2, y - 1.4, 2.4, 1.4, '#dcbd9a')) +
    wrap2(56, 20, 4, (x, y) => C(x, y, 2, '#74452a')) + wrap2(30, 50, 4, (x, y) => C(x, y, 2.2, '#74452a')) + wrap2(28, 26, 4, (x, y) => C(x, y, 1.6, '#b98d64')),
  cave: R(0, 0, 64, 64, 0, '#3f3878') +
    wrap2(16, 16, 22, (x, y) => P(`M${x - 15} ${y - 4}l8-9h14l9 7l-1 12l-9 8h-14l-8-7z`, '#5d54a3') + P(`M${x - 12} ${y - 3}l6-7h12l7 5l-14 2z`, '#7a70c2')) +
    wrap2(49, 20, 22, (x, y) => P(`M${x - 14} ${y - 5}l7-10h13l8 9v13l-8 9h-12l-9-8z`, '#554c98') + P(`M${x - 11} ${y - 5}l5-7h11l6 7l-12 2z`, '#6d63b3')) +
    wrap2(30, 49, 22, (x, y) => P(`M${x - 16} ${y - 3}l8-10h15l10 8v10l-9 9h-15l-9-7z`, '#5a519e') + P(`M${x - 13} ${y - 3}l6-7h13l7 6l-15 2z`, '#746abb')) +
    wrap2(62, 52, 18, (x, y) => P(`M${x - 11} ${y - 4}l6-9h11l7 8v9l-7 8h-10l-7-7z`, '#504790') + P(`M${x - 8} ${y - 4}l4-6h9l4 5l-9 2z`, '#695fae')),
  moon: R(0, 0, 64, 64, 0, '#a7b1c6') +
    wrap2(14, 38, 12, (x, y) => E(x, y, 11, 8, '#c3ccdc') + E(x, y + 1.5, 9.5, 6.4, '#8893ac') + E(x + 1, y + 3.5, 7, 3.8, '#98a3ba')) +
    wrap2(46, 14, 10, (x, y) => E(x, y, 8, 6, '#c3ccdc') + E(x, y + 1.3, 6.7, 4.6, '#8893ac') + E(x + 1, y + 2.6, 4.6, 2.6, '#98a3ba')) +
    wrap2(50, 48, 14, (x, y) => E(x, y, 12.5, 9, '#c3ccdc') + E(x, y + 1.5, 11, 7.2, '#8893ac') + E(x + 1.5, y + 3.6, 8, 4.2, '#98a3ba')) +
    wrap2(24, 14, 4, (x, y) => C(x, y, 2.4, '#8f9ab2')) + wrap2(32, 58, 4, (x, y) => C(x, y, 2.6, '#8f9ab2')) + wrap2(30, 34, 4, (x, y) => C(x, y, 1.8, '#c3ccdc')) + wrap2(4, 58, 4, (x, y) => C(x, y, 1.8, '#c3ccdc')),
};

/** The walkable surface on top of the ground: a shape with a lower edge that hangs down. */
const CRUST: Record<Place, { edge: string; color: string; dark: string; light: string; more: string }> = {
  hive: {
    edge: 'Q0 25 6 25Q12 25 12 18Q12 15 16 15Q20 15 20 22V30Q20 36 25 36Q30 36 30 30V20Q30 15 35 15Q40 15 40 20Q40 26 45 26Q50 26 50 20Q50 15 55 15Q64 15 64 17',
    color: '#ffc531', dark: '#f09a1a', light: '#ffeb9c',
    more: S('M23 22V29', '#fff3c4', 2.6) + S('M6 13H24M44 13H50', '#fff3c4', 2.6, op(0.75)),
  },
  forest: {
    edge: 'Q4 27 9 27Q13 26 15 19Q18 32 23 32Q28 31 30 20Q34 27 38 26Q42 25 43 19Q47 34 52 33Q58 31 58 20Q61 22 64 17',
    color: '#69c93f', dark: '#3e9a34', light: '#b2ec6a',
    more: S('M8 12v6M23 13v10M37 12v6M51 13v11', '#3e9a34', 2.4, op(0.7)),
  },
  cave: {
    edge: 'Q5 22 11 21L18 26L27 20Q34 17 38 22L46 25L54 19Q60 17 64 17',
    color: '#a99bf0', dark: '#7466c4', light: '#ded6ff',
    more: E(12, 13, 5, 2.2, '#7466c4', op(0.7)) + E(42, 14, 7, 2.4, '#7466c4', op(0.7)) + C(28, 12, 1.8, '#6ff0e0') + C(56, 11, 1.8, '#6ff0e0'),
  },
  moon: {
    edge: 'Q6 25 14 24Q22 23 26 19Q31 16 38 21Q46 27 53 23Q59 18 64 17',
    color: '#e9eef7', dark: '#b9c3d6', light: '#ffffff',
    more: E(15, 13, 6.5, 2.8, '#b9c3d6') + E(15, 14, 5, 1.7, '#9aa6be') + E(45, 14, 9, 3.2, '#b9c3d6') + E(45, 15, 7, 2, '#9aa6be'),
  },
};

function crust(place: Place): string {
  const c = CRUST[place];
  return G(P(`M0 0H64V17H0Z`, c.dark) + P(`M0 17${c.edge}Z`, c.dark), 'transform="translate(0 5)" opacity=".55"') +
    P(`M0 0H64V17H0Z`, c.color) + P(`M0 17${c.edge}Z`, c.color) +
    S(`M-3 17H0${c.edge}H67`, INK, 2.4) +
    R(-4, 3, 72, 4.5, 0, c.light) + c.more + S('M-4 1.5H68', INK, 3);
}

const THIN: Record<Place, string> = {
  hive: R(-4, 1.5, 72, 14, 0, '#f0a92e', ink()) + R(-4, 3, 72, 4, 0, '#ffe08a') +
    P('M4 14V17Q4 22 9 22Q14 22 14 17V14ZM38 14V16Q38 20 42 20Q46 20 46 16V14Z', '#ffc531', ink(2.4)) + R(4.5, 11, 9, 5, 0, '#ffc531') + R(38.5, 11, 7, 5, 0, '#ffc531') +
    P([8, 24, 40, 56].map((x) => hex(x, 10, 4.4)).join(''), '#c97b1a', op(0.6)),
  forest: R(-4, 1.5, 72, 17, 0, '#a56a3c', ink()) + S('M4 14H22M34 15H58', '#7d4a28', 2) + E(29, 14, 4, 2.4, '#7d4a28') +
    P('M0 3H64V10Q61 14 57 13Q52 12 50 9Q46 17 41 16Q36 14 35 9Q31 13 27 12Q23 11 22 9Q18 18 12 16Q7 14 6 9Q3 11 0 10Z', '#69c93f') +
    S('M-3 13L0 10Q3 11 6 9Q7 14 12 16Q18 18 22 9Q23 11 27 12Q31 13 35 9Q36 14 41 16Q46 17 50 9Q52 12 57 13Q61 14 64 10L67 11', INK, 1.8) + R(-4, 3, 72, 3, 0, '#b2ec6a') + S('M-4 1.5H68', INK, 3),
  cave: P('M-6 1.5H70V18L58 15L50 20L38 18L28 22L16 17L6 18L-6 15Z', '#6d63b3', ink()) + P('M-4 3H68V8Q48 12 34 9Q16 12-4 8Z', '#a99bf0') + R(-4, 3, 72, 3, 0, '#ded6ff') + C(20, 13.5, 1.8, '#6ff0e0') + C(46, 14, 1.8, '#6ff0e0'),
  moon: R(-4, 1.5, 72, 17, 0, '#a7b1c6', ink()) + R(-4, 3, 72, 5, 0, '#f4f7fc') + R(-4, 13.5, 72, 3.5, 0, '#8893ac') +
    S('M32 8V17', '#6f7b97', 2) + C(8, 11, 2, '#5d6883') + C(24, 11, 2, '#5d6883') + C(40, 11, 2, '#5d6883') + C(56, 11, 2, '#5d6883') + R(10, 18, 12, 4, 2, '#ffc531', ink(2)) + R(42, 18, 12, 4, 2, '#ffc531', ink(2)),
};

// ---------------------------------------------------------------- backgrounds

const BW = 1280;
const BH = 768;

/** The height of a line of hills at x. The waves fit into the width, so both ends meet. */
const wave = (y: number, amps: [k: number, a: number, p: number][]) => (x: number): number =>
  y + amps.reduce((s, [k, a, p]) => s + a * Math.sin((k * x * TAU) / BW + p), 0);
function ridge(f: (x: number) => number, step = 20): string {
  let d = `M0 ${BH}`;
  for (let x = 0; x <= BW; x += step) d += `L${x} ${n(f(x))}`;
  return `${d}V${BH}Z`;
}
/** Tree tops: a row of round bumps above the line f. */
function crowns(f: (x: number) => number, count: number, seed: number): string {
  const r = rng(seed);
  const parts = Array.from({ length: count }, () => 0.6 + r() * 0.8);
  const sum = parts.reduce((a, b) => a + b, 0);
  let x = 0;
  let d = `M0 ${BH}V${n(f(0))}`;
  parts.forEach((p) => {
    x += (p / sum) * BW;
    const rad = (p / sum) * BW * 0.56;
    d += `A${n(rad)} ${n(rad)} 0 0 1 ${n(x)} ${n(f(x))}`;
  });
  return `${d}V${BH}Z`;
}
/** Stones that hang from the roof (dir 1) or stand on the ground (dir -1). */
function spires(list: [x: number, y: number, w: number, h: number][], dir: 1 | -1, fill: string, lightFill: string): string {
  return list.map(([x0, y, w, h]) => wrap(BW, x0, w, (x) =>
    P(`M${n(x - w)} ${y}C${n(x - w * 0.45)} ${n(y + dir * h * 0.2)} ${n(x - w * 0.3)} ${n(y + dir * h * 0.6)} ${n(x - w * 0.09)} ${n(y + dir * h * 0.95)}Q${n(x)} ${n(y + dir * h * 1.04)} ${n(x + w * 0.09)} ${n(y + dir * h * 0.95)}C${n(x + w * 0.3)} ${n(y + dir * h * 0.6)} ${n(x + w * 0.45)} ${n(y + dir * h * 0.2)} ${n(x + w)} ${y}Z`, fill) +
    P(`M${n(x - w * 0.5)} ${y}C${n(x - w * 0.26)} ${n(y + dir * h * 0.25)} ${n(x - w * 0.18)} ${n(y + dir * h * 0.6)} ${n(x - w * 0.06)} ${n(y + dir * h * 0.92)}C${n(x - w * 0.02)} ${n(y + dir * h * 0.6)} ${n(x - w * 0.02)} ${n(y + dir * h * 0.2)} ${n(x - w * 0.08)} ${y}Z`, lightFill))).join('');
}

function hiveFar(id: Id): string {
  // Two layers of wax hang from the roof, one grows from the ground. The light comes from the opening between them.
  const roof1 = (x: number): number => 270 + 90 * Math.cos((2 * x * TAU) / BW + 0.4) + 34 * Math.cos((5 * x * TAU) / BW + 1);
  const roof2 = (x: number): number => 120 + 74 * Math.cos((2 * x * TAU) / BW + 1.5) + 26 * Math.cos((7 * x * TAU) / BW);
  const floor = wave(610, [[2, 34, 1.2], [5, 16, 0.4]]);
  const cells = (hw: number, keep: (x: number, y: number) => boolean, inset: number): string => {
    let d = '';
    const r = hw * 1.1547;
    for (let row = 0; row * r * 1.5 < BH; row++) {
      for (let x = row % 2 ? hw : 0; x <= BW; x += hw * 2) if (keep(x % BW, row * r * 1.5)) d += hex(x, row * r * 1.5, hw - inset);
    }
    return d;
  };
  const pick = (seed: number, share: number) => (x: number, y: number): boolean => rng(seed + Math.round(x) * 7919 + Math.round(y) * 104729)() < share;
  const hang = (f: (x: number) => number): string => {
    let d = 'M0 0';
    for (let x = 0; x <= BW; x += 20) d += `L${x} ${n(f(x))}`;
    return `${d}V0Z`;
  };
  const in1 = (x: number, y: number): boolean => y + 40 < roof1(x) && y + 26 > roof2(x);
  const in2 = (x: number, y: number): boolean => y + 42 < roof2(x);
  const inF = (x: number, y: number): boolean => y - 46 > floor(x);
  const sugar = pick(5, 0.32);
  return `<defs>${down(id('a'), [[0, '#cf9a58'], [0.5, '#f3d59c'], [0.78, '#e8c184'], [1, '#c4935a']])}${round(id('g'), [[0, '#fff8de', 0.95], [0.5, '#ffefc4', 0.5], [1, '#ffe6b0', 0]])}${downAbs(id('b'), 0, 400, [[0, '#a06a3a'], [1, '#c4935a']])}${downAbs(id('c'), 0, 240, [[0, '#7c4f30'], [1, '#96643f']])}${downAbs(id('d'), 560, 768, [[0, '#b98a58'], [1, '#93643a']])}</defs>` +
    R(0, 0, BW, BH, 0, url(id('a'))) +
    P(cells(20, (x, y) => y > roof1(x) - 10 && y < floor(x) + 20, 2.4), '#dfb274', op(0.45)) +
    wrap(BW, 330, 420, (x) => E(x, 440, 420, 250, url(id('g')))) + wrap(BW, 980, 380, (x) => E(x, 450, 380, 230, url(id('g')))) +
    P(hang((x) => roof1(x) + 12), '#8f5626', op(0.3)) + P(hang(roof1), url(id('b'))) +
    P(cells(32, (x, y) => in1(x, y), 4), '#a06a3c', op(0.75)) + P(cells(32, (x, y) => in1(x, y) && sugar(x, y), 7), '#dda960', op(0.7)) +
    P(hang((x) => roof2(x) + 12), '#5f3c22', op(0.28)) + P(hang(roof2), url(id('c'))) +
    P(cells(32, (x, y) => in2(x, y), 4), '#6f4528', op(0.75)) + P(cells(32, (x, y) => in2(x, y) && sugar(x, y), 7), '#b3804f', op(0.75)) +
    P(ridge(floor), url(id('d'))) + P(cells(32, inF, 4), '#96683c', op(0.6)) + P(cells(32, (x, y) => inF(x, y) && sugar(x, y), 7), '#d2944a', op(0.55)) +
    // Slow drops of honey below the wax
    Array.from({ length: BW / 10 }, (_, i) => i * 10).filter((x) => roof1(x) > roof1(x - 10) && roof1(x) >= roof1(x + 10)).flatMap((x) => [[x, 1.1], [x - 34, 0.7], [x + 30, 0.85]]).map(([x, s]) => {
      const y = roof1(x!) - 4;
      return P(`M${n(x! - 16 * s!)} ${n(y)}Q${n(x! - 5 * s!)} ${n(y + 12 * s!)} ${n(x! - 6 * s!)} ${n(y + 44 * s!)}a6 7 0 0 0 ${n(12 * s!)} 0Q${n(x! + 5 * s!)} ${n(y + 12 * s!)} ${n(x! + 16 * s!)} ${n(y)}Z`, url(id('b'))) + S(`M${n(x! - 1.5)} ${n(y + 20 * s!)}v${n(20 * s!)}`, '#ffe6b0', 2.6, op(0.8));
    }).join('');
}

function hiveNear(id: Id): string {
  const f = wave(584, [[1, 26, 2], [3, 26, 0.6], [7, 8, 1]]);
  const r = rng(12);
  const column = (x: number, w: number): string =>
    P(`M${x - w * 1.9} 0C${x - w * 0.8} 50 ${x - w * 0.55} 130 ${x - w * 0.5} 260C${x - w * 0.5} 400 ${x - w * 0.6} 520 ${x - w * 1.7} 640H${x + w * 1.7}C${x + w * 0.6} 520 ${x + w * 0.5} 400 ${x + w * 0.5} 260C${x + w * 0.55} 130 ${x + w * 0.8} 50 ${x + w * 1.9} 0Z`, url(id('c'))) +
    P(`M${x - w * 1.3} 0C${x - w * 0.5} 60 ${x - w * 0.36} 130 ${x - w * 0.34} 260C${x - w * 0.34} 400 ${x - w * 0.4} 500 ${x - w} 620H${x - w * 0.6}C${x - w * 0.2} 500 ${x - w * 0.14} 400 ${x - w * 0.14} 260C${x - w * 0.14} 130 ${x - w * 0.2} 60 ${x - w * 0.7} 0Z`, '#cb9a68', op(0.7)) +
    P(`${hex(x + w * 0.12, 190, 11)}${hex(x + w * 0.02, 330, 14)}${hex(x + w * 0.2, 372, 10)}${hex(x + w * 0.05, 470, 12)}`, '#7d5030', op(0.7)) +
    P(`${hex(x + w * 0.02, 334, 10)}`, '#e8ac4e', op(0.8));
  let cells = '';
  let filled = '';
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 20; i++) {
      const x = i * 64 + (row % 2 ? 32 : 0);
      const y = 590 + row * 52;
      if (y - 34 < f(x) || r() < 0.3) continue;
      const draw = (px: number): string => hex(px, y, 24, 26);
      cells += wrap(BW, x, 32, draw);
      if (r() < 0.35) filled += wrap(BW, x, 32, (px) => hex(px, y + 2, 19, 21));
    }
  }
  return `<defs>${downAbs(id('a'), 540, 768, [[0, '#b5875a'], [1, '#7f5432']])}${downAbs(id('c'), 0, 640, [[0, '#835431'], [0.5, '#a8744a'], [1, '#a06c42']])}${down(id('h'), [[0, '#eeb348'], [1, '#cf8427']])}</defs>` +
    column(250, 40) + column(905, 54) +
    P(ridge((x) => f(x) - 7), '#e0bb84') + P(ridge(f), url(id('a'))) + P(cells, '#8a5c37', op(0.6)) + P(filled, '#d8a860', op(0.6)) +
    at(560, f(560) + 6, pot(id('h'), 0, true), 1.25) + at(632, f(632) + 8, pot(id('h'), 0, true), 0.9) + at(1120, f(1120) + 8, pot(id('h'), 0, true), 1.1) + at(60, f(60) + 8, pot(id('h'), 0, true), 0.95);
}

function forestFar(id: Id): string {
  const far = wave(455, [[2, 26, 0.5], [5, 9, 2]]);
  const mid = wave(520, [[3, 24, 2.4], [7, 8, 1]]);
  const front = wave(588, [[2, 18, 4], [5, 10, 0]]);
  const r = rng(77);
  const cloud = (x0: number, y: number, s: number, o: number): string => wrap(BW, x0, 110 * s, (x) => use(id('w'), x, y, s, op(o)));
  let pines = '';
  for (let i = 0; i < 46; i++) {
    const x = r() * BW;
    const s = 0.7 + r() * 0.8;
    pines += wrap(BW, x, 20, (px) => {
      const y = mid(x) + 8;
      return `M${n(px - 13 * s)} ${n(y)}L${n(px)} ${n(y - 52 * s)}L${n(px + 13 * s)} ${n(y)}Z`;
    });
  }
  return `<defs>${down(id('a'), [[0, '#7cc8f0'], [0.38, '#b5e2f3'], [0.62, '#e8f5d8'], [1, '#e8f5d8']])}${round(id('s'), [[0, '#fffbe0', 1], [0.22, '#fff6c4', 0.9], [0.3, '#fff3b8', 0.45], [1, '#fff3b8', 0]])}${downAbs(id('m'), 250, 480, [[0, '#a4c6dc'], [1, '#cfe6dd']])}${downAbs(id('b'), 420, 560, [[0, '#b2d9c4'], [1, '#c9e6cd']])}${downAbs(id('c'), 490, 640, [[0, '#8fc7a5'], [1, '#b0d9b4']])}${downAbs(id('d'), 540, 768, [[0, '#79b98c'], [1, '#5f9f78']])}` +
    `<g id="${id('w')}">${P('M-100 20C-112-4-84-18-66-10C-60-38-20-46-4-24C16-46 58-36 58-8C84-18 110 0 98 20Z', '#fff')}${P('M-100 20C-104 10-90 6-74 10C-50 2-20 14 10 8C40 2 74 14 98 20Z', '#d3eaf5')}</g></defs>` +
    R(0, 0, BW, BH, 0, url(id('a'))) + C(985, 170, 240, url(id('s'))) +
    cloud(170, 130, 1.15, 0.9) + cloud(560, 210, 0.75, 0.7) + cloud(790, 90, 0.9, 0.75) + cloud(1230, 260, 0.85, 0.7) + cloud(390, 60, 0.55, 0.6) +
    // Mountains. The big one has the ears of a bear.
    P('M60 520C130 440 190 350 236 318C216 268 262 236 300 268Q350 246 400 268C438 236 484 268 464 318C510 350 580 440 660 520Z', url(id('m'))) +
    P('M236 318C216 268 262 236 300 268Q350 246 400 268C438 236 484 268 464 318Q440 330 424 316Q404 344 380 322Q352 352 326 324Q300 344 280 316Q258 332 236 318Z', '#f1f8fa', op(0.9)) +
    C(262, 284, 11, '#b9d3e2') + C(438, 284, 11, '#b9d3e2') +
    P('M700 520Q800 400 850 372Q900 400 940 440Q985 380 1020 366Q1080 400 1190 520Z', url(id('m'))) + P('M812 394Q832 376 850 372Q872 382 892 398Q874 410 862 398Q846 414 832 398Q822 406 812 394ZM990 384Q1006 368 1020 366Q1040 376 1056 388Q1040 402 1026 390Q1008 404 990 384Z', '#f1f8fa', op(0.9)) +
    P(ridge(far), url(id('b'))) + P(pines, '#7fbb99') + P(ridge(mid), url(id('c'))) + P(crowns(front, 26, 5), url(id('d'))) +
    P(crowns((x) => front(x) + 34, 21, 8), '#5a9a74', op(0.55));
}

function forestNear(id: Id): string {
  const g = wave(628, [[2, 14, 1], [5, 8, 3]]);
  const oak = `<g id="${id('o')}">` +
    P('M-17 0C-10-40-13-110-15-170L-50-215L-40-222L-8-188L0-260L12-190L46-226L54-217L16-164C13-110 12-40 24 0Q4-9-17 0Z', '#7d6a4a') + P('M2-6C8-60 4-120 4-180L16-164C13-110 12-40 24 0Q14-6 2-6Z', '#69583e') +
    P('M-108-190C-138-216-116-262-84-258C-88-308-30-332-2-304C28-336 88-312 82-262C118-266 138-218 106-190C92-160 48-160 30-176C8-158-28-158-42-174C-66-158-98-162-108-190Z', url(id('l'))) +
    P('M-108-190C-120-200-122-214-118-226C-96-196-60-200-46-208C-20-188 20-192 34-206C60-188 100-198 116-226C122-212 118-198 106-190C92-160 48-160 30-176C8-158-28-158-42-174C-66-158-98-162-108-190Z', '#47855a') +
    P('M-104-226C-102-250-84-258-70-250C-82-246-92-238-94-222ZM-72-272C-62-308-26-318-8-300C-32-302-50-290-58-268ZM34-298C54-310 74-296 74-276C64-288 52-294 36-290Z', '#93cc8e', op(0.75)) + [[-52, -232], [-30, -262], [-6, -240], [22, -268], [50, -238], [84, -232], [2, -284]].map(([x, y]) => E(x!, y!, 7, 4, '#8bc48a', `${op(0.7)} transform="rotate(-25 ${x} ${y})"`)).join('') + '</g>';
  const pine = `<g id="${id('p')}">` + R(-9, -40, 18, 42, 3, '#74603f') +
    P('M0-300L46-214Q34-208 28-212L66-134Q50-126 40-132L84-40Q42-16 0-26Q-42-16-84-40L-40-132Q-50-126-66-134L-28-212Q-34-208-46-214Z', url(id('n'))) +
    P('M0-300L46-214Q34-208 28-212L66-134Q50-126 40-132L84-40Q56-24 24-25Q40-80 14-140Q26-190 8-232Q10-270 0-300Z', '#3c7a5e') + '</g>';
  const bush = `<g id="${id('b')}">` + P('M-70 10C-84-18-58-40-40-32C-34-62 8-66 18-42C44-56 72-32 66 10Z', '#5fa268') + P('M-70 10C-74 0-74-8-70-14C-50 0-30-4-20-12C0 4 30 0 40-10C54-2 64-6 68-14Q70 0 66 10Z', '#4c8c5a') + '</g>';
  const tree = (kind: string, x0: number, s: number): string => wrap(BW, x0, 140 * s, (x) => use(id(kind), x, g(x0) + 10, s));
  const mush = (x: number, s: number): string => at(x, g(x) + 6, P('M-5 0Q-4-14-5-20H5Q4-14 6 0Z', '#e6dcc0') + P('M-20-18C-18-42 18-42 20-18Q0-12-20-18Z', '#c2705c') + C(-7, -27, 3.4, '#eadfc8') + C(6, -30, 2.8, '#eadfc8') + C(11, -22, 2.4, '#eadfc8'), s);
  return `<defs>${downAbs(id('g'), 610, 768, [[0, '#6cab66'], [1, '#467f51']])}${down(id('l'), [[0, '#74b673'], [1, '#559764']])}${down(id('n'), [[0, '#5b9c79'], [1, '#468767']])}${oak}${pine}${bush}</defs>` +
    // A small wild hive hangs from the tree
    at(338, 492, S('M0-70V-14', '#69583e', 4) + E(0, 0, 15, 8, '#d3a04c') + E(0, 10, 20, 9, '#c7913f') + E(0, 21, 18, 8, '#b9823a') + E(0, 31, 11, 6, '#a97433') + E(0, 16, 6, 5, '#6b4a26')) +
    tree('p', 60, 1.05) + tree('p', 520, 0.9) + tree('p', 1010, 1.15) + tree('p', 930, 0.8) + tree('o', 260, 1.12) + tree('o', 735, 1.2) + tree('o', 1200, 0.95) +
    ([[150, 1], [400, 1.15], [610, 0.8], [860, 1.1], [1090, 0.9], [1270, 1]] as const).map(([x0, s]) => wrap(BW, x0, 76 * s, (x) => use(id('b'), x, g(x0) + 14, s))).join('') +
    P(ridge((x) => g(x) - 5), '#8cc67a') + P(ridge(g), url(id('g'))) +
    mush(470, 1.1) + mush(500, 0.7) + mush(960, 0.9) + mush(22, 0.8);
}

const caveCrystal = (big: string, small: string, side: string, glow: string): string =>
  E(0, -26, 70, 60, glow) + P('M-26 0L-32-30L-24-42L-14-30L-10 0Z', small) + P('M-24-42L-14-30L-10 0H-18Z', side) + P('M-14 0L-14-56L0-78L14-56L12 0Z', big) + P('M0-78L14-56L12 0H2Z', side) + P('M12 0L20-34L30-44L36-30L28 0Z', small) + P('M30-44L36-30L28 0H22Z', side);

function caveFar(id: Id): string {
  const r = rng(31);
  const back = wave(560, [[2, 16, 1], [6, 8, 0]]);
  let worms = '';
  for (let i = 0; i < 70; i++) worms += C(6 + r() * 1268, 10 + r() * r() * 300, 1 + r() * 1.6, i % 3 ? '#8fe9ec' : '#d3b8ff', op(0.35 + Math.round(r() * 5) / 10));
  const roof = (y: number, a: number, p: number): string => {
    const f = wave(y, [[2, a, p], [5, a * 0.4, p * 2]]);
    let d = 'M0 0';
    for (let x = 0; x <= BW; x += 20) d += `L${x} ${n(f(x))}`;
    return `${d}V0Z`;
  };
  return `<defs>${down(id('a'), [[0, '#262359'], [0.45, '#474393'], [0.72, '#5a55a8'], [1, '#2c2966']])}${round(id('g'), [[0, '#9fb6ff', 0.6], [0.5, '#8a93ee', 0.28], [1, '#7f80e0', 0]])}${round(id('t'), [[0, '#7ff0ea', 0.42], [1, '#7ff0ea', 0]])}${round(id('v'), [[0, '#e59bff', 0.4], [1, '#e59bff', 0]])}${downAbs(id('w'), 560, 700, [[0, '#6f8fdc'], [0.5, '#4a59ad'], [1, '#332f77']])}</defs>` +
    R(0, 0, BW, BH, 0, url(id('a'))) + E(420, 400, 380, 270, url(id('g'))) + E(1010, 380, 260, 230, url(id('g'))) +
    // Hazy stone at the back
    P(roof(110, 26, 0.4), '#413d8a') + spires([[80, 0, 66, 270], [240, 0, 50, 210], [390, 0, 76, 300], [560, 0, 46, 220], [700, 0, 80, 330], [880, 0, 52, 240], [1040, 0, 66, 280], [1190, 0, 56, 220]], 1, '#413d8a', '#4f4a9c') +
    P(ridge(back), '#4c479a') + spires([[40, 590, 56, 150], [180, 590, 40, 90], [330, 590, 50, 120], [620, 590, 60, 180], [760, 590, 44, 110], [900, 590, 40, 80], [1120, 590, 66, 170], [1230, 590, 36, 90]], -1, '#4c479a', '#5d58ae') +
    // A lake that shines
    E(470, 612, 230, 32, url(id('w'))) + S('M330 606H420M450 618H590M380 628H470M560 604H620', '#b9d2ff', 3, op(0.6)) + E(1000, 616, 130, 20, url(id('w'))) + S('M930 612H990M1010 622H1070', '#b9d2ff', 3, op(0.6)) +
    at(700, 596, caveCrystal('#7fd6de', '#66bccb', '#4f9db8', url(id('t'))), 0.8) + at(230, 600, caveCrystal('#b88be0', '#a077cf', '#8160b5', url(id('v'))), 0.7) + at(1210, 598, caveCrystal('#7fd6de', '#66bccb', '#4f9db8', url(id('t'))), 0.65) +
    // Darker stone in front
    P(roof(46, 20, 2.6), '#2b2867') + spires([[10, 0, 66, 190], [160, 0, 46, 130], [310, 0, 54, 160], [490, 0, 66, 150], [640, 0, 42, 120], [820, 0, 76, 210], [970, 0, 46, 130], [1120, 0, 58, 170]], 1, '#2b2867', '#38347b') +
    worms + P(ridge(wave(668, [[2, 14, 3], [5, 8, 1]])), '#312d70');
}

function caveNear(id: Id): string {
  const g = wave(616, [[2, 16, 2], [5, 9, 0.5]]);
  const cap = (x: number, s: number): string => at(x, g(x) + 10, E(0, -44, 62, 50, url(id('t'))) + P('M-7 0Q-4-24-6-44H6Q4-24 9 0Z', '#8b9fd0') + P('M-34-38C-32-78 32-78 34-38Q0-26-34-38Z', '#46b3bd') + P('M-34-38Q0-26 34-38Q32-48 28-54Q0-40-30-50Q-33-44-34-38Z', '#3591a6') + C(-12, -56, 5, '#a9f2ea') + C(9, -60, 4, '#a9f2ea') + C(20, -48, 3, '#a9f2ea'), s);
  const eyes = (x: number, y: number, s: number): string => at(x, y, E(-9, 0, 7, 8, '#f3e27a') + E(9, 0, 7, 8, '#f3e27a') + E(-7, 1, 2.4, 5, '#1d1a45') + E(11, 1, 2.4, 5, '#1d1a45') + P('M-18-9Q-9-12-1-4L-1-10H-18ZM18-9Q9-12 1-4L1-10H18Z', '#1d1a48'), s);
  const pillar = (x: number, w: number): string => P(`M${x - w * 2} 0C${x - w * 0.9} 60 ${x - w * 0.6} 170 ${x - w * 0.55} 300C${x - w * 0.6} 450 ${x - w} 560 ${x - w * 2} 680H${x + w * 2}C${x + w} 560 ${x + w * 0.6} 450 ${x + w * 0.5} 300C${x + w * 0.6} 170 ${x + w * 0.9} 60 ${x + w * 2} 0Z`, '#272358') +
    P(`M${x - w * 1.3} 0C${x - w * 0.6} 80 ${x - w * 0.4} 180 ${x - w * 0.38} 300C${x - w * 0.4} 440 ${x - w * 0.7} 560 ${x - w * 1.3} 670H${x - w * 0.8}C${x - w * 0.4} 540 ${x - w * 0.2} 440 ${x - w * 0.16} 300C${x - w * 0.2} 180 ${x - w * 0.3} 80 ${x - w * 0.8} 0Z`, '#3a3579') +
    S(`M${x - w * 0.3} 250Q${x} 262 ${x + w * 0.4} 248M${x - w * 0.36} 380Q${x} 394 ${x + w * 0.46} 378M${x - w * 0.5} 500Q${x} 516 ${x + w * 0.6} 498`, '#1d1a48', 4, op(0.7));
  return `<defs>${downAbs(id('g'), 610, 768, [[0, '#2f2a69'], [1, '#1b1843']])}${round(id('t'), [[0, '#6ff0e6', 0.4], [1, '#6ff0e6', 0]])}${round(id('v'), [[0, '#e59bff', 0.38], [1, '#e59bff', 0]])}</defs>` +
    pillar(170, 44) + pillar(860, 56) +
    spires([[40, 660, 60, 190], [330, 660, 50, 130], [560, 660, 66, 230], [650, 660, 40, 110], [1010, 660, 50, 150], [1130, 660, 70, 250], [1230, 660, 44, 120]], -1, '#272358', '#3a3579') +
    P('M880 574C884 530 960 530 966 574L970 660H876Z', '#14122f') + eyes(922, 578, 0.9) + P('M330 610C334 570 392 570 396 610L398 690H328Z', '#14122f') + eyes(363, 604, 0.7) +
    P(ridge((x) => g(x) - 5), '#4a4493') + P(ridge(g), url(id('g'))) +
    cap(455, 1.1) + cap(505, 0.65) + cap(1060, 0.95) + cap(752, 0.7) + at(250, g(250) + 8, caveCrystal('#b183d8', '#9a70c6', '#7a59aa', url(id('v'))), 0.9) + at(1195, g(1195) + 8, caveCrystal('#b183d8', '#9a70c6', '#7a59aa', url(id('v'))), 0.75);
}

function moonFar(id: Id): string {
  const r = rng(99);
  let stars = '';
  for (let i = 0; i < 130; i++) {
    const big = r();
    stars += C(4 + r() * 1272, 6 + r() * 500, 0.8 + big * big * 1.7, i % 5 ? '#fff' : '#ffe9a8', op(0.45 + Math.round(r() * 5) / 10));
  }
  const twinkle = (x: number, y: number, s: number): string => at(x, y, P('M0-14Q1.5-1.5 14 0Q1.5 1.5 0 14Q-1.5 1.5-14 0Q-1.5-1.5 0-14Z', '#fff'), s);
  const crater = (x: number, y: number, w: number): string => E(x, y, w, w * 0.26, '#a3aecb') + E(x, y + w * 0.05, w * 0.88, w * 0.2, '#66719a');
  const far = wave(520, [[2, 20, 0.3], [5, 10, 1]]);
  const mid = wave(596, [[3, 16, 2], [7, 6, 1]]);
  return `<defs>${down(id('a'), [[0, '#10163a'], [0.4, '#27305f'], [0.7, '#4b5688'], [1, '#6b76a4']])}${round(id('n'), [[0, '#8f7fe0', 0.4], [1, '#8f7fe0', 0]])}${round(id('h'), [[0.6, '#9ed4ff', 0.55], [1, '#9ed4ff', 0]])}${round(id('e'), [[0, '#8fd8ff'], [0.6, '#4aa3e6'], [1, '#2a64b4']], 0.36, 0.34, 0.75)}${downAbs(id('m'), 380, 560, [[0, '#8793b8'], [1, '#626d97']])}${downAbs(id('b'), 500, 620, [[0, '#76819f'], [1, '#616c92']])}${downAbs(id('c'), 580, 768, [[0, '#8590ae'], [1, '#5d678c']])}<clipPath id="${id('k')}">${C(935, 190, 88, '#000')}</clipPath></defs>` +
    R(0, 0, BW, BH, 0, url(id('a'))) + E(340, 190, 330, 130, url(id('n'))) + E(640, 330, 380, 110, url(id('n'))) + stars +
    twinkle(130, 110, 1) + twinkle(540, 70, 0.8) + twinkle(700, 250, 0.7) + twinkle(1180, 90, 0.9) + twinkle(400, 300, 0.6) + twinkle(1100, 340, 0.6) +
    // The home planet
    C(935, 190, 134, url(id('h'))) + C(935, 190, 88, url(id('e'))) +
    G(P('M862 150C880 120 920 116 934 132C950 150 922 160 914 180C904 206 872 200 858 184ZM960 118C984 118 1010 140 1012 158C990 168 968 152 960 118ZM930 214C954 200 992 206 1002 226C996 256 968 274 946 268C940 250 920 232 930 214ZM868 226C884 222 896 236 892 252C878 250 868 240 868 226Z', '#6fc06d') +
      S('M856 172Q900 160 936 170M944 194Q980 184 1016 192M890 252Q930 240 962 252', '#fff', 8, op(0.65)) + P('M935 102A88 88 0 0 1 935 278A106 106 0 0 0 1000 190A106 106 0 0 0 935 102Z', '#132357', op(0.35)), `clip-path="${url(id('k'))}"`) +
    // A small planet with a ring
    at(215, 250, C(0, 0, 25, '#d6a765') + P('M-24-7Q0-1 24-8A25 25 0 0 0 18-17Q0-10-19-16ZM-22 11Q0 18 22 10L17 18Q0 24-16 19Z', '#b98549') + S('M-24 5C-52 16-46 22-20 16C10 9 48-6 44-12C42-16 34-14 24-10', '#efd9a8', 4), 1) +
    P('M0 560L60 470L104 500L168 408L236 486L290 452L380 560ZM470 560L560 440L604 474L668 396L744 480L786 456L870 560ZM960 560L1040 450L1090 486L1150 424L1240 520L1280 560Z', url(id('m'))) +
    P('M168 408L200 445L178 468L160 440L128 466ZM668 396L698 429L676 456L658 432L622 460ZM560 440L582 457L564 476L540 467ZM1150 424L1180 456L1156 474L1142 452L1112 465Z', '#aab5d2', op(0.8)) +
    P(ridge(far), url(id('b'))) + crater(180, 556, 46) + crater(520, 560, 34) + crater(820, 552, 52) + crater(1130, 562, 38) +
    P(ridge(mid), url(id('c'))) + crater(340, 640, 60) + crater(690, 634, 44) + crater(1010, 646, 66) + crater(80, 650, 40);
}

function moonNear(id: Id): string {
  const g = wave(624, [[2, 14, 0], [5, 8, 2]]);
  const crater = (x: number, y: number, w: number): string => E(x, y, w, w * 0.28, '#98a3c2') + E(x, y + w * 0.05, w * 0.87, w * 0.21, '#4c567c') + E(x + w * 0.05, y + w * 0.11, w * 0.62, w * 0.12, '#59638a');
  // The bears live in round houses with ears.
  const house = (x: number, s: number): string => at(x, g(x) + 14,
    C(-44, -78, 19, '#76819f') + C(44, -78, 19, '#626d8f') + C(-44, -77, 9, '#565f83') + C(44, -77, 9, '#4f587b') +
    P('M-74 0C-78-70-44-104 0-104C44-104 78-70 74 0Z', url(id('d'))) + P('M20-101C56-90 78-60 74 0H40C54-40 46-78 20-101Z', '#59638a') +
    S('M-71-26H71M-60-60H60', '#525c81', 3, op(0.7)) + P('M-20 0V-30A20 20 0 0 1 20-30V0Z', '#39426a') + P('M-14 0V-29A14 14 0 0 1 14-29V0Z', '#d9ac52') +
    C(-40, -44, 9, '#39426a') + C(-40, -44, 6, '#f0cb74') + C(40, -44, 9, '#39426a') + C(40, -44, 6, '#f0cb74'), s);
  const flag = (x: number, s: number): string => at(x, g(x) + 8, R(-3, -118, 6, 120, 3, '#8f9abb') + P('M3-114Q30-124 48-112Q62-104 78-110V-66Q60-58 44-68Q26-78 3-68Z', '#8c5a5f') + at(40, -90, paw('#d8c3b4'), 0.72), s);
  const rock = (x: number, w: number, h: number): string => { const y = g(x) + 14; return P(`M${n(x - w)} ${n(y)}L${n(x - w * 0.8)} ${n(y - h * 0.5)}L${n(x - w * 0.2)} ${n(y - h)}L${n(x + w * 0.4)} ${n(y - h * 0.82)}L${n(x + w * 0.9)} ${n(y - h * 0.36)}L${n(x + w)} ${n(y)}Z`, '#6b769a') + P(`M${n(x - w * 0.2)} ${n(y - h)}L${n(x + w * 0.4)} ${n(y - h * 0.82)}L${n(x + w * 0.9)} ${n(y - h * 0.36)}L${n(x + w)} ${n(y)}H${n(x + w * 0.2)}L${n(x + w * 0.1)} ${n(y - h * 0.5)}Z`, '#56608a'); };
  // An arch of stone
  const arch = (x: number): string => P(`M${x - 130} 670C${x - 126} 520 ${x - 92} 420 ${x} 410C${x + 86} 404 ${x + 128} 500 ${x + 138} 670H${x + 66}C${x + 62} 560 ${x + 44} 494 ${x} 494C${x - 44} 496 ${x - 62} 570 ${x - 60} 670Z`, url(id('d'))) +
    P(`M${x} 410C${x + 86} 404 ${x + 128} 500 ${x + 138} 670H${x + 100}C${x + 96} 540 ${x + 66} 440 ${x} 410Z`, '#566089') + E(x - 78, 520, 11, 15, '#59638a') + E(x - 50, 462, 9, 7, '#59638a') + E(x - 96, 590, 9, 12, '#59638a');
  return `<defs>${downAbs(id('g'), 610, 768, [[0, '#76819f'], [1, '#49527a']])}${down(id('d'), [[0, '#8a95b5'], [1, '#69749a']])}</defs>` +
    arch(890) + rock(60, 60, 130) + rock(120, 40, 74) + rock(1230, 46, 96) + rock(600, 50, 90) + house(330, 1.1) + house(465, 0.72) + flag(690, 1) + flag(1130, 0.8) +
    P(ridge((x) => g(x) - 5), '#a5b0cd') + P(ridge(g), url(id('g'))) + crater(210, 690, 54) + crater(560, 686, 62) + crater(800, 700, 40) + crater(1040, 688, 58) + crater(1210, 706, 34);
}

// ---------------------------------------------------------------- flowers

type Bloom = 'forest' | 'cave' | 'moon';
const BLOOM: Record<Bloom, { count: number; petal: string; full: [string, string, string]; empty: [string, string]; heart: string; halo?: string }> = {
  forest: { count: 6, petal: 'M0-8C-13-14-13-29 0-29C13-29 13-14 0-8Z', full: ['#ff86b8', '#ffc0dc', '#e4558f'], empty: ['#c9a9b0', '#a98b93'], heart: '#8a6a4c' },
  cave: { count: 5, petal: 'M0-7C-15-13-13-24 0-30C13-24 15-13 0-7Z', full: ['#48dfe0', '#b9fff5', '#2aa6c4'], empty: ['#6f7ab0', '#545d92'], heart: '#33305f', halo: '#7ffcf0' },
  moon: { count: 8, petal: 'M0-8C-10-14-9-29 0-29C9-29 10-14 0-8Z', full: ['#eef3ff', '#ffffff', '#a9b8de'], empty: ['#8e98b3', '#6f7a99'], heart: '#4d5674', halo: '#dfe9ff' },
};

function flowerFull(kind: Bloom): (id: Id) => string {
  const b = BLOOM[kind];
  return (id) => {
    const turns = Array.from({ length: b.count }, (_, i) => (i * 360) / b.count);
    return `<defs>${round(id('p'), [[0, b.full[2]], [0.45, b.full[2]], [0.75, b.full[0]], [1, b.full[1]]])}${round(id('h'), [[0, '#fff0a0'], [0.5, '#ffc52e'], [1, '#f39a12']], 0.4, 0.35, 0.7)}${b.halo ? round(id('g'), [[0.4, b.halo, 0.75], [1, b.halo, 0]]) : ''}</defs>` +
      (b.halo ? C(32, 32, 32, url(id('g'))) : '') +
      at(32, 32, turns.map((t) => G(P(b.petal, b.full[0], ink(2.6)) + P('M0-12C-6-16-6-25 0-26C2-22 2-16 0-12Z', b.full[1], op(0.85)), `transform="rotate(${t})"`)).join('') +
        C(0, 0, 11.5, url(id('h')), ink(2.6)) + P('M-4-7.5Q-8-5-7.5 0', 'none', 'stroke="#fff" stroke-width="3" stroke-linecap="round"') + C(3.5, 3, 1.5, '#d97b0a') + C(-1, 5, 1.3, '#d97b0a') + C(5, -2, 1.3, '#d97b0a')) +
      // A drop of honey hangs from the heart, so that a full flower is easy to see.
      P('M34 42C34 49 30.500 50.500 30.500 54A4.200 4.200 0 0 0 39 54C39 50.500 38 47 38 41Z', '#ffc52e', ink(2.2)) + C(33.6, 53.6, 1.3, '#fff');
  };
}
function flowerEmpty(kind: Bloom): () => string {
  const b = BLOOM[kind];
  // The petals hang down and have lost their color.
  const turns = Array.from({ length: b.count }, (_, i) => (i * 360) / b.count);
  return () => at(32, 34, turns.map((t) => {
    const droop = Math.sin((t * Math.PI) / 180) * 24;
    return G(P(b.petal, b.empty[0], ink(2.4)) + S('M0-12V-20', b.empty[1], 2.2), `transform="rotate(${n(t + droop)}) scale(.8 .74)"`);
  }).join('') + C(0, 0, 9.5, b.empty[1], ink(2.4)) + E(0, 1, 5.5, 5, b.heart));
}

// ---------------------------------------------------------------- things in the levels

/** A hive of straw rings. `rings` from the top to the bottom, each with half its width. */
function skep(x: number, y: number, ringH: number, rings: number[], fill: string, light: string, dark: string, line: number): string {
  return rings.map((hw, i) => {
    const ry = y + i * ringH;
    return R(x - hw, ry, hw * 2, ringH + 3, ringH / 2, fill, ink(line)) +
      P(`M${n(x + hw * 0.45)} ${n(ry + line / 2)}H${n(x + hw - ringH / 2)}a${n(ringH / 2 - 1)} ${n(ringH / 2)} 0 0 1 0 ${n(ringH)}H${n(x + hw * 0.3)}Q${n(x + hw * 0.6)} ${n(ry + ringH / 2)} ${n(x + hw * 0.45)} ${n(ry + line / 2)}Z`, dark) +
      S(`M${n(x - hw + ringH * 0.5)} ${n(ry + ringH * 0.36)}H${n(x + hw * 0.1)}`, light, ringH * 0.2);
  }).join('');
}

function exitDoor(open: boolean): (id: Id) => string {
  return (id) => {
    const straw = open ? ['#ffc63d', '#fff0a8', '#ee9f1f'] : ['#dba645', '#f0cf86', '#bb8030'];
    const rays = Array.from({ length: 10 }, (_, i) => `<path d="M0 0L-6-33L6-33Z" transform="rotate(${i * 36})" fill="#fff" opacity=".55"/>`).join('');
    return `<defs>${round(id('l'), [[0, '#ffffff'], [0.45, '#fff7b8'], [1, '#ffd23e']])}${round(id('g'), [[0.5, '#fff2a0', 0.8], [1, '#fff2a0', 0]])}</defs>` +
      skep(64, 3, 23, [22, 40, 52, 58, 60, 61], straw[0]!, straw[1]!, straw[2]!, 3) +
      (open
        ? C(64, 95, 57, url(id('g'))) + C(64, 95, 40, '#a7652b', ink()) + C(64, 95, 33, url(id('l')), ink(2.6)) + G(rays, 'transform="translate(64 95) rotate(12)"') + C(64, 95, 12, '#fff', op(0.9)) +
          // The door leaf stands open at the side.
          P('M101 62Q124 72 124 97Q124 122 101 130Q108 97 101 62Z', '#c98442', ink()) + S('M112 74Q116 97 112 120', '#96592a', 2.4) + C(108, 98, 3, '#ffd23e', ink(2)) +
          at(30, 44, P('M0-12Q1.500-1.500 12 0Q1.500 1.500 0 12Q-1.500 1.500-12 0Q-1.500-1.500 0-12Z', '#fff', ink(2)), 0.9) + at(94, 32, P('M0-12Q1.500-1.500 12 0Q1.500 1.500 0 12Q-1.500 1.500-12 0Q-1.500-1.500 0-12Z', '#fff', ink(2)), 0.65)
        : C(64, 95, 40, '#8a5a30', ink()) + C(64, 95, 33, '#b57840', ink(2.6)) + S('M45 69V121M64 62V128M83 69V121', '#7d4c26', 2.6) + S('M36 80H92M36 110H92', '#6e7488', 7) + S('M36 78.500H92M36 108.500H92', '#aab0c2', 2.4) +
          S('M57 92V87A7 7 0 0 1 71 87V92', INK, 7) + S('M57 92V87A7 7 0 0 1 71 87V92', '#c9cfdd', 3) + P(hex(64, 101, 13), '#ffc531', ink(2.6)) + C(64, 99, 3, INK) + S('M64 100V106', INK, 3)) +
      S('M3 142.500H125', INK, 3);
  };
}

function lamp(on: boolean): (id: Id) => string {
  return (id) => `<defs>${round(id('g'), [[0, '#fff3a0', 0.9], [0.45, '#ffdf6b', 0.45], [1, '#ffdf6b', 0]])}${round(id('l'), on ? [[0, '#ffffff'], [0.4, '#ffee8f'], [1, '#ffb31f']] : [[0, '#a9a3a0'], [1, '#7b7472']])}</defs>` +
    (on ? C(32, 32, 32, url(id('g'))) : '') +
    P('M14 94.500Q16 84 28 84H36Q48 84 50 94.500Z', '#8a5a30', ink()) + R(28.5, 52, 7, 34, 2, '#b57840', ink(2.6)) +
    S('M32 14V8', INK, 3) + C(32, 6.500, 3.500, '#ffc531', ink(2.4)) +
    P('M18 24H46L49 44Q48 54 32 54Q16 54 15 44Z', url(id('l')), ink()) + (on ? P('M32 28C39 36 38 46 32 47C26 46 25 38 32 28Z', '#ff8a1f') + P('M32 36C35 40 34 45 32 45.500C29 45 29 40 32 36Z', '#fff6c0') : P(hex(32, 38, 6.500), '#5f5957')) +
    S('M21 28L19.500 42', '#fff', 3, op(on ? 0.9 : 0.4)) + P('M13 24Q16 13 32 13Q48 13 51 24Z', on ? '#ffc531' : '#b08a4a', ink()) + (on ? S('M20 19.500Q24 16.500 32 16.500', '#fff0a8', 2.6) : '');
}

const THINGS: Record<string, Art> = {
  stem: art('stem', 16, 64, () => R(4.5, -4, 7, 72, 0, '#57b03c', ink(2.6)) + R(6, -4, 2, 72, 0, '#a5e06a') + P('M10 30Q15 20 15 12Q8 16 8 28ZM6 58Q1 48 1 40Q8 44 8 56Z', '#57b03c', ink(2))),
  box: art('box', 64, 64, () => R(1.5, 1.5, 61, 61, 6, '#d99a52', ink()) + S('M4 22H60M4 42H60', '#a86a30', 2.6) + R(3.5, 3.5, 57, 4, 2, '#f3c588') +
    P('M12 4L4 12L52 60L60 52Z', '#c07f3e', ink(2.4)) + R(3, 3, 10, 58, 3, '#c98744', ink(2.4)) + R(51, 3, 10, 58, 3, '#c98744', ink(2.4)) +
    P(hex(32, 32, 14), '#ffc531', ink(2.6)) + E(32, 34, 4.4, 6, INK) + S('M29.500 33H34.500M29.500 36.500H34.500', '#ffc531', 1.6) + E(26.5, 29.5, 4, 2.6, INK, 'transform="rotate(30 26.500 29.500)"') + E(37.5, 29.5, 4, 2.6, INK, 'transform="rotate(-30 37.500 29.500)"') + [8, 56].map((x) => C(x, 9, 1.8, INK) + C(x, 55, 1.8, INK)).join('')),
  door: art('door', 64, 64, (id) => `<defs><clipPath id="${id('c')}">${R(9, -4, 46, 72, 0, '#000')}</clipPath></defs>` + R(9, -4, 46, 72, 0, '#ffb92b') + G(P([[32, 0], [32, 64], [16, 32], [48, 32]].map(([x, y]) => hex(x!, y!, 13.6, 17.8)).join(''), '#e08a12') + P([[32, 0], [32, 64], [16, 32], [48, 32]].map(([x, y]) => hex(x!, y! + 2, 10.4, 13.6)).join(''), '#f7a520') +
    S('M25 -1V-5L31-9M25 63V59L31 55M41 31V27L47 23', '#fff0b0', 2.6), `clip-path="${url(id('c'))}"`) + R(4.5, -4, 9, 72, 0, '#c98744', ink()) + R(50.5, -4, 9, 72, 0, '#c98744', ink()) + R(6.5, -4, 2.6, 72, 0, '#efc083') + R(52.5, -4, 2.6, 72, 0, '#efc083')),
  gate: art('gate', 64, 64, () => [6, 24, 42].map((x) => R(x, -4, 17, 72, 0, '#b8793f', ink(2.6)) + R(x + 2, -4, 3, 72, 0, '#dfab70') + S(`M${x + 11} 8V18M${x + 8} 48V58`, '#8a5528', 2)).join('') +
    R(2.5, 25, 59, 14, 3, '#7d8396', ink(2.6)) + R(5, 27.5, 54, 3, 1, '#c3c9d8') + [14, 32, 50].map((x) => C(x, 33.5, 2.2, INK)).join('')),
  bossdoor: art('bossdoor', 64, 64, () => R(4.5, -4, 55, 72, 0, '#4b3550', ink()) + R(6, -4, 6, 72, 0, '#8a6a92') + R(52, -4, 6, 72, 0, '#332339') + S('M14.500 -4V68M49.500 -4V68', '#2c1d30', 2.4) + S('M16 0H48M16 64H48', '#2c1d30', 3) +
    at(32, 32, paw('#e2503c', ink(2.4)), 0.86) + [9, 55].map((x) => C(x, 16, 2.6, '#d9b45a', ink(1.6)) + C(x, 48, 2.6, '#d9b45a', ink(1.6))).join('')),
  button_up: art('button_up', 64, 64, () => P('M14 52V47C14 38 50 38 50 47V52Z', '#f2463c', ink()) + S('M20 46Q24 42.500 32 42.500', '#ffb3a4', 3.4) + P('M6 62.500L9 53Q10 50.500 13 50.500H51Q54 50.500 55 53L58 62.500Z', '#8a93a8', ink()) + S('M13 54.500H50', '#d5dbe8', 2.6)),
  button_down: art('button_down', 64, 64, () => P('M13 54V51C13 43.500 51 43.500 51 51V54Z', '#5fd04a', ink()) + S('M20 49.500Q25 47.300 33 47.300', '#d2ffc0', 2.6) + P('M6 62.500L9 54.500Q10 52.500 13 52.500H51Q54 52.500 55 54.500L58 62.500Z', '#8a93a8', ink()) + S('M13 56H50', '#d5dbe8', 2.4)),
  lever_off: art('lever_off', 64, 64, () => lever(-1)),
  lever_on: art('lever_on', 64, 64, () => lever(1)),
  bell: art('bell', 64, 64, () => R(5.5, 57, 53, 5.5, 2, '#a86a30', ink(2.6)) + S('M12 57V9Q12 5 16 5H48Q52 5 52 9V57', INK, 8) + S('M12 57V9Q12 5 16 5H48Q52 5 52 9V57', '#c98744', 3.4) + S('M32 8V13', INK, 4) +
    C(32, 45, 4.6, '#c97b1a', ink(2.6)) + P('M17 43Q21 38 21 29C21 18 26 13 32 13C38 13 43 18 43 29Q43 38 47 43Z', '#ffc531', ink()) + P('M38 18Q41 22 41 29Q41 37 44 41.500H36Q40 30 38 18Z', '#ec9a1b') + S('M26 21Q24.500 25 24.500 31', '#fff3c0', 3.4)),
  spikes: art('spikes', 64, 64, () => R(1.5, 54, 61, 8.5, 3, '#6d7488', ink()) + [[4, 30], [21, 20], [38, 30]].map(([x, y]) => P(`M${x} 56L${x! + 11} ${y}L${x! + 22} 56Z`, '#dfe5f0', ink()) + P(`M${x! + 11} ${y! + 4}L${x! + 20} 55H${x! + 13}Z`, '#9aa4bb')).join('') + S('M6 58.500H58', '#aeb6c8', 2.4)),
  platform: art('platform', 64, 28, () => R(-4, 1.5, 72, 25, 0, '#c98744', ink()) + R(-4, 3, 72, 4.5, 0, '#f3c588') + R(-4, 19, 72, 6, 0, '#a2652f') + S('M0 -2V30M64 -2V30', INK, 2) + P(hex(32, 14, 7.5), '#ffc531', ink(2.2)) + S('M10 13H20M44 13H54', '#8a5528', 2.2) + [5, 59].map((x) => C(x, 13.5, 2, INK)).join('')),
  checkpoint_off: art('checkpoint_off', 64, 96, lamp(false)),
  checkpoint_on: art('checkpoint_on', 64, 96, lamp(true)),
  exit_closed: art('exit_closed', 128, 144, exitDoor(false)),
  exit_open: art('exit_open', 128, 144, exitDoor(true)),
  log: art('log', 72, 36, () => P('M14 3.500H58A13 14.500 0 0 1 58 32.500H14Z', '#9a6238', ink()) + P('M14 23H69A13 14.500 0 0 1 58 32.500H14Z', '#7d4a28') + S('M28 10H46M34 17H60M26 25H44', '#c08a58', 2.6) + P('M40 4Q42-1 48 2Q50 5 46 6Z', '#69c93f', ink(2)) + E(14, 18, 11, 14.5, '#e9c08c', ink()) + E(14, 18, 6.2, 8.6, 'none', 'stroke="#b57840" stroke-width="2.200"') + E(14, 18, 2, 3, '#b57840')),
  blob: art('blob', 32, 32, () => P('M16 2C21 2 21 6 25 7C31 9 29 14 30 17C31 22 27 24 24 26C21 31 17 28 14 30C9 31 8 26 5 24C0 21 4 17 2.500 14C2 8 7 8 9 5C11 2 13 2 16 2Z', '#231a33', 'stroke="#7d5fb0" stroke-width="2.200"') + E(11, 11, 4, 3, '#8f78c4', 'transform="rotate(-35 11 11)"') + C(20, 20, 2.4, '#4a3a6b') + C(13, 21, 1.6, '#4a3a6b')),
  honeyblob: art('honeyblob', 32, 32, () => P('M17 2.500C27 3 30 11 29 18C28 26 22 30 15 29.500C8 29 5 24 2 25C4 20 2 17 3.500 12C5 6 10 2 17 2.500Z', '#ffb71f', ink(2.6)) + P('M27 12C28 22 20 27 10 26C16 30 27 27 28 18Z', '#e98d0e') + E(12, 10, 4.6, 3.2, '#fff6cf', 'transform="rotate(-35 12 10)"')),
  honeypuddle: art('honeypuddle', 110, 26, () => P('M4 24.500C-2 16 12 14 18 14C20 5 34 8 38 11C44 1 62 2 68 9C76 4 88 7 90 14C98 13 112 17 106 24.500Z', '#ffb71f', ink(2.6)) + P('M8 23C30 18 80 18 103 23Z', '#e98d0e') + S('M24 14Q30 11 34 14M50 9Q56 6 62 9', '#fff0b0', 3.4) + E(80, 13, 4, 2, '#fff0b0')),
  drop: art('drop', 16, 16, () => P('M8 1.500C11 6 13.500 8 13.500 10.500A5.500 4.500 0 0 1 2.500 10.500C2.500 8 5 6 8 1.500Z', '#e8303a', 'stroke="#8e1420" stroke-width="1.600" stroke-linejoin="round"') + C(6, 10, 1.5, '#ffb0b0')),
  spark: art('spark', 24, 24, () => P('M12 1L14.500 8.500L22 6L17 12L22 18L14.500 15.500L12 23L9.500 15.500L2 18L7 12L2 6L9.500 8.500Z', '#ffd83d', 'stroke="#e07b12" stroke-width="1.800" stroke-linejoin="round"') + C(12, 12, 3.4, '#fff')),
  zzz: art('zzz', 40, 40, () => [['M4 26H15L4 36H16', 4.4], ['M17 14H26L17 23H27', 3.8], ['M28 4H35L28 11H36', 3.2]].map(([d, w]) => S(d as string, INK, (w as number) + 3.4) + S(d as string, '#fff', w as number)).join('')),
  dust: art('dust', 32, 32, () => G(C(10, 19, 7.5, '#efe2cc') + C(21, 20, 8, '#efe2cc') + C(16, 12, 7.5, '#efe2cc'), 'stroke="#b39a78" stroke-width="3"') + C(10, 19, 7, '#efe2cc') + C(21, 20, 7.5, '#efe2cc') + C(16, 12, 7, '#fbf4e6') + C(8, 17, 3, '#fbf4e6') + P('M6 23Q16 29 27 23Q22 28 16 26Q10 28 6 23Z', '#d3bf9e')),
  warn: art('warn', 40, 48, () => P('M12 5Q20 1 28 5L25 28Q20 31 15 28Z', '#ffd83d', ink()) + P('M23 5Q26 5 27 6L24 27Q22 29 20 29Z', '#f39a12') + C(20, 39.5, 6, '#ffd83d', ink()) + C(18.4, 38, 1.8, '#fff') + S('M17 8L18 18', '#fff', 2.6)),
};

function lever(side: 1 | -1): string {
  const x = 32 + side * 17;
  return S(`M32 52L${x} 20`, INK, 9) + S(`M32 52L${x} 20`, '#c3c9d8', 4) + C(x, 17, 8.5, side > 0 ? '#5fd04a' : '#f2463c', ink()) + C(x - 2.500, 14.500, 2.6, '#fff', op(0.85)) +
    P('M8 62.500L12 53Q18 46 32 46Q46 46 52 53L56 62.500Z', '#a86a30', ink()) + S('M16 54Q22 49.500 32 49.500', '#e0ab6c', 2.6) + C(18, 57.500, 2.2, side < 0 ? '#ff8a7a' : '#5b3a20') + C(46, 57.500, 2.2, side > 0 ? '#a6ff8a' : '#5b3a20');
}

// ---------------------------------------------------------------- symbols for the HTML layer

const HEART = 'M32 57C10 41 4 30 4 20C4 10 11 5 18 5C25 5 30 9 32 15C34 9 39 5 46 5C53 5 60 10 60 20C60 30 54 41 32 57Z';
const heart = (id: Id, part: number): string =>
  `<defs><clipPath id="${id('c')}">${R(0, 0, 64 * part, 64, 0, '#000')}</clipPath></defs>` + P(HEART, '#6b5560') +
  (part > 0 ? G(P(HEART, '#f43b4e') + P('M32 57C54 41 60 30 60 20C60 14 57 9 53 7C58 26 44 42 26 52Z', '#c9203a') + E(17, 17, 6, 4.5, '#ffc4c8', 'transform="rotate(-35 17 17)"'), `clip-path="${url(id('c'))}"`) : '') +
  (part > 0 && part < 1 ? S('M32 15V57', INK, 2.4) : '') + P(HEART, 'none', ink(4));

const ARROW_UP = 'M32 4L50 24H40V40H24V24H14Z';
const wing = (m: string): string => P('M0 0C-16 3-24-10-21-24C-16-36 0-26 0 0Z', '#dff4ff', `${ink(3.4)} ${m}`);

const SYMBOLS: Record<string, Art> = {
  ui_heart_full: art('ui_heart_full', 64, 64, (id) => heart(id, 1)),
  ui_heart_half: art('ui_heart_half', 64, 64, (id) => heart(id, 0.5)),
  ui_heart_empty: art('ui_heart_empty', 64, 64, (id) => heart(id, 0)),
  ui_honey: art('ui_honey', 64, 64, (id) => `<defs>${down(id('h'), [[0, '#ffd84a'], [1, '#ffab1a']])}</defs>` + at(32, 60, pot(id('h'), 4), 0.88)),
  ui_flower: art('ui_flower', 64, 64, () => at(32, 32, [0, 60, 120, 180, 240, 300].map((t) => G(P('M0-6C-14-12-14-29 0-29C14-29 14-12 0-6Z', '#ff86b8', ink(3.4)), `transform="rotate(${t})"`)).join('') + C(0, 0, 11, '#ffc52e', ink(3.4)) + C(-3.5, -3.5, 2.6, '#fff4c0'))),
  ui_bear: art('ui_bear', 64, 64, () => at(32, 34, bearFace('#9a6238', '#6d4226', '#e3bd90', 3.8), 0.92)),
  ui_fly: art('ui_fly', 64, 64, () => at(25, 57, wing('')) + at(39, 57, wing('transform="scale(-1 1)"')) + S('M17 47Q11 41 10 34M47 47Q53 41 54 34', '#8cc8e8', 2.6) + at(32, 3, P('M0 0L15 17H7V50Q0 57-7 50V17H-15Z', '#ffc52e', ink(3.6)) + S('M-2.500 19V46', '#fff0b0', 3))),
  ui_jump: art('ui_jump', 64, 64, () => P(ARROW_UP, '#7fd94f', ink(3.8)) + S('M28 23V36', '#d8ffb8', 3.4) + S('M10 58Q32 44 54 58', INK, 9) + S('M10 58Q32 44 54 58', '#ffc52e', 3.6)),
  ui_sting: art('ui_sting', 64, 64, () => P('M45 13L48 24L60 18L54 29L62 34L53 38L58 50L47 44L43 55L39 44L28 48L33 36L27 25L39 26Z', '#ffd83d', ink(3)) + P('M45 25L52 34L45 42L37 34Z', '#fff') + at(6, 34, sting(40, 25, 3.8))),
  ui_shoot: art('ui_shoot', 64, 64, () => S('M7 17H23M5 32H14M7 47H23', INK, 7.5) + S('M7 17H23M5 32H14M7 47H23', '#fff', 3.4) + at(22, 32, sting(39, 28, 3.8))),
  ui_sticky: art('ui_sticky', 64, 64, () => P('M32 4C40 4 42 11 48 12C58 13 62 22 57 29C55 33 58 36 57 41C56 46 50 46 49 41C48 38 45 38 44 41V54C43 61 34 61 33 54V46C32 42 27 42 26 46V49C25 55 17 54 17 48V42C15 38 8 40 6 33C3 24 9 18 15 17C20 15 22 4 32 4Z', '#ffb71f', ink(3.8)) + E(21, 24, 6, 4, '#fff3c0', 'transform="rotate(-30 21 24)"') + C(33, 15, 3, '#fff3c0') + S('M38.500 47V53', '#fff3c0', 3)),
  ui_pause: art('ui_pause', 64, 64, () => [12, 36].map((x) => R(x, 9, 16, 46, 6, '#fff', ink(4)) + R(x + 9, 11.5, 4.5, 41, 2, '#e6d6bd')).join('')),
  ui_gear: art('ui_gear', 64, 64, () => {
    const teeth = [0, 45, 90, 135, 180, 225, 270, 315];
    const tooth = (extra: string): string => teeth.map((t) => `<rect x="-7" y="-28" width="14" height="18" rx="3.500" fill="#cdd4e2" ${extra} transform="rotate(${t})"/>`).join('');
    return at(32, 32, tooth(ink(7)) + C(0, 0, 19, '#cdd4e2', ink(7)) + tooth('') + C(0, 0, 19, '#cdd4e2') + P('M13-13A19 19 0 0 1-13 13A24 24 0 0 0 13-13Z', '#a3adc2') + C(0, 0, 8, '#fff6e0', ink(3.6)));
  }),
  ui_lock: art('ui_lock', 64, 64, () => S('M19 30V21A13 13 0 0 1 45 21V30', INK, 13) + S('M19 30V21A13 13 0 0 1 45 21V30', '#cdd4e2', 5.6) + R(9, 28, 46, 32, 8, '#ffc52e', ink(3.8)) + P('M46 30H49Q53 30 53 34V54Q53 58 49 58H20Q44 54 46 30Z', '#ec9a1b') + C(32, 41, 5, INK) + S('M32 42V50', INK, 5)),
  ui_rotate: art('ui_rotate', 64, 64, () => R(6, 26, 52, 34, 6, '#4a4f63', ink(3.6)) + R(12, 31, 40, 24, 2, '#8fd8ff') + P('M12 55V49Q22 40 32 48Q42 42 52 47V55Z', '#69c93f') + C(44, 37, 3.4, '#ffd83d') + S('M14 19A20 20 0 0 1 45 12', INK, 9) + S('M14 19A20 20 0 0 1 45 12', '#ffc52e', 4) + P('M42 2L57 13L41 20Z', '#ffc52e', ink(3))),
  ui_star: art('ui_star', 64, 64, () => P('M32 4L40.500 22L60 24.500L45.500 38L49.500 58L32 48L14.500 58L18.500 38L4 24.500L23.500 22Z', '#ffd83d', ink(4)) + P('M32 10L44 40L47 54L32 45Z', '#f7ab1c', op(0.75)) + S('M27 24L15 27', '#fff8d0', 3.6)),
};

// ---------------------------------------------------------------- the hero for the title, the icon, the story

const heroEye = (x: number, y: number, rx: number, ry: number, look: number): string =>
  E(x, y, rx, ry, '#fff', ink(5)) + E(x + look, y + 3, rx * 0.6, ry * 0.64, '#2a1a12') + E(x + look, y + ry * 0.36, rx * 0.36, ry * 0.24, '#8a5a30') + E(x + look - rx * 0.2, y - ry * 0.2, rx * 0.25, ry * 0.24, '#fff') + C(x + look + rx * 0.22, y + ry * 0.24, rx * 0.1, '#fff');

function logoBee(id: Id): string {
  const body = 'M58 208C54 150 104 116 160 118C222 120 262 156 258 204C254 252 206 276 150 272C96 268 62 250 58 208Z';
  return `<defs>${round(id('b'), [[0, '#ffe36b'], [0.6, '#ffc928'], [1, '#f79f14']], 0.45, 0.3, 0.8)}${round(id('f'), [[0, '#ffe98a'], [0.6, '#ffd03a'], [1, '#fbb01c']], 0.45, 0.35, 0.75)}${down(id('w'), [[0, '#ffffff'], [1, '#b9e4fb']])}<clipPath id="${id('c')}"><path d="${body}"/></clipPath></defs>` +
    // wings
    P('M150 134C96 122 34 74 52 34C72-4 142 34 162 126Z', url(id('w')), ink(6)) + S('M142 116C116 92 84 66 72 48M150 108C138 80 116 56 98 44', '#8cc8e8', 4) +
    P('M164 126C140 72 146 10 190 8C232 10 226 84 184 130Z', url(id('w')), ink(6)) + S('M176 112C172 80 176 44 186 28M184 108C194 84 202 60 200 42', '#8cc8e8', 4) +
    // stinger
    G(sting(74, 52, 6), 'transform="translate(78 222) rotate(160)"') +
    P(body, url(id('b'))) + G(P('M92 100C70 150 72 230 100 290L136 290C106 230 104 160 130 100ZM168 100C146 160 148 230 172 290L206 290C184 230 182 160 206 100Z', '#4a2a16') + P('M58 226C80 262 200 280 256 214L250 290H60Z', '#a34b0a', op(0.28)) + E(120, 146, 44, 11, '#fff', `${op(0.35)} transform="rotate(-18 120 146)"`), `clip-path="${url(id('c'))}"`) + P(body, 'none', ink(6)) +
    // legs
    S('M118 270Q112 290 96 296M168 272Q170 292 156 302', INK, 13) + E(92, 298, 13, 9, '#4a2a16', ink(3)) + E(151, 304, 13, 9, '#4a2a16', ink(3)) +
    // antennae
    S('M232 68Q222 34 200 34M268 62Q276 30 300 32', INK, 7) + C(197, 35, 10, '#ffb71f', ink(5)) + C(304, 33, 10, '#ffb71f', ink(5)) +
    // head
    P('M176 132C174 86 208 56 252 56C298 56 328 88 328 134C328 180 298 208 252 208C206 208 178 180 176 132Z', url(id('f')), ink(6)) + P('M190 176C222 208 300 200 325 146C322 184 294 205 252 205C224 205 202 194 190 176Z', '#e98d0e', op(0.45)) + E(218, 80, 22, 9, '#fff', `${op(0.55)} transform="rotate(-28 218 80)"`) +
    heroEye(236, 126, 23, 29, 5) + heroEye(290, 126, 21, 28, 4) + S('M212 90Q230 82 250 94M276 94Q292 82 308 90', INK, 8) +
    E(210, 162, 13, 9, '#ff8a6b', op(0.75)) + E(314, 160, 9, 9, '#ff8a6b', op(0.75)) + P('M236 166Q264 180 294 162Q290 194 264 195Q242 194 236 166Z', '#7a1f1a', ink(5)) + P('M250 188Q264 178 280 187Q272 193 264 193Q256 193 250 188Z', '#ff7d7d') +
    // front arm with a fist
    S('M232 226Q276 246 306 226', INK, 17) + S('M232 226Q276 246 306 226', '#4a2a16', 9) + P('M300 208C312 196 338 200 342 216C346 236 326 248 310 242C296 238 292 220 300 208Z', '#ffc928', ink(5.5)) + S('M322 212Q330 214 330 220M318 224Q327 225 327 231', INK, 4);
}

function icon(id: Id): string {
  let cells = '';
  for (let row = 0; row < 7; row++) for (let i = 0; i < 6; i++) cells += hex(i * 104 + (row % 2 ? 52 : 0), row * 90 - 10, 47);
  return `<defs>${down(id('a'), [[0, '#ffc02e'], [1, '#f5870f']])}${round(id('g'), [[0, '#fff3b0', 0.95], [0.6, '#ffe070', 0.55], [1, '#ffd24a', 0]])}${round(id('f'), [[0, '#fff09a'], [0.6, '#ffd83d'], [1, '#ffb81f']], 0.42, 0.34, 0.72)}${down(id('w'), [[0, '#ffffff'], [1, '#a9ddfa']])}<clipPath id="${id('c')}">${P('M256 128C362 128 420 200 420 292C420 392 350 446 256 446C162 446 92 392 92 292C92 200 150 128 256 128Z', '#000')}</clipPath></defs>` +
    R(0, 0, 512, 512, 0, url(id('a'))) + P(cells, '#ffd457', op(0.4)) + C(256, 270, 256, url(id('g'))) +
    P('M150 210C70 210 14 150 34 100C62 50 160 90 196 180Z', url(id('w')), ink(13)) + P('M362 210C442 210 498 150 478 100C450 50 352 90 316 180Z', url(id('w')), ink(13)) +
    S('M206 142Q196 74 150 58M306 142Q316 74 362 58', INK, 16) + C(146, 57, 21, '#ff9a1f', ink(11)) + C(366, 57, 21, '#ff9a1f', ink(11)) +
    P('M256 128C362 128 420 200 420 292C420 392 350 446 256 446C162 446 92 392 92 292C92 200 150 128 256 128Z', url(id('f'))) +
    G(P('M206 100H306Q300 172 256 176Q212 172 206 100Z', '#4a2a16') + P('M80 250Q124 262 128 306Q126 350 84 362ZM432 250Q388 262 384 306Q386 350 428 362Z', '#4a2a16') + P('M92 340C150 420 362 420 420 330V460H92Z', '#ee8a10', op(0.4)), `clip-path="${url(id('c'))}"`) +
    P('M256 128C362 128 420 200 420 292C420 392 350 446 256 446C162 446 92 392 92 292C92 200 150 128 256 128Z', 'none', ink(14)) +
    [[194, 1], [318, -1]].map(([x, d]) => E(x!, 272, 50, 62, '#fff', ink(11)) + E(x! + 9 * d!, 280, 32, 42, '#2a1a12') + E(x! + 9 * d!, 304, 18, 12, '#8a5a30') + E(x! + 9 * d! - 10, 262, 13, 15, '#fff') + C(x! + 9 * d! + 14, 294, 6, '#fff')).join('') +
    S('M140 200Q172 178 212 200M300 200Q340 178 372 200', INK, 15) + E(146, 352, 26, 17, '#ff8a6b', op(0.8)) + E(366, 352, 26, 17, '#ff8a6b', op(0.8)) +
    P('M194 356Q256 384 318 356Q312 418 256 420Q200 418 194 356Z', '#7a1f1a', ink(11)) + P('M222 402Q256 378 290 402Q276 414 256 414Q236 414 222 402Z', '#ff7d7d') + P('M206 362Q256 383 306 362L303 374Q256 392 209 374Z', '#fff');
}

function storyRocket(id: Id): string {
  return `<defs>${down(id('b'), [[0, '#f4f6fb'], [1, '#aeb8cd']])}${down(id('f'), [[0, '#fff3a0'], [0.4, '#ffb71f'], [1, '#f2463c']])}</defs>` +
    // flame
    P('M82 206C70 232 92 236 96 256C104 246 106 250 110 258C114 250 118 246 124 256C130 236 150 232 138 206Z', url(id('f')), ink(3.6)) + P('M98 206C94 224 106 228 110 242C114 228 126 224 122 206Z', '#fff8d0') +
    // fins
    P('M66 128C34 146 24 180 26 212Q46 194 76 194ZM154 128C186 146 196 180 194 212Q174 194 144 194Z', '#e2503c', ink(4)) + P('M154 128C186 146 196 180 194 212Q188 206 180 203C180 176 170 150 153 136Z', '#b03527') +
    // ears: this is the rocket of a bear
    C(74, 48, 17, '#9a6238', ink(4)) + C(146, 48, 17, '#9a6238', ink(4)) + C(74, 49, 8, '#6d4226') + C(146, 49, 8, '#6d4226') +
    P('M110 8C150 34 164 92 160 146Q158 178 146 200H74Q62 178 60 146C56 92 70 34 110 8Z', url(id('b')), ink(4)) + P('M110 8C150 34 164 92 160 146Q158 178 146 200H118C146 150 146 60 110 8Z', '#8d98b3', op(0.6)) +
    P('M110 8C128 20 142 40 150 64Q110 76 70 64C78 40 92 20 110 8Z', '#e2503c', ink(4)) + P('M116 14C130 26 142 44 148 62Q136 67 124 69C130 50 126 30 116 14Z', '#b03527') + S('M84 54Q90 38 102 27', '#ffb3a4', 5) +
    // window with a grumpy king
    C(110, 108, 34, '#ffc531', ink(4)) + C(110, 108, 26, '#4a5a90', ink(3.4)) + G(at(110, 116, bearFace('#7d4c2a', '#5a3520', '#d9b083', 3), 0.72) + P('M95 98L93 82L103 90L110 79L117 90L127 82L125 98Z', '#ffd83d', ink(2.6)), '') + S('M92 96Q96 88 104 85', '#fff', 4, op(0.75)) +
    at(110, 170, paw('#e2503c', ink(2.4)), 0.8) + R(70, 193, 80, 13, 5, '#6d7488', ink(4)) + S('M78 197H120', '#b7bfd1', 3) +
    S('M72 150V170', '#fff', 5);
}

function storyMoon(id: Id): string {
  const crater = (x: number, y: number, w: number, turn = 0): string => G(E(x, y, w, w * 0.8, '#f8fafd') + E(x + 2, y + 3, w * 0.88, w * 0.68, '#9ba7c0') + E(x + 4, y + 6, w * 0.66, w * 0.46, '#b0bacf'), `transform="rotate(${turn} ${x} ${y})"`);
  return `<defs>${round(id('g'), [[0.7, '#dfe9ff', 0.7], [1, '#dfe9ff', 0]])}${round(id('m'), [[0, '#ffffff'], [0.55, '#d9e0ed'], [1, '#98a4bf']], 0.36, 0.32, 0.8)}</defs>` + C(210, 214, 206, url(id('g'))) +
    // the ears of Bear Moon
    C(92, 98, 44, '#d5dcea', ink(5)) + C(328, 98, 44, '#bcc6d9', ink(5)) + C(94, 100, 22, '#98a4bf') + C(326, 100, 22, '#8793b0') +
    C(210, 220, 160, url(id('m')), ink(5)) + P('M322 106A160 160 0 0 1 110 344A188 188 0 0 0 322 106Z', '#7f8cab', op(0.38)) +
    crater(118, 176, 24, -14) + crater(300, 168, 20, 12) + crater(108, 290, 26) + crater(322, 288, 18) + crater(212, 108, 22) + crater(250, 350, 17) + crater(168, 340, 11) + C(258, 130, 6, '#a9b4ca') + C(160, 132, 5, '#a9b4ca') + C(340, 230, 7, '#8f9bb7') + C(78, 236, 6, '#a9b4ca') +
    // a sleepy bear face made of stone
    E(210, 262, 54, 42, '#eef2f9') + S('M136 214Q156 230 176 214M244 214Q264 230 284 214', '#4d5877', 8) + P('M190 240Q210 230 230 240Q224 260 210 262Q196 260 190 240Z', '#4d5877') + S('M210 262V272M184 274Q198 288 210 274Q222 288 236 274', '#4d5877', 7);
}

function storyHive(id: Id): string {
  const leaf = (x: number, y: number, t: number, s: number): string => at(x, y, P('M0 0C10-24 34-28 52-14C42 8 18 14 0 0Z', '#69c93f', ink(4)) + S('M6-2Q26-10 42-12', '#3e9a34', 3.4), s, t);
  return `<defs>${round(id('d'), [[0, '#fff7c4'], [0.5, '#ffd24a'], [1, '#c9701a']])}</defs>` +
    P('M14 58C6 52 8 44 18 42C90 30 160 36 236 32C310 28 356 40 396 34C410 32 418 42 408 50C360 66 310 58 240 64C160 70 90 62 30 72C22 72 16 66 14 58Z', '#8a5a30', ink(5)) + S('M34 54Q120 43 200 47M262 44Q330 44 388 44', '#c08a58', 4.5) +
    leaf(66, 38, -8, 0.95) + leaf(322, 36, 2, 0.95) + leaf(364, 60, 40, 0.9) + leaf(26, 66, 60, 0.9) +
    R(188, 48, 44, 34, 8, '#a86a30', ink(5)) +
    skep(210, 74, 41, [52, 98, 134, 158, 166, 158, 132, 88], '#ffc63d', '#fff0a8', '#ee9f1f', 5) +
    C(210, 262, 58, '#a7652b', ink(5)) + C(210, 262, 46, url(id('d')), ink(4)) + P('M172 236Q186 216 208 215', 'none', `stroke="#fff" stroke-width="6" stroke-linecap="round" ${op(0.8)}`) +
    [[106, 206], [314, 206]].map(([x, y]) => P(hex(x!, y!, 21), '#a7652b', ink(4)) + P(hex(x!, y!, 13), '#ffef9c')).join('') +
    // honey runs down
    P('M150 76Q210 62 270 76Q276 92 268 106Q260 116 254 104Q246 96 240 112V142Q232 156 224 142V112Q214 98 204 110Q198 124 188 114Q182 98 174 108V128Q165 140 158 126Q148 100 150 76Z', '#ff9f14', ink(4)) + S('M232 116V136M166 100V122M170 84Q200 76 226 80', '#ffe08a', 5) +
    P('M176 330Q210 322 244 330L252 344H168Z', '#a86a30', ink(4));
}

function storyPotEmpty(): string {
  // The pot lies on its side and only one drop is left.
  return E(82, 141, 72, 8, '#3b2314', op(0.18)) +
    P('M64 32C24 20 6 56 8 86C10 122 38 142 68 134L116 122V46Z', '#d9793a', ink(4)) + P('M14 104C24 132 46 140 68 134L116 122V104C80 122 40 124 14 104Z', '#b85c26') + S('M28 58Q38 42 56 44', '#ffbd8a', 6) +
    P('M106 36C126 30 140 54 140 84C140 114 128 136 108 130C96 126 92 108 92 82C92 58 96 40 106 36Z', '#f0954e', ink(4)) + E(118, 83, 15, 36, '#4f2712', ink(3.6)) + P('M107 100Q114 92 122 103Q128 108 131 98Q128 118 118 119Q110 118 107 100Z', '#7a4320') +
    // a small spider web in the opening
    S('M118 48L118 118M105 66L131 102M131 64L105 100M110 62Q118 68 126 62M107 76Q118 84 129 76', '#e9dcc8', 1.6, op(0.75)) +
    P('M112 126C112 133 106 134 106 140A6.500 6.500 0 0 0 119 140C119 134 118 131 118 125Z', '#ffb71f', ink(3)) + C(110.500, 139, 1.8, '#fff') +
    R(26, 72, 46, 32, 5, '#fff0d0', ink(3.4)) + P(hex(49, 88, 9), '#ffc531', ink(2.6)) + S('M40 97L58 79', '#e2503c', 3.6);
}

// ---------------------------------------------------------------- the list

const BACKGROUNDS: Record<Place, [(id: Id) => string, (id: Id) => string]> = {
  hive: [hiveFar, hiveNear], forest: [forestFar, forestNear], cave: [caveFar, caveNear], moon: [moonFar, moonNear],
};

export const WORLD: Record<string, Art> = { ...THINGS, ...SYMBOLS };

for (const p of PLACES) {
  WORLD[`tile_${p}_top`] = art(`tile_${p}_top`, 64, 64, () => GROUND[p] + crust(p));
  WORLD[`tile_${p}_in`] = art(`tile_${p}_in`, 64, 64, () => GROUND[p]);
  WORLD[`thin_${p}`] = art(`thin_${p}`, 64, 24, () => THIN[p]);
  WORLD[`bg_${p}_far`] = art(`bg_${p}_far`, BW, BH, BACKGROUNDS[p][0]);
  WORLD[`bg_${p}_near`] = art(`bg_${p}_near`, BW, BH, BACKGROUNDS[p][1]);
}
for (const b of ['forest', 'cave', 'moon'] as const) {
  WORLD[`flower_full_${b}`] = art(`flower_full_${b}`, 64, 64, flowerFull(b));
  WORLD[`flower_empty_${b}`] = art(`flower_empty_${b}`, 64, 64, flowerEmpty(b));
}
WORLD.logo_bee = art('logo_bee', 360, 320, logoBee);
WORLD.icon = art('icon', 512, 512, icon);
WORLD.story_rocket = art('story_rocket', 220, 260, storyRocket);
WORLD.story_moon = art('story_moon', 420, 420, storyMoon);
WORLD.story_hive = art('story_hive', 420, 420, storyHive);
WORLD.story_pot_empty = art('story_pot_empty', 160, 150, storyPotEmpty);
