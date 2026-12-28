/** The wheel of honey shapes. It opens around the thumb that holds the Honey button. Slide to a picture and let go. */
import type { ShapeKind } from '../sim/types';
import { h } from './dom';
import { shapeUnder, WHEEL, wheelAt } from './logic';
import { picture } from './pictures';

const NAMES: Record<ShapeKind, string> = { wall: 'Wall', step: 'Step', bear: 'Honey bear' };

export interface Wheel {
  el: HTMLElement;
  open(x: number, y: number): void;
  /** The finger moved. */
  /** A tap without a slide: only the picture itself counts. */
  tap(x: number, y: number): void;
  move(x: number, y: number): void;
  /** The same, seen from the middle of the wheel: a caught mouse has no place on the screen. */
  push(x: number, y: number): void;
  pick(kind: ShapeKind): void;
  close(): void;
  /** The chosen shape does not fit here. */
  setBlocked(blocked: boolean): void;
  setHoney(amount: number): void;
  readonly shown: boolean;
  readonly choice: ShapeKind | null;
}

/** `costs`: how much honey each shape takes. `size`: the width and the height of the play area. */
export function createWheel(costs: Record<ShapeKind, number>, size: () => { width: number; height: number }): Wheel {
  const items = WHEEL.places.map(({ kind, x, y }, i) => {
    const img = h('img'), el = h('div', 'choice', img, h('b', 'cost', h('i', 'drop-icon'), String(costs[kind])), h('b', 'digit', String(i + 1)));
    img.alt = NAMES[kind]; img.draggable = false;
    el.dataset.testid = `shape-${kind}`;
    el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.width = el.style.height = `${WHEEL.size}px`; el.style.margin = `${-WHEEL.size / 2}px`;
    return { kind, el, img };
  });
  const el = h('div', 'wheel', h('div', 'wheel-middle'), ...items.map((i) => i.el));
  el.hidden = true;
  el.dataset.testid = 'wheel';
  let choice: ShapeKind | null = null, cx = 0, cy = 0;
  const choose = (kind: ShapeKind | null) => {
    if (kind === choice) return;
    choice = kind;
    for (const i of items) i.el.classList.toggle('on', i.kind === kind);
    el.classList.toggle('picked', !!kind);
  };
  return {
    el,
    open(x, y) {
      const { width, height } = size(), m = WHEEL.reach;
      cx = Math.max(m, Math.min(width - WHEEL.right, x)); cy = Math.max(m, Math.min(height - WHEEL.size / 2, y));
      el.style.left = `${cx}px`; el.style.top = `${cy}px`;
      for (const i of items) if (!i.img.src) i.img.src = picture(`shape-${i.kind}`);
      choose(null);
      el.hidden = false;
    },
    move(x, y) { choose(wheelAt(x - cx, y - cy)); },
    tap(x, y) { choose(shapeUnder(x - cx, y - cy)); },
    push(x, y) { choose(wheelAt(x, y)); },
    pick(kind) { choose(kind); },
    close() { el.hidden = true; choose(null); },
    setHoney(amount) { for (const i of items) i.el.classList.toggle('poor', amount < costs[i.kind]); },
    setBlocked(blocked) { el.classList.toggle('blocked', blocked); },
    get shown() { return !el.hidden; },
    get choice() { return choice; },
  };
}
