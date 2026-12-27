/** Touch stick, three buttons and the keyboard. All of them write into one Controls object. */
import { h, pic, setArt } from './dom';
import { followThumb, slideTarget, stickValue, type ButtonSpot } from './logic';
import type { Controls } from './index';

const RADIUS = 72;
const DEAD = 0.12;
type Key = 'up' | 'sting' | 'sticky';

const KEYS: Record<string, 'left' | 'right' | 'down' | Key> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'up', KeyW: 'up', Space: 'up', KeyJ: 'sting', KeyX: 'sting', KeyK: 'sticky', KeyC: 'sticky',
};

export interface Pad {
  el: HTMLElement;
  controls: Controls;
  release(): void;
  /** Returns true if the key belongs to the pad. `active` is false outside the game. */
  key(e: KeyboardEvent, down: boolean, active: boolean): boolean;
  setIcons(canFly: boolean, shooting: boolean): void;
  setSticky(shown: boolean, enough: boolean): void;
}

export function createPad(): Pad {
  const controls: Controls = { x: 0, y: 0, up: false, sting: false, sticky: false };

  const knob = h('div', 'knob');
  const base = h('div', 'base', h('i', 'arrow left'), h('i', 'arrow right'), knob);
  const zone = h('div', 'stickzone', base);
  zone.dataset.testid = 'stick';

  const make = (key: Key, art: string, label: string) => {
    const icon = pic(art, 'icon');
    const b = h('button', `act act-${key}`, h('span', 'face', icon, h('span', 'fallback', label)));
    b.type = 'button';
    b.dataset.testid = `btn-${key}`;
    b.setAttribute('aria-label', label);
    return { key, el: b, icon };
  };
  const buttons = [make('up', 'ui_fly', 'Up'), make('sting', 'ui_sting', 'Sting'), make('sticky', 'ui_sticky', 'Honey')];
  const el = h('div', 'pad', zone, ...buttons.map((b) => b.el));

  let stick: { id: number; cx: number; cy: number; x: number; y: number } | null = null;
  const held = new Map<number, { home: Key; now: Key | null }>();
  const keys = new Set<string>();

  function update(): void {
    let x = stick?.x ?? 0;
    let y = stick?.y ?? 0;
    const down: Record<string, boolean> = {};
    for (const code of keys) down[KEYS[code]] = true;
    x += (down.right ? 1 : 0) - (down.left ? 1 : 0);
    y += down.down ? 1 : 0;
    controls.x = Math.max(-1, Math.min(1, x));
    controls.y = Math.max(-1, Math.min(1, y));
    const touched = new Set([...held.values()].map((p) => p.now));
    for (const b of buttons) {
      const on = touched.has(b.key) || !!down[b.key];
      controls[b.key] = on;
      b.el.classList.toggle('pressed', on);
    }
  }

  // The base and the knob are placed relative to the zone. Without a thumb, the style sheet sets the resting place.
  function drawStick(): void {
    zone.classList.toggle('active', !!stick);
    if (!stick) {
      base.style.left = base.style.top = knob.style.transform = '';
      return;
    }
    const r = zone.getBoundingClientRect();
    // Only the picture stays inside of the screen. The centre is where the thumb landed.
    const fit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    base.style.left = `${fit(stick.cx, r.left + RADIUS + 16, r.right - RADIUS) - r.left}px`;
    base.style.top = `${fit(stick.cy, r.top + RADIUS, r.bottom - RADIUS - 16) - r.top}px`;
  }

  function moveStick(e: PointerEvent): void {
    if (!stick || e.pointerId !== stick.id) return;
    const c = followThumb(stick.cx, stick.cy, e.clientX, e.clientY, RADIUS);
    stick.cx = c.x;
    stick.cy = c.y;
    const v = stickValue(e.clientX - c.x, e.clientY - c.y, RADIUS, DEAD);
    stick.x = v.x;
    stick.y = v.y;
    drawStick();
    knob.style.transform = `translate(${e.clientX - c.x}px, ${e.clientY - c.y}px)`;
    update();
  }

  function capture(target: Element, id: number): void {
    try { target.setPointerCapture(id); } catch { /* the pointer is already gone */ }
  }

  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // A palm that only rests on the stick gives way to the thumb.
    if (stick && (stick.x || stick.y)) return;
    capture(zone, e.pointerId);
    stick = {
      id: e.pointerId, x: 0, y: 0,
      cx: e.clientX, cy: e.clientY,
    };
    moveStick(e);
  });
  zone.addEventListener('pointermove', moveStick);
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stick?.id) return;
    stick = null;
    drawStick();
    update();
  };

  const spots = (): ButtonSpot<Key>[] => buttons.filter((b) => !b.el.hidden).map((b) => {
    const r = b.el.getBoundingClientRect();
    return { key: b.key, x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 };
  });
  const endButton = (e: PointerEvent) => {
    if (held.delete(e.pointerId)) update();
  };

  for (const b of buttons) {
    b.el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      capture(b.el, e.pointerId);
      held.set(e.pointerId, { home: b.key, now: b.key });
      update();
    });
    b.el.addEventListener('pointermove', (e) => {
      const p = held.get(e.pointerId);
      if (!p) return;
      const now = slideTarget(e.clientX, e.clientY, p.now, p.home, spots());
      if (now !== p.now) {
        p.now = now;
        update();
      }
    });
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    zone.addEventListener(type, endStick);
    for (const b of buttons) b.el.addEventListener(type, endButton);
  }

  return {
    el,
    controls,
    release() {
      stick = null;
      held.clear();
      keys.clear();
      drawStick();
      update();
    },
    key(e, down, active) {
      if (!KEYS[e.code] || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (down && !active) return false;
      if (down) keys.add(e.code);
      else keys.delete(e.code);
      update();
      return true;
    },
    setIcons(canFly, shooting) {
      setArt(buttons[0].icon, canFly ? 'ui_fly' : 'ui_jump');
      setArt(buttons[1].icon, shooting ? 'ui_shoot' : 'ui_sting');
      buttons[1].el.classList.toggle('shooting', shooting);
    },
    setSticky(shown, enough) {
      const b = buttons[2].el;
      b.classList.toggle('poor', !enough);
      if (b.hidden === !shown) return;
      b.hidden = !shown;
      if (!shown) {
        for (const [id, p] of held) if (p.home === 'sticky') held.delete(id);
        update();
      }
    },
  };
}
