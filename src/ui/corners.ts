/** The pages of the two corners in the hive: the hats of the bee, and the honey statue. The 3D room is behind them. */
import './corners.css';
import { HONEY_COLORS } from '../core/statue';
import { button, h, pic } from './dom';
import { picture } from './pictures';

/** A finger moves over the room, or it taps on it. x and y of a tap go from -1 to 1. */
export interface RoomHand { drag(dx: number, dy: number): void; tap?(x: number, y: number): void }

function room(hand: RoomHand): HTMLElement {
  const el = h('div', 'room');
  el.dataset.testid = 'room';
  let finger: { id: number; x: number; y: number; moved: number } | null = null;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (finger) return; finger = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; try { el.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } });
  el.addEventListener('pointermove', (e) => {
    if (finger?.id !== e.pointerId) return;
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    finger.moved += Math.hypot(dx, dy); finger.x = e.clientX; finger.y = e.clientY;
    if (finger.moved > 10) hand.drag(dx, dy);
  });
  const end = (e: PointerEvent) => {
    if (finger?.id !== e.pointerId) return;
    const tap = e.type === 'pointerup' && finger.moved <= 10, r = el.getBoundingClientRect();
    finger = null;
    if (tap) hand.tap?.(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(type, end);
  return el;
}

/** `crown`: the player finished the last level, so without a hat the bee wears its crown. */
export function hatsPage(o: { crown: boolean; names: readonly string[]; hats: readonly number[]; hat: number; hand: RoomHand; wear(n: number): void; back(): void }): HTMLElement {
  const name = h('p', 'hat-name');
  const all = [0, ...o.names.map((_, i) => i + 1)].map((n) => {
    const own = n === 0 || o.hats.includes(n), img = n ? h('img') : pic(o.crown ? 'crown' : 'bee_idle'), none = o.crown ? 'My crown' : 'No hat';
    if (n) { img.alt = ''; img.src = picture(`hat-${n}`); }
    const b = button(`hat${own ? '' : ' hidden-hat'}`, `hat-${n}`, () => { choose(n); o.wear(n); }, img, own ? null : h('b', 'where', pic('ui_lock'), String(n)));
    b.disabled = !own;
    b.setAttribute('aria-label', n === 0 ? none : own ? o.names[n - 1]! : `In the chest of level ${n}`);
    return { n, b };
  });
  const choose = (n: number) => {
    for (const x of all) x.b.setAttribute('aria-pressed', String(x.n === n));
    name.textContent = n ? o.names[n - 1] ?? '' : o.crown ? 'My crown' : 'No hat';
  };
  choose(o.hats.includes(o.hat) ? o.hat : 0);
  const found = o.names.filter((_, i) => o.hats.includes(i + 1)).length;
  return h('section', 'page corner hats-page', room(o.hand), name,
    h('div', 'panel', h('h2', '', 'My hats', h('small', '', `${found} of ${o.names.length}`)), h('div', 'hat-grid', ...all.map((x) => x.b)),
      h('p', 'tell', found < o.names.length ? 'Each level hides a chest and a key.' : 'You found all hats!'),
      button('big small play', 'corner-back', o.back, 'Done')));
}

/** `put` gets the number of a color, or 0 to take a block away. */
export function statuePage(o: { hand: RoomHand; pick(color: number): void; color: number; clear(): void; back(): void }): HTMLElement {
  const tools = [...HONEY_COLORS.map((_, i) => i + 1), 0].map((n) => {
    const b = button(n ? 'honey-color' : 'honey-color eraser', n ? `color-${n}` : 'eraser', () => { choose(n); o.pick(n); }, n ? h('i') : pic('ui_eraser'));
    if (n) b.style.setProperty('--c', HONEY_COLORS[n - 1]!);
    b.setAttribute('aria-label', n ? `Honey color ${n}` : 'Take blocks away');
    return { n, b };
  });
  const choose = (n: number) => { for (const t of tools) t.b.setAttribute('aria-pressed', String(t.n === n)); };
  choose(o.color);
  const corner = h('div', 'clear-box');
  const rest = () => corner.replaceChildren(button('round', 'statue-clear', ask, pic('ui_bin')));
  const ask = () => corner.replaceChildren(h('p', 'question', 'Take everything away?'), button('big small danger', 'clear-yes', () => { o.clear(); rest(); }, 'Yes'), button('big small', 'clear-no', rest, 'No'));
  rest();
  return h('section', 'page corner statue-page', room(o.hand),
    h('h2', 'ribbon', 'My honey statue'), corner,
    h('div', 'tray', ...tools.map((t) => t.b), button('big small play', 'corner-back', o.back, 'Done')));
}
