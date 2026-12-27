/**
 * All characters as SVG text. Every character looks to the right, and its lowest point touches the bottom edge.
 * The bears, the bear-bats, and the bosses share one head, one kind of limb, and one kind of paw,
 * so that all poses of one character match.
 */
import type { Art } from './types';

const INK = '#3b2314';
const IVORY = '#fff3d6';
const HONEY = '#f9b021';

type Pt = readonly [x: number, y: number];
/** A joint of an arm or a leg: position and radius. */
type Joint = readonly [x: number, y: number, r: number];
/** The light colour is at the top, the dark colour at the bottom. */
type Tone = readonly [light: string, dark: string];

const n = (v: number): string => String(Math.round(v * 100) / 100);
const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Collects the gradients and clip paths of one picture. All ids start with the art key. */
class Pen {
  private defs = '';
  private count = 0;
  private readonly tones = new Map<string, string>();

  private readonly key: string;
  private readonly w: number;
  private readonly h: number;
  /** Width of the outline. */
  sw: number;

  constructor(key: string, w: number, h: number, sw = 3) {
    this.key = key;
    this.w = w;
    this.h = h;
    this.sw = sw;
  }

  tone(t: Tone): string {
    const name = t.join();
    let id = this.tones.get(name);
    if (!id) {
      id = `${this.key}_g${this.count++}`;
      this.tones.set(name, id);
      this.defs +=
        `<linearGradient id="${id}" x1="0.35" y1="0" x2="0.6" y2="1"><stop offset="0.25" stop-color="${t[0]}"/>` +
        `<stop offset="0.95" stop-color="${t[1]}"/></linearGradient>`;
    }
    return `url(#${id})`;
  }

  /** Shows the content only inside the path. */
  clip(d: string, content: string): string {
    const id = `${this.key}_c${this.count++}`;
    this.defs += `<clipPath id="${id}"><path d="${d}"/></clipPath>`;
    return `<g clip-path="url(#${id})">${content}</g>`;
  }

  /** A shape with an outline. */
  shape(d: string, fill: string | Tone, k = 1): string {
    const f = typeof fill === 'string' ? fill : this.tone(fill);
    return `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${n(this.sw * k)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  /** Overlapping parts that get one common outline. */
  union(d: string, fill: string | Tone): string {
    const f = typeof fill === 'string' ? fill : this.tone(fill);
    return (
      `<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${n(this.sw * 2)}" stroke-linejoin="round"/>` +
      `<path d="${d}" fill="${f}"/>`
    );
  }

  line(d: string, color: string, width: number): string {
    return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linejoin="round" stroke-linecap="round"/>`;
  }

  /** Draws in a moved, turned, and scaled group. The outline keeps its real width. */
  at(x: number, y: number, rot: number, s: number, draw: () => string, flip = false): string {
    const old = this.sw;
    this.sw = old / s;
    const body = draw();
    this.sw = old;
    const scale = flip ? `scale(${n(-s)} ${n(s)})` : `scale(${n(s)})`;
    return `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(rot)}) ${scale}">${body}</g>`;
  }

  art(body: string): Art {
    const { w, h } = this;
    const defs = this.defs ? `<defs>${this.defs}</defs>` : '';
    return {
      w,
      h,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${defs}${body}</svg>`,
    };
  }
}

const flat = (d: string, fill: string, opacity = 1): string =>
  `<path d="${d}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

const oval = (cx: number, cy: number, rx: number, ry = rx): string =>
  `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx - rx)} ${n(cy)}Z`;

const poly = (pts: readonly Pt[]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;

/** An arm or a leg that gets thinner from joint to joint. */
function limb(joints: readonly Joint[]): string {
  let d = joints.map(([x, y, r]) => oval(x, y, r)).join('');
  for (let i = 1; i < joints.length; i++) {
    const [ax, ay, ar] = joints[i - 1];
    const [bx, by, br] = joints[i];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const px = -(by - ay) / len;
    const py = (bx - ax) / len;
    // This order turns the same way as the ovals, so that overlapping parts never cut holes.
    d += poly([
      [ax - px * ar, ay - py * ar],
      [bx - px * br, by - py * br],
      [bx + px * br, by + py * br],
      [ax + px * ar, ay + py * ar],
    ]);
  }
  return d;
}

function claw(pen: Pen, x: number, y: number, deg: number, len: number, width: number, k = 0.75): string {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  const at = (u: number, v: number): string => `${n(x + u * c - v * s)} ${n(y + u * s + v * c)}`;
  return pen.shape(
    `M${at(0, -width / 2)}Q${at(len * 0.7, -width / 2)} ${at(len, width * 0.45)}Q${at(len * 0.5, width * 0.6)} ${at(0, width / 2)}Z`,
    IVORY,
    k,
  );
}

/** A front paw. The claws point to `deg`. */
function paw(pen: Pen, x: number, y: number, deg: number, r: number, fur: Tone, long = 0.9): string {
  const small = r < 12;
  const claws = (small ? [-42, 0, 42] : [-48, -16, 16, 48])
    .map((a) => {
      const cx = x + Math.cos(rad(deg + a)) * r * 0.75;
      const cy = y + Math.sin(rad(deg + a)) * r * 0.75;
      return claw(pen, cx, cy, deg + a * 0.6, r * (0.25 + long), r * (small ? 0.62 : 0.46), small ? 0.6 : 0.75);
    })
    .join('');
  return claws + pen.shape(oval(x, y, r), fur);
}

/** A foot that stands on the line y. x is the heel side of its middle. */
function foot(pen: Pen, x: number, y: number, len: number, fur: Tone, rot = 0): string {
  const h = len * 0.46;
  return pen.at(x, y, rot, 1, () => {
    const claws = [0.36, 0.5, 0.62].map((u, i) => claw(pen, len * u, -h * (0.5 - i * 0.12), 24, len * 0.24, len * 0.15)).join('');
    const d =
      `M${n(-len * 0.42)} 0C${n(-len * 0.56)} ${n(-h * 1.1)} ${n(len * 0.05)} ${n(-h * 1.3)} ${n(len * 0.3)} ${n(-h * 0.92)}` +
      `C${n(len * 0.62)} ${n(-h * 0.8)} ${n(len * 0.66)} 0 ${n(len * 0.5)} 0Z`;
    return claws + pen.shape(d, fur) + pen.line(`M${n(len * 0.3)} ${n(-h * 0.32)}V-1M${n(len * 0.12)} ${n(-h * 0.32)}V-1`, INK, pen.sw * 0.6);
  });
}

/** Honey on the floor, with a shine. */
function puddle(pen: Pen, x: number, y: number, w: number, h: number): string {
  const l = x - w / 2;
  const d =
    `M${n(l + 4)} ${n(y)}C${n(l - 5)} ${n(y - h * 0.5)} ${n(l + w * 0.06)} ${n(y - h * 0.9)} ${n(l + w * 0.18)} ${n(y - h * 0.7)}` +
    `C${n(l + w * 0.3)} ${n(y - h * 1.3)} ${n(l + w * 0.46)} ${n(y - h * 1.1)} ${n(l + w * 0.54)} ${n(y - h * 0.75)}` +
    `C${n(l + w * 0.66)} ${n(y - h * 1.25)} ${n(l + w * 0.82)} ${n(y - h * 1.1)} ${n(l + w * 0.86)} ${n(y - h * 0.6)}` +
    `C${n(l + w * 1.02)} ${n(y - h * 0.7)} ${n(l + w * 1.04)} ${n(y - h * 0.2)} ${n(l + w - 4)} ${n(y)}Z`;
  return (
    pen.shape(d, ['#ffd257', '#ee9414']) +
    pen.line(`M${n(l + w * 0.24)} ${n(y - h * 0.68)}q${n(w * 0.06)} ${n(-h * 0.22)} ${n(w * 0.13)} ${n(-h * 0.06)}`, '#fff3b8', pen.sw * 0.9)
  );
}

function star(x: number, y: number, r: number): string {
  return poly(Array.from({ length: 10 }, (_, i): Pt => {
    const q = i % 2 ? r * 0.45 : r;
    return [x + q * Math.sin((i * Math.PI) / 5), y - q * Math.cos((i * Math.PI) / 5)];
  }));
}

const stars = (pen: Pen, list: readonly Joint[]): string => list.map(([x, y, r]) => pen.shape(star(x, y, r), '#ffe04a', 0.75)).join('');

// ---------------------------------------------------------------- bear heads

type Eyes = 'look' | 'down' | 'up' | 'wide' | 'sleep' | 'happy' | 'cross';
type Mouth = 'grin' | 'grr' | 'roar' | 'sad' | 'lick' | 'sleep';

interface Fur {
  coat: Tone;
  /** Arms and legs on the far side. */
  far: Tone;
  belly: string;
  muzzle: Tone;
  tips: string;
  inner: string;
  brow: string;
  eye: string;
}

interface Face {
  fur: Fur;
  eyes: Eyes;
  mouth: Mouth;
  /** Bosses have heavy brows, coloured eyes, and long fangs. */
  mean?: boolean;
  ears?: 'round' | 'bat' | 'torn';
  scar?: boolean;
  crown?: boolean;
  helmet?: boolean;
}

function eye(pen: Pen, x: number, y: number, rx: number, ry: number, mode: Eyes, color: string, mean: boolean): string {
  const w = pen.sw * 0.95;
  if (mode === 'sleep') return pen.line(`M${n(x - rx)} ${n(y)}Q${n(x)} ${n(y + ry * 0.9)} ${n(x + rx)} ${n(y)}`, INK, w);
  if (mode === 'happy') return pen.line(`M${n(x - rx)} ${n(y + 2)}Q${n(x)} ${n(y - ry)} ${n(x + rx)} ${n(y + 2)}`, INK, w * 1.1);
  if (mode === 'cross') {
    const a = rx * (mean ? 0.6 : 0.8);
    // On the dark fur of a boss, the cross needs a bright eye behind it.
    return (mean ? pen.shape(oval(x, y, rx, ry * 1.1), '#ffffff', 0.75) : '') + pen.line(`M${n(x - a)} ${n(y - a)}L${n(x + a)} ${n(y + a)}M${n(x + a)} ${n(y - a)}L${n(x - a)} ${n(y + a)}`, INK, w * 1.25);
  }
  const dx = mode === 'wide' ? 0 : mode === 'down' ? 0.28 : 0.34;
  const dy = mode === 'down' ? 0.42 : mode === 'up' ? -0.32 : mode === 'wide' ? 0 : 0.08;
  const r = rx * (mode === 'wide' ? 0.34 : mean ? 0.4 : 0.55);
  const px = x + rx * dx;
  const py = y + ry * dy;
  return (
    pen.shape(oval(x, y, rx, ry), color, 0.75) +
    flat(oval(px, py, r, r * (mean ? 1.35 : 1.15)), '#22120a') +
    flat(oval(px + r * 0.35, py - r * 0.5, r * 0.38), '#ffffff')
  );
}

function crownShape(pen: Pen, x: number, y: number, s: number, rot = 0): string {
  return pen.at(x, y, rot, s, () =>
    pen.shape('M-13 0L-16 -15L-8 -8L0 -19L8 -8L16 -15L13 0Q0 4 -13 0Z', ['#ffe768', '#f2a516']) +
    pen.line('M-11 -3.4Q0 0 11 -3.4', '#c9760c', 1.6) +
    [[-16, -16], [0, -20], [16, -16]].map(([a, b]) => pen.shape(oval(a, b, 2.4), '#fff0a0', 0.7)).join('') +
    flat(oval(0, -7, 2.8, 3.4), '#e8283c') + flat(oval(-0.8, -8, 0.9), '#ffc2c8') +
    flat(oval(-8.4, -5.2, 1.7), '#37a6e8') + flat(oval(8.4, -5.2, 1.7), '#37a6e8'));
}

/** The head, drawn around its middle. It is about 58 units wide and 58 units high. */
function head(pen: Pen, o: Face): string {
  const { fur } = o;
  const mean = o.mean ?? false;
  const w = pen.sw;
  let s = '';

  if (o.ears === 'bat') {
    // Extra big round bear ears.
    s += pen.shape('M8 -18C4 -30 10 -39 19 -38.5C29 -38 31 -26 23 -14Z', fur.far) + flat('M13 -20C10.5 -28 14 -34 19 -33.6C25 -33 26 -26 20.5 -17Z', fur.inner);
    s += pen.shape('M-25 -9C-35 -22 -32 -37 -20 -38.5C-8 -39.5 -2 -30 -4 -19Z', fur.coat) + flat('M-20.5 -13C-28 -23 -26 -33 -19 -33.6C-11.5 -34 -7.5 -28 -9 -20Z', fur.inner);
  } else {
    s += pen.shape(oval(16, -22, 8), fur.far) + flat(oval(16.5, -22, 4.2), fur.inner);
    s += o.ears === 'torn'
      ? pen.shape('M-24 -15C-28 -26 -20 -34 -14 -32L-13 -26L-8 -31C-3 -28 -3 -20 -7 -15Z', fur.coat) + flat('M-20 -18C-21 -24 -18 -28 -16 -28L-13 -22L-10 -26C-8 -22 -9 -18 -11 -17Z', fur.inner)
      : pen.shape(oval(-15, -21.5, 9.5), fur.coat) + flat(oval(-14.6, -21, 5.2), fur.inner);
  }

  const skull = mean
    ? 'M-25 -4C-26 -20 -12 -27 3 -27C18 -27 28 -18 29 -5C30 10 24 22 8 25L4 31L-2 26L-8 31L-12 24L-20 27L-20 19L-29 19L-25 11L-34 7L-26 3Z'
    : 'M-25 -4C-25 -20 -12 -27 3 -27C18 -27 27 -18 28 -5C29 11 21 23 5 24C0 28 -5 28 -9 24L-16 26L-17 19L-25 19L-23 11L-30 8L-25 3Z';
  s += pen.shape(skull, fur.coat);
  s += pen.line('M-1 -23L1 -18M6 -23.5L6 -18.5M-20 4L-16 6M-18 12L-14 12', fur.tips, w * 0.8);

  // The open mouth lies under the muzzle.
  const open = o.mouth === 'roar';
  if (open) {
    s += pen.shape('M0 12C-1 27 7 34 17 33C27 32 32 24 31 11Z', fur.muzzle);
    s += pen.shape('M4 13C4 24 9 29 17 28.5C25 28 28.5 21 28.5 12Z', '#7a1420', 0.7) + flat('M8 23C12 18.5 21 18 25 22.5C22 28 12 29 8 23Z', '#f0707c');
    const f = mean ? 7.5 : 4.5;
    s += [[7.5, 27, 1], [24.5, 26.5, 1]].map(([x, y]) => pen.shape(`M${x - 2.4} ${y - 1}L${x} ${n(y - f)}L${x + 2.4} ${y - 1}Z`, IVORY, 0.45)).join('');
  }

  const snout = mean ? 'M-2 11C-3 2 6 -2 16 -2C28 -3 36 3 35 10C34 18 25 20 16 19.5C6 20 -1 18 -2 11Z' : oval(16, 9.5, 16, 10.5);
  const lip = open ? (mean ? 'M-2 11C-3 2 6 -2 16 -2C28 -3 36 3 35 9C34 16 25 15 17 13.5C9 16 -1 17 -2 11Z' : 'M0 9.5C0 2 7 -1 16 -1C26 -1 32 3 32 9C32 15 24 15 17 13.5C9 16 0 15 0 9.5Z') : snout;
  s += pen.shape(lip, fur.muzzle);
  if (open) {
    const f = mean ? 9.5 : 5.5;
    s += [8, 26.5].map((x) => pen.shape(`M${x - 2.8} 13.6L${x + 0.3} ${n(13.6 + f)}L${x + 3} 13.6Z`, IVORY, 0.5)).join('');
    s += [14, 20].map((x) => pen.shape(`M${x - 2.4} 13.2L${x} 17.4L${x + 2.4} 13.2Z`, IVORY, 0.4)).join('');
  } else if (o.mouth === 'grr') {
    s += pen.shape('M3 10.5Q17 14 31 8.5Q32 16 27 17Q16 19.5 6 17Q2 15 3 10.5Z', IVORY, 0.65);
    s += pen.line('M10 12.4V17.6M16 12.6V18.2M22 12V17.6M27 10.6V16.4M4 14.4Q17 17.4 30 13', INK, w * 0.4);
    if (mean) s += [7, 27].map((x) => pen.shape(`M${x - 2.8} 16.6L${x} 6.4L${x + 2.8} 16.4Z`, IVORY, 0.5)).join('');
  } else if (o.mouth === 'grin') {
    s += pen.line('M24 6V10Q17 17.5 5 11.5', INK, w * 0.75) + pen.shape('M8.6 13.6L11 18.6L13.6 14Z', IVORY, 0.45);
  } else if (o.mouth === 'sad') {
    s += pen.line('M24 6V10M8 17Q15 9.5 25 14.5', INK, w * 0.75);
  } else if (o.mouth === 'sleep') {
    s += pen.line('M24 6V10Q18 14 9 12', INK, w * 0.7) + pen.shape(oval(14.5, 14.6, 2.6, 2.2), '#7a1420', 0.5);
  } else {
    s += pen.shape('M8 12Q18 16.5 27 11Q27 20 18 20Q9 20 8 12Z', '#7a1420', 0.6);
    s += pen.shape('M13 15Q13 31 20 32Q27 31 25.5 14Q19 17 13 15Z', '#f57a88', 0.65) + pen.line('M19.4 18V26', '#c9485c', w * 0.5);
  }
  s += pen.shape(mean ? 'M19 -1C20 -5 34 -5 35 0C35 5 30 6.5 27 6.5C23 6.5 18 3 19 -1Z' : 'M17.5 1C18 -3 31 -3 31.5 1C31.5 5 27.5 7 24.5 7C21 7 17 4.5 17.5 1Z', '#2b1710', 0.5);
  s += flat(oval(mean ? 25 : 23, mean ? -1.6 : 0, 2.4, 1.2), '#a98d80');

  const y = mean ? -7 : -8;
  s += eye(pen, 1, y, mean ? 7.4 : 7.6, mean ? 6.8 : 8.6, o.eyes, fur.eye, mean) + eye(pen, 18, y - 0.6, mean ? 5.8 : 5.8, mean ? 6 : 7.4, o.eyes, fur.eye, mean);
  const tense = o.eyes === 'look' || o.eyes === 'down' || o.eyes === 'up';
  if (mean) {
    s += tense
      ? pen.shape('M-13 -19L-9 -23L11 -10L10 -5Q0 -10 -13 -19Z', fur.brow, 0.6) + pen.shape('M29 -18L26 -22L12 -10L13 -5Q22 -9 29 -18Z', fur.brow, 0.6)
      : pen.shape('M-10 -13L-8 -19L6 -23L8 -18.6Z', fur.brow, 0.6) + pen.shape('M12 -18L14 -22.4L26 -17L25 -12.6Z', fur.brow, 0.6);
  } else if (tense) {
    s += pen.line('M-9 -18.5L6 -14.5M24.5 -17.5L14 -14', fur.brow, w * 1.35);
  } else if (o.eyes !== 'sleep') {
    s += pen.line('M-8 -18Q-2 -22 5 -20M14 -19.5Q19 -21.5 24 -17.5', fur.brow, w * 1.2);
  }
  if (o.scar) s += pen.line('M-9 -20L5 9', '#7d3324', w * 1.5) + pen.line('M-9 -20L5 9M-11 -13L-4 -16M-1.6 5L5.4 2', '#f2a58e', w * 0.75);
  if (o.crown) s += crownShape(pen, 0, -22, 1.04, -4);
  if (o.helmet) {
    s += flat(oval(3, 0, 39), '#bfe9ff', 0.12) + pen.line(oval(3, 0, 39), INK, w) + pen.line(oval(3, 0, 37.2), '#eaf8ff', w * 0.7);
    s += pen.line('M-27 -13C-23 -24 -14 -31 -4 -33', '#ffffff', w * 1.6) + pen.line('M37 14C35 21 31 26 27 28.5', '#ffffff', w);
  }
  return s;
}

// ---------------------------------------------------------------- bears

const GRIZZLY: Fur = {
  coat: ['#b8733a', '#8a4c22'], far: ['#8a5128', '#6d3a18'], belly: '#d79a5c', muzzle: ['#f3cf9d', '#dba566'],
  tips: '#e3ab6c', inner: '#e59a7c', brow: '#4d2a12', eye: '#ffffff',
};

interface BodyPose {
  /** Middle of the body, turn in degrees, width and height as factors. */
  body: readonly [x: number, y: number, rot: number, sx: number, sy: number];
  head: readonly [x: number, y: number, rot: number];
  /** Shoulder, elbow, hand. The number after it is the direction of the claws. */
  farArm: readonly Joint[];
  farPaw: number;
  nearArm: readonly Joint[];
  nearPaw: number;
  /** Hip, knee. The foot is separate. */
  farLeg: readonly Joint[];
  farFoot: readonly [x: number, y: number, rot: number];
  nearLeg: readonly Joint[];
  nearFoot: readonly [x: number, y: number, rot: number];
  eyes: Eyes;
  mouth: Mouth;
}

const BEAR_BODY =
  'M-8 -32C-20 -36 -33 -28 -32 -14L-37 -8L-32 -3L-36 5L-31 9C-31 24 -20 32 0 32C20 32 29 22 29 6C29 -10 25 -21 16 -28C8 -33 0 -33 -8 -32Z';
const BEAR_BELLY = 'M8 -20C24 -20 32 -8 31 8C30 26 16 32 4 31L4 26L-3 27L-3 20L-10 19L-7 12L-13 6L-7 1L-11 -6L-4 -9L-3 -16L3 -15Z';

function bearPicture(key: string, pose: BodyPose, front: (pen: Pen) => string = () => '', behind: (pen: Pen) => string = () => ''): Art {
  const pen = new Pen(key, 112, 112);
  const f = GRIZZLY;
  const [bx, by, brot, sx, sy] = pose.body;
  const hand = (arm: readonly Joint[], deg: number, tone: Tone): string => {
    const [x, y, r] = arm[arm.length - 1];
    return paw(pen, x, y, deg, r + 1, tone, 0.8);
  };
  const s =
    behind(pen) +
    pen.union(limb(pose.farArm), f.far) + hand(pose.farArm, pose.farPaw, f.far) +
    pen.union(limb(pose.farLeg), f.far) + foot(pen, pose.farFoot[0], pose.farFoot[1], 27, f.far, pose.farFoot[2]) +
    `<g transform="translate(${bx} ${by}) rotate(${brot}) scale(${sx} ${sy})">` +
    pen.shape(oval(-31, 20, 6), f.coat) + pen.shape(BEAR_BODY, f.coat) + pen.clip(BEAR_BODY, flat(BEAR_BELLY, f.belly)) +
    pen.line('M-22 -20L-17 -17M-26 -10L-21 -8M-14 -26L-10 -22', f.tips, 2.2) + pen.line(BEAR_BODY, INK, 3) + '</g>' +
    pen.union(limb(pose.nearLeg), f.coat) + foot(pen, pose.nearFoot[0], pose.nearFoot[1], 30, f.coat, pose.nearFoot[2]) +
    pen.at(pose.head[0], pose.head[1], pose.head[2], 0.98, () => head(pen, { fur: f, eyes: pose.eyes, mouth: pose.mouth })) +
    pen.union(limb(pose.nearArm), f.coat) + hand(pose.nearArm, pose.nearPaw, f.coat);
  return pen.art(s + front(pen));
}

const BEAR_G = 110.5;

const BEAR_WALK1: BodyPose = {
  body: [48, 73, 4, 1, 0.98], head: [66, 36, 0],
  farArm: [[68, 62, 8], [84, 72, 7.5], [94, 64, 7]], farPaw: -20,
  nearArm: [[37, 62, 10], [24, 74, 9], [18, 86, 8]], nearPaw: 95,
  farLeg: [[62, 92, 10], [72, 99, 9]], farFoot: [76, 108, -14],
  nearLeg: [[38, 94, 12], [32, 101, 10]], nearFoot: [31, BEAR_G, 0],
  eyes: 'look', mouth: 'grr',
};

function sirenPicture(pen: Pen): string {
  // A red hand siren with a horn and a crank. The waves show the noise.
  return (
    pen.shape('M82 20L100 6V43L82 31Z', ['#ffdf5a', '#f0a11c']) + pen.shape(oval(99.4, 24.5, 4, 18.4), '#8c4a10', 0.7) +
    pen.shape('M73 14H81Q85 14 85 18V33Q85 37 81 37H73Q69 37 69 33V18Q69 14 73 14Z', ['#ff5a4a', '#c41f24']) +
    pen.line('M74 20H80M74 25.5H80M74 31H80', '#ffd9d2', 2) +
    pen.line('M77 14V7H85', INK, 5) + pen.line('M77 14V7H85', '#cfd6dc', 2.4) + pen.shape(oval(86, 6, 3.4), '#ffdf5a', 0.7)
  );
}

/** The bear holds this foot in front of its mouth: a sole with three toes and honey on it. */
function raisedFoot(pen: Pen, lick: boolean): string {
  const f = GRIZZLY;
  return (
    pen.union(limb([[72, 101, 9], [86, 95, 8]]), f.coat) +
    pen.at(87, 80, lick ? 4 : 12, 1, () =>
      [-7, 0.5, 8].map((x, i) => claw(pen, x, -15 + i, -100 + i * 14, 12, 5.4, 0.6)).join('') +
      pen.union(oval(0, 0, 11.4, 13) + oval(-7.4, -11, 4.6) + oval(0.6, -13, 4.8) + oval(8.2, -10.6, 4.4), f.coat) +
      flat(oval(0.5, 5, 6.4, 5), f.belly) +
      pen.shape('M-12 -9C-10 -16 9 -17 12 -9C14 -4 11 -3 11 2C11 7 6 7 6 2C6 -2 2 -2 2 2V8C2 12 -3 12 -3 8V1C-3 -3 -7 -3 -7 0C-7 5 -12 4 -12 0Z', ['#ffd257', '#ee9414'], 0.7) +
      pen.line('M-7 -9.6Q-2 -12 3 -11', '#fff3b8', 2)) +
    pen.line(lick ? 'M88 95V101' : 'M90 95V97', HONEY, 3.4) +
    // The front paw holds the foot.
    [0, 1, 2].map((i) => pen.shape(oval(74 - i * 0.6, 86 + i * 5, 4.6, 3.2), f.coat, 0.8)).join('')
  );
}

function bears(): Record<string, Art> {
  const walk2: BodyPose = {
    ...BEAR_WALK1,
    body: [48, 72, 1, 1, 1], head: [65, 34, 3],
    farArm: [[66, 62, 8], [78, 76, 7], [80, 88, 7]], farPaw: 80,
    nearArm: [[38, 62, 10], [48, 80, 9], [64, 80, 8]], nearPaw: 0,
    farLeg: [[56, 92, 10], [46, 100, 9]], farFoot: [40, BEAR_G, 0],
    nearLeg: [[46, 93, 12], [58, 101, 10]], nearFoot: [62, 109, -10],
  };
  const crouch: BodyPose = {
    body: [47, 82, 10, 1.12, 0.76], head: [68, 60, 6],
    farArm: [[72, 80, 8], [90, 84, 7.5], [96, 98, 7]], farPaw: 70,
    nearArm: [[35, 76, 10], [19, 68, 9], [14, 53, 7]], nearPaw: -100,
    farLeg: [[66, 94, 11], [78, 99, 10]], farFoot: [80, BEAR_G, 0],
    nearLeg: [[34, 95, 13], [42, 101, 11]], nearFoot: [38, BEAR_G, 0],
    eyes: 'up', mouth: 'grr',
  };
  const hop: BodyPose = {
    body: [50, 68, -6, 0.96, 1], head: [64, 38, 8],
    farArm: [[70, 58, 8], [90, 46, 7.5], [97, 30, 7.5]], farPaw: -70,
    nearArm: [[36, 58, 10], [18, 46, 9], [13, 30, 8.5]], nearPaw: -105,
    farLeg: [[62, 88, 10], [76, 92, 10]], farFoot: [82, 101, -24],
    nearLeg: [[42, 90, 12], [36, 99, 10]], nearFoot: [34, 109, 6],
    eyes: 'down', mouth: 'roar',
  };
  const stuck1: BodyPose = {
    body: [40, 78, -4, 1, 0.92], head: [54, 40, 8],
    farArm: [[58, 68, 8], [76, 76, 7], [88, 80, 7]], farPaw: 10,
    nearArm: [[34, 66, 10], [44, 86, 9], [66, 92, 8]], nearPaw: 0,
    farLeg: [[56, 96, 10], [62, 101, 9]], farFoot: [70, BEAR_G, 0],
    nearLeg: [[32, 98, 12], [44, 103, 11]], nearFoot: [52, BEAR_G, 0],
    eyes: 'down', mouth: 'sad',
  };
  const stuck2: BodyPose = { ...stuck1, body: [41, 79, 6, 1, 0.92], head: [60, 46, 14], eyes: 'happy', mouth: 'lick' };
  const alarm: BodyPose = {
    ...BEAR_WALK1,
    body: [44, 74, -4, 1, 0.98], head: [44, 40, -8],
    farArm: [[60, 62, 8], [76, 56, 7.5], [80, 42, 7]], farPaw: -90,
    nearArm: [[32, 64, 10], [22, 80, 9], [34, 88, 8]], nearPaw: 10,
    farLeg: [[58, 92, 10], [64, 99, 9]], farFoot: [68, BEAR_G, 0],
    nearLeg: [[34, 94, 12], [30, 101, 10]], nearFoot: [29, BEAR_G, 0],
    eyes: 'wide', mouth: 'roar',
  };
  const honeyFeet = (lick: boolean) => (pen: Pen): string =>
    puddle(pen, 54, BEAR_G, 92, 13) + raisedFoot(pen, lick);

  return {
    bear_walk1: bearPicture('bear_walk1', BEAR_WALK1),
    bear_walk2: bearPicture('bear_walk2', walk2),
    bear_crouch: bearPicture('bear_crouch', crouch),
    bear_hop: bearPicture('bear_hop', hop),
    bear_stuck1: bearPicture('bear_stuck1', stuck1, honeyFeet(false)),
    bear_stuck2: bearPicture('bear_stuck2', stuck2, honeyFeet(true)),
    bear_sleep: sleepingBear(),
    bear_alarm: bearPicture('bear_alarm', alarm, (pen) => pen.line('M106.6 14Q110.6 24.5 106.6 35', INK, 6) + pen.line('M106.6 14Q110.6 24.5 106.6 35', '#ffe04a', 2.8), sirenPicture),
  };
}

function sleepingBear(): Art {
  const pen = new Pen('bear_sleep', 112, 112);
  const f = GRIZZLY;
  const back = 'M5 100C-1 74 14 50 40 47L42 41L48 47L54 42L57 48C80 52 92 72 92 92C92 106 86 110 74 110H20C11 110 7 108 5 100Z';
  return pen.art(
    pen.shape(oval(9, 88, 6), f.coat) + pen.shape(back, f.coat) +
    pen.clip(back, flat(oval(60, 122, 46, 26), f.belly)) + pen.line(back, INK, 3) +
    pen.line('M22 70L27 74M30 60L35 64M18 82L23 85M44 56L48 60', f.tips, 2.4) +
    foot(pen, 22, BEAR_G, 32, f.coat) +
    pen.at(76, 82, 9, 0.98, () => head(pen, { fur: f, eyes: 'sleep', mouth: 'sleep' })) +
    pen.union(limb([[50, 98, 10], [70, 103, 7]]), f.coat) + paw(pen, 74, 103, 8, 7.4, f.coat, 0.5) +
    // The bubble at the nose shows that the bear is fast asleep.
    pen.shape(oval(103.6, 78.5, 6.6), '#d9f3ff', 0.65) + flat(oval(101.6, 76, 1.9), '#ffffff'),
  );
}

// ---------------------------------------------------------------- bosses on the ground

type BossKind = 'gbear' | 'mbear' | 'king';

const BOSS_FUR: Record<BossKind, Fur> = {
  gbear: {
    coat: ['#8d4a22', '#55270f'], far: ['#5f2f14', '#42200c'], belly: '#a9683a', muzzle: ['#dba673', '#b57743'],
    tips: '#c98a55', inner: '#b25a48', brow: '#2c1408', eye: '#ffd93b',
  },
  mbear: {
    coat: ['#dfe7f2', '#93a3bd'], far: ['#9dabc4', '#6f7f9d'], belly: '#f4f7fc', muzzle: ['#ffffff', '#c6d1e2'],
    tips: '#ffffff', inner: '#9d8fc9', brow: '#3f4a66', eye: '#7df0ff',
  },
  king: {
    coat: ['#7a443c', '#43201e'], far: ['#563029', '#351917'], belly: '#9c6150', muzzle: ['#cf9a78', '#9c6349'],
    tips: '#bd7d68', inner: '#8f3a3a', brow: '#170909', eye: '#ff5a2a',
  },
};

const RED: Tone = ['#ee3540', '#980f24'];

const BOSS_BODY =
  'M-18 -64L-30 -76L-34 -61L-52 -66L-50 -48L-69 -46L-59 -30L-77 -18L-63 -8L-75 8L-61 14C-60 42 -42 63 0 63C40 63 58 44 58 12C58 -22 52 -46 28 -58C12 -66 -6 -68 -18 -64Z';
const BOSS_CHEST =
  'M20 -42C46 -40 62 -14 60 14C58 46 34 64 6 62L8 50L-6 52L-4 38L-18 36L-10 24L-24 14L-10 6L-20 -8L-6 -10L-8 -26L6 -24Z';

/** The cape over the near shoulder, and the white collar with black spots and a gold clasp. */
function kingDrape(pen: Pen, pose: BodyPose): string {
  const [[ax, ay], [bx, by]] = pose.nearArm;
  const deg = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
  const len = Math.hypot(bx - ax, by - ay) * 0.86;
  const [x, y, rot, sx, sy] = pose.body;
  return (
    pen.at(ax, ay, deg, 1, () =>
      pen.shape(`M-22 -26C0 -37 ${n(len * 0.6)} -34 ${n(len)} -34L${n(len + 7)} -20L${n(len - 2)} -9L${n(len + 8)} 3L${n(len - 2)} 14L${n(len + 5)} 25L${n(len - 3)} 33C${n(len * 0.6)} 33 0 36 -22 26Q-34 0 -22 -26Z`, RED) +
      pen.line(`M-2 -20Q${n(len * 0.5)} -19 ${n(len - 8)} -19M2 3H${n(len - 6)}`, '#ff8078', 3)) +
    `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sx} ${sy})">` +
    pen.shape('M-52 -52Q-36 -74 -12 -68Q18 -36 50 -48Q64 -40 58 -24Q46 -13 34 -18Q22 -6 8 -14Q-8 -10 -16 -24Q-32 -20 -36 -34Q-50 -36 -52 -52Z', ['#ffffff', '#d9cfc4']) +
    [[-44, -54], [-31, -62], [-35, -43], [-20, -57], [-23, -39], [-8, -48], [-9, -28], [6, -34], [9, -21], [48, -32]].map(([a, b]) => flat(`M${a} ${b - 4}l2.4 6.4h-4.8Z`, '#2b1710')).join('') +
    pen.shape(oval(31, -25, 9), ['#ffe768', '#e09212']) + flat(oval(31, -25, 4), '#e8283c') + '</g>'
  );
}

function bossPicture(kind: BossKind, name: string, pose: BodyPose, cape: string, front: (pen: Pen) => string = () => ''): Art {
  const pen = new Pen(`${kind}_${name}`, 230, 220, 3.6);
  const f = BOSS_FUR[kind];
  const [bx, by, brot, sx, sy] = pose.body;
  const hand = (arm: readonly Joint[], deg: number, tone: Tone): string => {
    const [x, y, r] = arm[arm.length - 1];
    return paw(pen, x, y, deg, r + 2, tone, 0.95);
  };
  const band = (arm: readonly Joint[]): string => {
    const [a, b] = [arm[arm.length - 2], arm[arm.length - 1]];
    const t = 0.52;
    const deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    const r = a[2] + (b[2] - a[2]) * t + 2;
    return pen.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, deg, 1, () =>
      pen.shape(`M-6 ${n(-r)}H6Q9 0 6 ${n(r)}H-6Q-3 0 -6 ${n(-r)}Z`, kind === 'king' ? ['#ffe768', '#e09212'] : ['#ff9a3c', '#d85a18']));
  };
  const bands = kind !== 'gbear';
  let s = '';
  if (kind === 'king') s += pen.shape(cape, RED);
  s += pen.union(limb(pose.farArm), f.far) + (bands ? band(pose.farArm) : '') + hand(pose.farArm, pose.farPaw, f.far);
  s += pen.union(limb(pose.farLeg), f.far) + foot(pen, pose.farFoot[0], pose.farFoot[1], 56, f.far, pose.farFoot[2]);
  s += `<g transform="translate(${bx} ${by}) rotate(${brot}) scale(${sx} ${sy})">`;
  if (kind === 'mbear') {
    // Air tank on the back.
    s += pen.shape('M-78 -44Q-78 -60 -64 -60H-52V32H-64Q-78 32 -78 18Z', ['#ff9a3c', '#c9501a']) + pen.line('M-78 -22H-56M-78 8H-56', '#ffe0b0', 5);
  }
  s += pen.shape(BOSS_BODY, f.coat) + pen.clip(BOSS_BODY, flat(BOSS_CHEST, f.belly)) + pen.line(BOSS_BODY, INK, pen.sw);
  s += pen.line('M-40 -46L-32 -40M-52 -28L-43 -23M-56 -6L-47 -3M-54 16L-45 17M-26 -54L-20 -47', f.tips, 4);
  if (kind === 'gbear') s += pen.line('M14 6L40 -10M12 18L42 0M16 29L42 13', '#6e2f1c', 3.6);
  if (kind === 'mbear') {
    s += pen.shape('M-22 -58Q14 -30 48 -44L52 -34Q14 -16 -30 -48Z', ['#ff9a3c', '#d85a18']);
    s += pen.shape(oval(26, 8, 16), '#2c3c72') + flat('M31 -4A12.5 12.5 0 1 0 36 16A10 10 0 1 1 31 -4Z', '#ffe27a');
  }
  // In a run the whole cape flies behind him.
  if (kind === 'king' && brot < 25) s += pen.shape('M-20 -62C-56 -66 -76 -30 -80 60L-68 50L-58 66L-46 52L-34 62C-44 20 -34 -20 -8 -40Z', RED);
  s += '</g>';
  s += pen.union(limb(pose.nearLeg), f.coat) + foot(pen, pose.nearFoot[0], pose.nearFoot[1], 64, f.coat, pose.nearFoot[2]);
  const scale = kind === 'mbear' ? 1.42 : kind === 'king' ? 1.64 : 1.86;
  const face = pen.at(pose.head[0], pose.head[1], pose.head[2], scale, () =>
    head(pen, {
      fur: f, eyes: pose.eyes, mouth: pose.mouth, mean: true,
      ears: kind === 'gbear' ? 'torn' : 'round', scar: kind === 'gbear', crown: kind === 'king', helmet: kind === 'mbear',
    }));
  const arm = pen.union(limb(pose.nearArm), f.coat) + (bands ? band(pose.nearArm) : '') + hand(pose.nearArm, pose.nearPaw, f.coat);
  s += kind === 'king' ? arm + kingDrape(pen, pose) + face : face + arm;
  return pen.art(s + front(pen));
}

const BOSS_G = 218.2;

const BOSS_POSES: Record<string, { pose: BodyPose; cape: string; front?: (pen: Pen) => string }> = {
  walk1: {
    pose: {
      body: [98, 124, 8, 1, 0.94], head: [148, 76, 0],
      farArm: [[140, 104, 18], [178, 124, 17], [196, 150, 14]], farPaw: 70,
      nearArm: [[70, 98, 28], [36, 132, 23], [34, 170, 18]], nearPaw: 100,
      farLeg: [[128, 168, 22], [152, 190, 18]], farFoot: [158, 212, -12],
      nearLeg: [[74, 172, 28], [62, 194, 21]], nearFoot: [58, BOSS_G, 0],
      eyes: 'look', mouth: 'grr',
    },
    cape: 'M50 74C22 90 6 150 3 206L20 196L30 212L50 198L66 208L110 190L120 80Z',
  },
  walk2: {
    pose: {
      body: [98, 121, 4, 1, 0.98], head: [146, 79, 4],
      farArm: [[138, 104, 18], [158, 142, 16], [156, 172, 14]], farPaw: 95,
      nearArm: [[70, 96, 28], [84, 144, 23], [124, 156, 18]], nearPaw: 25,
      farLeg: [[110, 170, 22], [88, 192, 18]], farFoot: [80, BOSS_G, 0],
      nearLeg: [[96, 172, 28], [118, 194, 21]], nearFoot: [122, 215, -7],
      eyes: 'look', mouth: 'roar',
    },
    cape: 'M50 74C26 100 22 146 26 200L40 188L54 202L68 190L84 202L112 186L120 80Z',
  },
  crouch: {
    pose: {
      body: [102, 152, 12, 1.1, 0.74], head: [152, 126, 4],
      farArm: [[150, 144, 18], [194, 152, 17], [204, 190, 14]], farPaw: 85,
      nearArm: [[70, 132, 28], [36, 148, 23], [36, 186, 18]], nearPaw: 85,
      farLeg: [[136, 184, 22], [160, 194, 19]], farFoot: [156, BOSS_G, 0],
      nearLeg: [[72, 186, 28], [94, 194, 22]], nearFoot: [82, BOSS_G, 0],
      eyes: 'up', mouth: 'grr',
    },
    cape: 'M56 108C28 124 10 160 5 210L24 200L36 214L56 204L120 206L128 112Z',
  },
  jump: {
    pose: {
      body: [106, 118, -6, 0.96, 0.96], head: [138, 78, 10],
      farArm: [[150, 96, 18], [186, 82, 17], [196, 46, 15]], farPaw: -75,
      nearArm: [[74, 94, 28], [38, 80, 23], [33, 46, 19]], nearPaw: -98,
      farLeg: [[134, 160, 22], [164, 168, 20]], farFoot: [178, 190, -28],
      nearLeg: [[84, 164, 28], [66, 188, 22]], nearFoot: [66, 214, 7],
      eyes: 'down', mouth: 'roar',
    },
    cape: 'M56 82C30 104 8 116 5 146L22 144L16 166L36 160L36 182L60 170L110 176L122 84Z',
  },
  throw: {
    pose: {
      body: [92, 124, -10, 1, 0.96], head: [128, 80, -10],
      farArm: [[134, 106, 18], [168, 112, 17], [192, 98, 14]], farPaw: -15,
      nearArm: [[64, 92, 28], [32, 72, 23], [40, 44, 20]], nearPaw: -70,
      farLeg: [[118, 170, 22], [150, 186, 19]], farFoot: [160, 213, -9],
      nearLeg: [[70, 172, 28], [50, 194, 21]], nearFoot: [46, BOSS_G, 0],
      eyes: 'look', mouth: 'roar',
    },
    cape: 'M46 78C22 110 10 150 14 196L28 186L40 202L56 190L100 192L114 80Z',
  },
  charge: {
    pose: {
      body: [86, 130, 34, 0.98, 0.92], head: [156, 126, 12],
      farArm: [[136, 152, 18], [172, 178, 16], [191, 196, 14]], farPaw: 35,
      nearArm: [[104, 134, 28], [112, 176, 22], [140, 198, 18]], nearPaw: 20,
      farLeg: [[70, 176, 22], [84, 194, 18]], farFoot: [80, BOSS_G, 0],
      nearLeg: [[48, 168, 28], [28, 192, 20]], nearFoot: [32, 216, 6],
      eyes: 'look', mouth: 'roar',
    },
    cape: 'M112 66C70 40 34 44 6 62L20 72L5 88L22 96L8 114L28 120L50 150L120 120Z',
  },
  stuck: {
    pose: {
      body: [92, 134, 4, 1, 0.9], head: [128, 96, 8],
      farArm: [[134, 122, 18], [176, 132, 16], [198, 114, 14]], farPaw: -60,
      nearArm: [[64, 108, 28], [74, 148, 22], [130, 156, 18]], nearPaw: -35,
      farLeg: [[118, 176, 22], [140, 194, 19]], farFoot: [140, BOSS_G, 0],
      nearLeg: [[70, 178, 28], [62, 196, 22]], nearFoot: [58, BOSS_G, 0],
      eyes: 'down', mouth: 'lick',
    },
    cape: 'M46 90C24 116 12 160 12 206H110L116 92Z',
    front: (pen) =>
      pen.shape('M106 146C108 134 126 130 140 134C152 137 157 146 153 153C151 157 152 166 147 167C141 168 143 158 138 158C133 158 135 174 131 181C128 187 121 185 121 178C121 170 124 162 118 161C113 160 114 168 110 168C105 168 104 156 106 146Z', ['#ffd257', '#ee9414'], 0.8) + pen.line('M113 145Q118 138 128 138.6', '#fff3b8', 4) +
      puddle(pen, 104, BOSS_G, 192, 30),
  },
  hurt: {
    pose: {
      body: [98, 126, -14, 0.98, 0.94], head: [112, 84, -20],
      farArm: [[138, 108, 18], [174, 98, 17], [193, 72, 14]], farPaw: -40,
      nearArm: [[68, 100, 28], [38, 124, 23], [38, 156, 18]], nearPaw: 95,
      farLeg: [[126, 170, 22], [158, 176, 19]], farFoot: [172, 198, -28],
      nearLeg: [[82, 174, 28], [78, 196, 21]], nearFoot: [76, BOSS_G, 0],
      eyes: 'cross', mouth: 'roar',
    },
    cape: 'M50 80C22 96 6 130 5 170L22 162L28 180L46 170L110 184L116 84Z',
    front: (pen) => stars(pen, [[182, 40, 13], [208, 20, 9], [158, 16, 9]]),
  },
};

function groundBosses(): Record<string, Art> {
  const out: Record<string, Art> = {};
  for (const kind of ['gbear', 'mbear', 'king'] as const) {
    for (const [name, p] of Object.entries(BOSS_POSES)) out[`${kind}_${name}`] = bossPicture(kind, name, p.pose, p.cape, p.front);
  }
  return out;
}

// ---------------------------------------------------------------- bear-bats

const BAT_FUR: Fur = {
  coat: ['#a8683f', '#73401f'], far: ['#7d4928', '#5d3118'], belly: '#cf9763', muzzle: ['#f0c795', '#d19a60'],
  tips: '#dda46e', inner: '#c56a9a', brow: '#3b1c10', eye: '#fff6a8',
};
const GBAT_FUR: Fur = {
  coat: ['#7d4c66', '#45203a'], far: ['#58324b', '#36172d'], belly: '#a46c88', muzzle: ['#d6a79c', '#a06a70'],
  tips: '#a8748f', inner: '#e0487a', brow: '#1a0713', eye: '#ff4a36',
};

/** Shoulder, wrist, the points of the wing from the tip to the inside, and the place where the wing ends at the body. */
interface Wing {
  root: Pt;
  wrist: Pt;
  points: readonly Pt[];
  end: Pt;
  torn?: boolean;
}

function wing(pen: Pen, w: Wing, skin: Tone, bone: string): string {
  const [wx, wy] = w.wrist;
  const pull = (a: Pt, b: Pt): string => {
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    return `Q${n(mx + (wx - mx) * 0.34)} ${n(my + (wy - my) * 0.34)} ${n(b[0])} ${n(b[1])}`;
  };
  let d = `M${w.root.join(' ')}L${wx} ${wy}L${w.points[0].join(' ')}`;
  const edge = [...w.points, w.end];
  for (let i = 1; i < edge.length; i++) d += pull(edge[i - 1], edge[i]);
  const bones = w.points.map((p) => `M${wx} ${wy}L${n(wx + (p[0] - wx) * 0.93)} ${n(wy + (p[1] - wy) * 0.93)}`).join('');
  let s = pen.shape(`${d}Z`, skin) + pen.line(bones, bone, pen.sw * (pen.sw < 2.7 ? 0.55 : 0.95));
  if (w.torn) {
    const [a, b] = w.points;
    const hx = (a[0] + b[0]) / 2 * 0.62 + wx * 0.38;
    const hy = (a[1] + b[1]) / 2 * 0.62 + wy * 0.38;
    s += flat(poly([[hx - 5, hy - 2], [hx + 1, hy - 7], [hx + 4, hy], [hx + 1, hy + 6]]), '#1d0a18');
  }
  s += pen.line(`M${w.root.join(' ')}L${wx} ${wy}`, INK, pen.sw * 3) + pen.line(`M${w.root.join(' ')}L${wx} ${wy}`, bone, pen.sw * 1.3);
  const c = pen.sw < 2.7 ? 0.62 : 1;
  return s + claw(pen, wx, wy + pen.sw * 0.3, -90, pen.sw * 3 * c, pen.sw * 1.9 * c, 0.75 * c);
}

const BAT_BODY = 'M-14 -12C-20 -2 -20 14 -12 20L-10 25L-5 22L0 27L5 22L10 25L13 19C20 12 19 -2 14 -12Z';

function batBody(pen: Pen, f: Fur, claws: number): string {
  const leg = (x: number): string =>
    [-26, 0, 26].map((a) => claw(pen, x + a * 0.1, 27, 90 - a, claws, 3.6)).join('') + pen.shape(oval(x, 25, 5, 4.4), f.far);
  return leg(-7) + leg(8) + pen.shape(BAT_BODY, f.coat) + flat('M-8 -6H10C15 4 13 14 9 17L6 14L2 19L-2 14L-6 17C-11 10 -11 2 -8 -6Z', f.belly);
}

interface BatPose {
  left: Wing;
  right: Wing;
  body: readonly [x: number, y: number, rot: number];
  head: readonly [x: number, y: number, rot: number];
  eyes: Eyes;
  mouth: Mouth;
  front?: (pen: Pen) => string;
}

function batPicture(key: string, w: number, h: number, scale: number, f: Fur, skin: Tone, bone: string, mean: boolean, p: BatPose): Art {
  const pen = new Pen(key, w, h, mean ? 3.6 : 3);
  return pen.art(
    wing(pen, p.right, skin, bone) + wing(pen, p.left, skin, bone) +
    pen.at(p.body[0], p.body[1], p.body[2], scale, () => batBody(pen, f, mean ? 11 : 8)) +
    pen.at(p.head[0], p.head[1], p.head[2], scale * (mean ? 0.86 : 0.8), () => head(pen, { fur: f, eyes: p.eyes, mouth: p.mouth, mean, ears: 'bat' })) +
    (p.front?.(pen) ?? ''),
  );
}

function bats(): Record<string, Art> {
  const skin: Tone = ['#8a4f9e', '#4f2a6b'];
  const bone = '#c287cf';
  const make = (key: string, p: BatPose): Art => batPicture(key, 108, 84, 0.86, BAT_FUR, skin, bone, false, p);
  const up: Pick<BatPose, 'left' | 'right'> = {
    left: { root: [42, 50], wrist: [24, 22], points: [[4, 8], [3, 32], [12, 50]], end: [42, 62] },
    right: { root: [66, 50], wrist: [88, 22], points: [[104, 8], [105, 32], [97, 50]], end: [66, 62] },
  };
  return {
    bat_fly1: make('bat_fly1', { ...up, body: [54, 57, 0], head: [54, 36, 0], eyes: 'look', mouth: 'grin' }),
    bat_fly2: make('bat_fly2', {
      left: { root: [42, 42], wrist: [20, 34], points: [[3, 66], [16, 70], [28, 68]], end: [44, 60] },
      right: { root: [66, 42], wrist: [90, 34], points: [[105, 66], [93, 70], [81, 68]], end: [64, 60] },
      body: [54, 57, 0], head: [54, 35, 3], eyes: 'look', mouth: 'grin',
    }),
    bat_screech: make('bat_screech', {
      left: { root: [36, 48], wrist: [20, 26], points: [[3, 22], [3, 46], [10, 62]], end: [36, 62] },
      right: { root: [58, 48], wrist: [78, 58], points: [[96, 60], [92, 74], [78, 78]], end: [58, 64] },
      body: [46, 57, 4], head: [48, 36, -8], eyes: 'wide', mouth: 'roar',
      front: (pen) => pen.line('M84 26Q91 36 87 47M93 20Q103 35 97 52', INK, 6.4) + pen.line('M84 26Q91 36 87 47M93 20Q103 35 97 52', '#ffe04a', 3),
    }),
    bat_stuck: make('bat_stuck', {
      left: { root: [42, 54], wrist: [22, 46], points: [[4, 78], [18, 78], [30, 78]], end: [44, 74] },
      right: { root: [66, 54], wrist: [88, 46], points: [[104, 78], [92, 78], [80, 78]], end: [64, 74] },
      body: [54, 57, 0], head: [54, 41, 10], eyes: 'down', mouth: 'lick',
      front: (pen) => puddle(pen, 54, 82.5, 98, 12),
    }),
  };
}

function giantBats(): Record<string, Art> {
  const skin: Tone = ['#a02a5c', '#430f3a'];
  const bone = '#e87a9c';
  const make = (key: string, p: BatPose): Art => batPicture(key, 250, 190, 1.95, GBAT_FUR, skin, bone, true, p);
  const torn = true;
  return {
    gbat_fly1: make('gbat_fly1', {
      left: { root: [98, 116], wrist: [54, 44], points: [[8, 14], [5, 62], [14, 100], [42, 122]], end: [98, 144], torn },
      right: { root: [152, 116], wrist: [198, 44], points: [[242, 14], [245, 62], [236, 100], [208, 122]], end: [152, 144] },
      body: [125, 125, 0], head: [125, 82, 0], eyes: 'look', mouth: 'grr',
    }),
    gbat_fly2: make('gbat_fly2', {
      left: { root: [98, 98], wrist: [44, 72], points: [[5, 142], [30, 158], [54, 162], [78, 154]], end: [100, 138], torn },
      right: { root: [152, 98], wrist: [206, 72], points: [[245, 142], [220, 158], [196, 162], [172, 154]], end: [150, 138] },
      body: [125, 125, 0], head: [125, 80, 3], eyes: 'look', mouth: 'grr',
    }),
    gbat_dive: make('gbat_dive', {
      left: { root: [104, 84], wrist: [58, 54], points: [[5, 34], [8, 62], [18, 88], [44, 104]], end: [92, 118], torn },
      right: { root: [140, 74], wrist: [124, 32], points: [[70, 5], [66, 22], [78, 42]], end: [112, 72] },
      body: [118, 101, -58], head: [160, 123.5, 28], eyes: 'look', mouth: 'roar',
    }),
    gbat_screech: make('gbat_screech', {
      left: { root: [90, 108], wrist: [46, 52], points: [[6, 40], [5, 86], [14, 120], [40, 140]], end: [92, 144], torn },
      right: { root: [140, 112], wrist: [184, 134], points: [[228, 126], [226, 158], [200, 172], [172, 168]], end: [138, 146] },
      body: [114, 125, 4], head: [116, 82, -8], eyes: 'look', mouth: 'roar',
      front: (pen) => {
        const d = 'M190 54Q202 76 194 100M210 40Q228 72 214 108M230 26Q252 66 236 112';
        return pen.line(d, INK, 10) + pen.line(d, '#ffe04a', 5);
      },
    }),
    gbat_stuck: make('gbat_stuck', {
      left: { root: [98, 118], wrist: [46, 96], points: [[8, 176], [32, 180], [56, 180], [78, 178]], end: [100, 164], torn },
      right: { root: [152, 118], wrist: [204, 96], points: [[242, 176], [218, 180], [194, 180], [172, 178]], end: [150, 164] },
      body: [125, 128, 0], head: [125, 92, 10], eyes: 'down', mouth: 'lick',
      front: (pen) => puddle(pen, 125, 188.2, 232, 26),
    }),
    gbat_hurt: make('gbat_hurt', {
      left: { root: [98, 112], wrist: [60, 60], points: [[14, 62], [12, 96], [26, 124], [50, 140]], end: [98, 144], torn },
      right: { root: [150, 112], wrist: [196, 74], points: [[242, 86], [234, 118], [216, 138], [190, 146]], end: [150, 144] },
      body: [128, 125, -8], head: [118, 82, -16], eyes: 'cross', mouth: 'roar',
      front: (pen) => stars(pen, [[190, 34, 12], [216, 54, 9], [54, 28, 10]]),
    }),
  };
}

function babyBat(key: string, left: Wing, right: Wing): Art {
  const pen = new Pen(key, 54, 44, 2.6);
  const f = BAT_FUR;
  const skin: Tone = ['#b06cc0', '#6d3d8c'];
  return pen.art(
    wing(pen, left, skin, '#dba6e4') + wing(pen, right, skin, '#dba6e4') +
    pen.at(27, 42.6, 0, 0.84, () => `<g transform="translate(-27 -42.6)">${
      pen.shape(oval(22.5, 39.4, 3.6, 3.2), f.far) + pen.shape(oval(32, 39.4, 3.6, 3.2), f.far) +
      pen.shape(oval(17, 9, 6, 6.4), f.coat, 0.9) + pen.shape(oval(37.4, 9, 5.4, 6), f.coat, 0.9) +
      flat(oval(17, 8.6, 3, 3.4) + oval(37.6, 8.6, 2.6, 3), f.inner) +
      pen.shape('M27 8.5C38 8.5 43 16 42.5 25C42 34 36 39 27 39C18 39 12 34 12 25C12 16 17 8.5 27 8.5Z', f.coat) +
      flat(oval(28, 32, 9.5, 6), f.belly) +
      eye(pen, 22.5, 20.5, 5.8, 6.8, 'look', '#fffbd0', false) + eye(pen, 35, 20.5, 5, 6.4, 'look', '#fffbd0', false) +
      pen.line('M17.5 12.6L25 14M39 13L33 14', f.brow, 2.2) +
      flat(oval(30, 26.8, 3, 2), '#2b1710') + pen.shape('M23 30Q30 33 36.5 29.6Q35 35.4 30 35.4Q24.6 35.4 23 30Z', '#7a1420', 0.6) +
      flat('M25 30.6L26.6 34L28.4 31.4ZM32 31.4L33.6 34L35 30.4Z', '#ffffff')
    }</g>`),
  );
}

function babies(): Record<string, Art> {
  return {
    baby_fly1: babyBat(
      'baby_fly1',
      { root: [19, 28], wrist: [11, 12], points: [[2, 4.5], [2, 17], [6, 28]], end: [19, 35] },
      { root: [36, 28], wrist: [43.4, 12], points: [[52, 4.5], [52, 17], [48.4, 28]], end: [36, 35] },
    ),
    baby_fly2: babyBat(
      'baby_fly2',
      { root: [19, 25], wrist: [9, 18], points: [[2, 34], [7, 37], [13, 37]], end: [19, 33] },
      { root: [36, 25], wrist: [45.4, 18], points: [[52, 34], [47.4, 37], [41, 37]], end: [36, 33] },
    ),
  };
}

// ---------------------------------------------------------------- bees

const BEE: Tone = ['#ffe45c', '#f8a91c'];
const STRIPE = '#5a3216';
const STEEL: Tone = ['#ffffff', '#9fb0c4'];

/** The striped back part, drawn around its middle. The stinger points to the left. */
function abdomen(pen: Pen, rx: number, ry: number, stinger: boolean, long = 1.52): string {
  const d = `M${n(rx)} 0C${n(rx)} ${n(-ry * 1.25)} ${n(-rx * 0.4)} ${n(-ry * 1.35)} ${n(-rx * 0.86)} ${n(-ry * 0.42)}Q${n(-rx * 1.12)} 0 ${n(-rx * 0.86)} ${n(ry * 0.42)}C${n(-rx * 0.4)} ${n(ry * 1.35)} ${n(rx)} ${n(ry * 1.25)} ${n(rx)} 0Z`;
  const stripe = (x: number, w: number): string =>
    flat(`M${n(x)} ${n(-ry * 1.4)}Q${n(x - rx * 0.28)} 0 ${n(x)} ${n(ry * 1.4)}H${n(x + w)}Q${n(x + w - rx * 0.28)} 0 ${n(x + w)} ${n(-ry * 1.4)}Z`, STRIPE);
  return (
    (stinger ? pen.shape(`M${n(-rx * 0.8)} ${n(-ry * 0.3)}L${n(-rx * long)} 0L${n(-rx * 0.8)} ${n(ry * 0.3)}Z`, STEEL, 0.85) : '') +
    pen.shape(d, BEE) +
    pen.clip(d, stripe(-rx * 0.62, rx * 0.36) + stripe(rx * 0.08, rx * 0.4) + flat(oval(rx * 0.1, -ry * 0.62, rx * 0.6, ry * 0.2), '#ffffff', 0.35)) +
    pen.line(d, INK, pen.sw)
  );
}

type BeeEyes = 'brave' | 'fierce' | 'hurt' | 'cross' | 'kind';

/** The head of a bee, about 32 units wide. */
function beeHead(pen: Pen, eyes: BeeEyes, mouth: 'smile' | 'open' | 'ouch' | 'none' = 'smile', feelers = true): string {
  let s = '';
  if (feelers) {
    const back = eyes === 'hurt' || eyes === 'cross';
    const d = back ? 'M-4 -13Q-12 -18 -17 -13M5 -14Q2 -22 -5 -22' : 'M-3 -13Q-5 -21 -11 -21.5M6 -14Q8 -21 14 -21';
    s += pen.line(d, INK, pen.sw);
    s += (back ? [[-17, -13], [-6, -22]] : [[-11.6, -21.2], [14.6, -20.6]]).map(([x, y]) => pen.shape(oval(x, y, 2.4), '#ffc93a', 0.7)).join('');
  }
  s += pen.shape(oval(0, 0, 16.4, 15.4), BEE) + flat(oval(-5, -9.4, 6, 2.6), '#ffffff', 0.45);
  const big = (x: number, rx: number, ry: number): string =>
    pen.shape(oval(x, -1.6, rx, ry), '#ffffff', 0.7) + flat(oval(x + rx * 0.28, -1, rx * 0.62, ry * 0.66), '#2a160c') +
    flat(oval(x + rx * 0.5, -3.6, rx * 0.26, ry * 0.24), '#ffffff') + flat(oval(x + rx * 0.05, 1.4, rx * 0.14), '#ffffff');
  if (eyes === 'hurt') s += pen.line('M-6 -6L1 -2L-6 2M14 -6L7.6 -2L14 2', INK, pen.sw * 0.95);
  else if (eyes === 'cross') s += pen.line('M-6 -6L1 1M1 -6L-6 1M6.6 -6L13 1M13 -6L6.6 1', INK, pen.sw * 0.9);
  else s += big(-2, 5.9, 7.2) + big(10, 4.7, 6.7);
  if (eyes === 'brave') s += pen.line('M-9 -11.6L1.6 -9.6M14.4 -11L8 -9.4', INK, pen.sw * 0.85);
  if (eyes === 'fierce') s += pen.line('M-9.4 -11.4L3 -6.8M15.6 -10.4L7.4 -6.8', INK, pen.sw * 1.05);
  s += flat(oval(-8.6, 6.4, 3, 2), '#ff8a5c', 0.75);
  if (mouth === 'smile') s += pen.line('M0 7.6Q6 12.4 11.6 6.8', INK, pen.sw * 0.7);
  if (mouth === 'open') s += pen.shape('M0.6 7Q6 9.4 12 6.4Q11.4 13 6.4 13Q1.4 13 0.6 7Z', '#a3202c', 0.6);
  if (mouth === 'ouch') s += pen.shape(oval(5, 8.8, 3.8, 3.4), '#a3202c', 0.6);
  return s;
}

const beeLimb = (pen: Pen, d: string, foot?: Pt): string =>
  pen.line(d, INK, 4.2) + (foot ? pen.shape(oval(foot[0], foot[1], 3.6, 2.4), STRIPE, 0.6) : '');
const beeHand = (pen: Pen, x: number, y: number): string => pen.shape(oval(x, y, 3), '#ffc93a', 0.75);

function bees(): Record<string, Art> {
  const bee = (key: string, draw: (pen: Pen) => string): Art => {
    const pen = new Pen(key, 64, 56, 2.8);
    return pen.art(draw(pen));
  };
  return {
    bee_idle: bee('bee_idle', (pen) =>
      beeLimb(pen, 'M18 42L16 51', [17, 52.8]) + beeLimb(pen, 'M34 42L36 51', [37.4, 52.8]) + beeLimb(pen, 'M27 44L27 51', [28, 52.8]) +
      pen.at(24.4, 34, -14, 1, () => abdomen(pen, 14.5, 12.4, true)) +
      pen.at(44.6, 25.6, 0, 0.98, () => beeHead(pen, 'brave')) +
      beeLimb(pen, 'M32 40Q38 47 45 44') + beeHand(pen, 46, 43.6)),
    bee_fly: bee('bee_fly', (pen) =>
      beeLimb(pen, 'M18 42Q12 46 9 51', [7.6, 52.6]) + beeLimb(pen, 'M27 43Q22 48 20 52', [18.6, 53]) +
      beeLimb(pen, 'M46 40Q53 43 58 39') + beeHand(pen, 59, 38) +
      pen.at(23.6, 32, 10, 1, () => abdomen(pen, 14.5, 12, true)) +
      pen.at(44, 25.8, 6, 0.98, () => beeHead(pen, 'brave', 'open')) +
      beeLimb(pen, 'M31 41Q40 49 49 45') + beeHand(pen, 50, 44.4)),
    bee_sting: bee('bee_sting', (pen) =>
      beeLimb(pen, 'M20 28Q12 28 8 33') + beeHand(pen, 7, 34) +
      beeLimb(pen, 'M22 44Q16 47 13 51', [11.6, 52.8]) + beeLimb(pen, 'M29 47L25 52', [24, 53]) +
      pen.at(36, 39.6, 186, 1, () => abdomen(pen, 14.4, 11.4, true, 1.76)) +
      pen.at(23.6, 25.8, -6, 0.98, () => beeHead(pen, 'fierce', 'open')) +
      beeLimb(pen, 'M35 30Q42 26 47 28') + beeHand(pen, 48, 27.6)),
    bee_hurt: bee('bee_hurt', (pen) =>
      beeLimb(pen, 'M34 43Q42 46 46 51', [47.6, 52.4]) + beeLimb(pen, 'M27 45Q32 49 33 52', [34.6, 53]) +
      pen.at(23, 37, -34, 1, () => abdomen(pen, 14, 12, true)) +
      pen.at(37, 24.6, -16, 0.98, () => beeHead(pen, 'hurt', 'ouch')) +
      beeLimb(pen, 'M36 40Q46 40 52 33') + beeHand(pen, 53, 32) + beeLimb(pen, 'M18 28Q10 24 8 17') + beeHand(pen, 7.6, 16) +
      stars(pen, [[57.4, 12, 5]])),
    bee_armed: bee('bee_armed', (pen) =>
      beeLimb(pen, 'M17 42L13 51', [13.6, 52.8]) + beeLimb(pen, 'M32 43L36 51', [37.4, 52.8]) + beeLimb(pen, 'M25 44L25 51', [26, 52.8]) +
      pen.at(20, 34, -12, 1, () => abdomen(pen, 14.5, 12.4, false)) +
      pen.at(38, 25.4, 0, 0.96, () => beeHead(pen, 'fierce')) +
      // The stinger is a blaster with a honey tank.
      pen.shape('M30 38H42L62 42.6L42 47.4H30Q27 42.6 30 38Z', STEEL, 0.85) + pen.shape('M29 37H37V48.4H29Z', ['#ffd257', '#ee9414'], 0.8) +
      beeLimb(pen, 'M22 38Q24 46 31 48') + beeHand(pen, 32, 48.4) + beeHand(pen, 45, 46.6)),
    bee_wing: ((): Art => {
      const pen = new Pen('bee_wing', 34, 40, 2.4);
      const d = 'M17 38.6C9 30 1.6 20 3 11C4.4 3 13 0.4 21 2.4C30 4.8 33.6 12 31 20C28.4 28 22 34 17 38.6Z';
      return pen.art(
        `<g opacity="0.92">${pen.shape(d, ['#ffffff', '#bfe6fb'])}</g>` + pen.line('M17 34C15 25 13 18 11 11M18 32C21 24 23 18 23 11M15 22Q19 20 21.6 21', '#8ec6e6', 1.6) +
        flat(oval(12, 8.4, 4.4, 2.2), '#ffffff'));
    })(),
    stinger: ((): Art => {
      const pen = new Pen('stinger', 34, 12, 2.2);
      return pen.art(
        pen.shape('M9 2.4L32.6 6L9 9.8Z', STEEL) + pen.line('M12 4.6L22 5.8', '#ffffff', 1.4) +
        pen.shape('M3 1.4H8Q11 1.4 11 6Q11 10.6 8 10.6H3Q1.4 6 3 1.4Z', ['#ffd94a', '#f29a16']) + pen.line('M6.6 2.6V9.6', STRIPE, 2));
    })(),
    crown: ((): Art => {
      const pen = new Pen('crown', 34, 24, 2.4);
      return pen.art(crownShape(pen, 17, 21.4, 0.84));
    })(),
  };
}

const clearWing = (pen: Pen, x: number, y: number, rot: number, s: number): string =>
  pen.at(x, y, rot, s, () => `<g opacity="0.9">${pen.shape('M0 0C-8 -8 -13 -18 -9 -26C-5 -33 6 -33 10 -26C14 -18 7 -8 0 0Z', ['#ffffff', '#bfe6fb'], 0.85)}</g>`);

/** The beard and the moustache of the bee king, relative to the middle of his head. */
const beard = (pen: Pen): string =>
  pen.shape('M-14 8C-17 18 -13 26 -8 30L-5 26L-1 36L4 28L9 32L11 25C17 21 19 15 17 7C12 13 7 12 3 9C-2 14 -9 13 -14 8Z', ['#ffffff', '#cfd6e4']) +
  pen.line('M-6 17Q-5 21 -3 23M4 16Q4 21 3 24M11 15Q10 19 8 22', '#b3bccd', 1.8) +
  pen.shape('M3 8C-2 3 -8 5 -10 10C-5 12 0 12 4 10C8 13 13 12 17 9C15 4 8 3 3 8Z', '#ffffff', 0.7);

function otherBees(): Record<string, Art> {
  const king = (): Art => {
    const pen = new Pen('beeking', 84, 88, 3);
    return pen.art(
      clearWing(pen, 26, 50, -56, 0.86) + clearWing(pen, 28, 58, -92, 0.72) +
      pen.shape('M24 46C12 56 8 72 6 84L16 80L22 85L32 80L50 82L48 46Z', ['#8e5bd0', '#4f2a8c']) +
      beeLimb(pen, 'M34 76L33 83', [35, 84.4]) + beeLimb(pen, 'M48 76L49 83', [51, 84.4]) +
      pen.at(41, 62, -90, 1, () => abdomen(pen, 18, 16, false)) +
      // The honey dipper is his sceptre.
      pen.line('M72 40L68 83', INK, 7) + pen.line('M72 40L68 83', '#c98645', 3) +
      pen.shape(oval(73, 30, 8, 10), ['#ffd257', '#d98518']) + pen.line('M66 26.5H80M65.4 31H80.6M66.4 35.4H79.6', INK, 1.8) +
      beeLimb(pen, 'M54 60Q62 66 69 60') + beeHand(pen, 70, 60) + beeLimb(pen, 'M29 60Q22 66 26 71') + beeHand(pen, 27, 71.6) +
      pen.at(45, 35, 0, 1.08, () => beeHead(pen, 'kind', 'none', false)) +
      pen.at(45, 32, 0, 1, () => beard(pen)) +
      pen.line('M35 25Q40 21.6 45 24.4M53 24.4Q57 22 60.4 25.4', '#ffffff', 3.4) +
      crownShape(pen, 46, 22, 0.86, 0));
  };
  const down = (): Art => {
    const pen = new Pen('beeking_down', 84, 88, 3);
    return pen.art(
      pen.shape('M3 86.4C3 76 14 70 26 72H70C78 74 80 80 80 86.4Z', ['#8e5bd0', '#4f2a8c']) +
      clearWing(pen, 38, 80, -78, 0.8) +
      beeLimb(pen, 'M20 58Q14 50 17 44') + beeLimb(pen, 'M28 56Q24 47 28 41') + beeLimb(pen, 'M37 57Q38 48 34 43') +
      [[17.4, 42.6], [28.6, 39.6], [33, 41.6]].map(([x, y]) => pen.shape(oval(x, y, 2.6, 3.4), STRIPE, 0.6)).join('') +
      pen.at(25, 68, 4, 1, () => abdomen(pen, 18, 14.6, false)) +
      pen.at(48, 66, -68, 0.94, () => beeHead(pen, 'cross', 'none', false) + beard(pen)) +
      stars(pen, [[52, 36, 6.4], [68, 42, 5], [61, 26, 4.4]]) +
      crownShape(pen, 17.4, 84.6, 0.66, -14));
  };
  const worker = (key: string, wings: (pen: Pen) => string): Art => {
    const pen = new Pen(key, 40, 34, 2.2);
    return pen.art(
      wings(pen) +
      pen.at(15.4, 18.6, 0, 0.6, () => abdomen(pen, 14.5, 12, true)) +
      pen.at(27, 16.4, 0, 0.6, () => beeHead(pen, 'kind')) +
      pen.line('M17 24L18.6 27M27 24L26 27', INK, 2.4) +
      pen.shape('M15 24.6H31Q35 29 31 32.8H15Q11 29 15 24.6Z', ['#e0955a', '#a85a24']) +
      pen.shape('M13.6 25Q15 20.6 23 21.4Q31 20.6 32.4 25Q30 26.6 28.6 25.8V29Q26.6 31 25 29V26.2Q18 27 13.6 25Z', HONEY, 0.7));
  };
  return {
    beeking: king(),
    beeking_down: down(),
    bgbee1: worker('bgbee1', (pen) => clearWing(pen, 15, 14, -40, 0.38) + clearWing(pen, 18, 13.6, -10, 0.34)),
    bgbee2: worker('bgbee2', (pen) => clearWing(pen, 15, 13, -84, 0.36) + clearWing(pen, 17, 12, -56, 0.36)),
  };
}

export const CHARACTERS: Record<string, Art> = {
  ...bees(),
  ...bears(),
  ...bats(),
  ...babies(),
  ...groundBosses(),
  ...giantBats(),
  ...otherBees(),
};
