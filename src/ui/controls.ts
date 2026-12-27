/** Floating stick on the left, drag to look everywhere else, four buttons in the right corner, and the keyboard. */
import type { Input } from '../sim/types';
import { h, pic, setArt } from './dom';
import { BUTTONS, followThumb, lookTurn, stickValue, type ActionKey } from './logic';

const RADIUS = 72;
const DEAD = 0.12;
/** A finger on a button turns the view only after it has moved this far, so a press does not shake the view. */
const SLOP = 8;
/** Turn of the arrow keys for one step of the game, at 60 steps a second. */
const KEY_TURN = 0.04;

type KeyName = 'left' | 'right' | 'forward' | 'back' | 'turnLeft' | 'turnRight' | ActionKey;

const KEYS: Record<string, KeyName> = {
  KeyA: 'left', KeyD: 'right', KeyW: 'forward', KeyS: 'back',
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  Space: 'up', KeyJ: 'sting', KeyK: 'honey', KeyE: 'grab',
};

const LOOK: Record<ActionKey, [art: string, label: string]> = {
  sting: ['ui_sting', 'Sting'], up: ['ui_fly', 'Up'], honey: ['ui_sticky', 'Honey'], grab: ['ui_grab', 'Grab'],
};

export type GrabState = 'none' | 'take' | 'throw';

export interface Pad {
  el: HTMLElement;
  /** Call once for each step of the game. The collected turn of the view starts again at 0. */
  read(): Input;
  /** Returns true if the key belongs to the pad. `active` is false outside the game. */
  key(e: KeyboardEvent, down: boolean, active: boolean): boolean;
  release(): void;
  setGrab(state: GrabState): void;
  setHoney(shown: boolean, enough: boolean): void;
  setFly(canFly: boolean): void;
  /** The look settings: speed 0.6, 1 or 1.5, and swapped up and down. */
  setLook(speed: number, swapY: boolean): void;
  /** In the side view the arrow keys left and right move the bee, because the view does not turn there. */
  setFlat(on: boolean): void;
  /** The mouse: a turn in points, a held button, and a click that works like a finger. See mouse.ts. */
  turnBy(dx: number, dy: number): void;
  press(key: ActionKey, down: boolean): void;
  land(e: PointerEvent): void;
  lift(id: number): void;
}

interface Finger {
  /** The button that this finger holds, if it landed on one. */
  key: ActionKey | null;
  /** A click of the left mouse button on the view stings. */
  mouse: boolean;
  x: number; y: number;
  moved: number;
}

export function createPad(): Pad {
  const knob = h('div', 'knob');
  const base = h('div', 'base', h('i', 'arrow left'), h('i', 'arrow right'), h('i', 'arrow up'), h('i', 'arrow down'), knob);
  const zone = h('div', 'stickzone', base);
  zone.dataset.testid = 'stick';
  const view = h('div', 'lookzone');

  const buttons = BUTTONS.map(({ key, size, right, bottom }) => {
    const [art, label] = LOOK[key];
    const icon = pic(art, 'icon');
    const b = h('button', `act act-${key}`, h('span', 'face', icon, h('span', 'fallback', label)));
    b.type = 'button';
    b.dataset.testid = `btn-${key}`;
    b.setAttribute('aria-label', label);
    b.style.width = b.style.height = `${size}px`;
    b.style.right = `calc(${right - size / 2}px + var(--sar))`;
    b.style.bottom = `calc(${bottom - size / 2}px + var(--sab))`;
    return { key, el: b, icon };
  });
  const button = (key: ActionKey) => buttons.find((b) => b.key === key)!;
  button('grab').el.hidden = true;
  const el = h('div', 'pad', view, zone, ...buttons.map((b) => b.el));

  let stick: { id: number; cx: number; cy: number; x: number; y: number } | null = null;
  const fingers = new Map<number, Finger>();
  /** The one finger that turns the view. */
  let looker: number | null = null;
  const turn = { x: 0, y: 0 };
  let speed = 1;
  let swapY = false;
  let flat = false;
  /** Buttons that the caught mouse holds. */
  const mouse = new Set<ActionKey>();
  const keys = new Set<string>();
  /** Presses since the last read, so that a very short tap is not lost. */
  const tapped = new Set<KeyName>();

  const keyDown = (name: KeyName) => [...keys].some((code) => KEYS[code] === name);
  const held = (key: ActionKey) => keyDown(key) || mouse.has(key) || [...fingers.values()].some((f) => f.key === key || (key === 'sting' && f.mouse));

  function paint(): void {
    for (const b of buttons) b.el.classList.toggle('pressed', held(b.key));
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
    base.style.top = `${fit(stick.cy, r.top + RADIUS + 16, r.bottom - RADIUS - 16) - r.top}px`;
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
  }

  function capture(target: Element, id: number): void {
    try { target.setPointerCapture(id); } catch { /* the pointer is already gone */ }
  }

  zone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    // A palm that only rests on the stick gives way to the thumb.
    if (stick && (stick.x || stick.y)) return;
    capture(zone, e.pointerId);
    stick = { id: e.pointerId, x: 0, y: 0, cx: e.clientX, cy: e.clientY };
    moveStick(e);
  });
  zone.addEventListener('pointermove', moveStick);
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stick?.id) return;
    stick = null;
    drawStick();
  };

  function land(target: Element, e: PointerEvent, key: ActionKey | null): void {
    e.preventDefault();
    const mouse = e.pointerType === 'mouse';
    if (mouse && e.button !== 0) return;
    capture(target, e.pointerId);
    fingers.set(e.pointerId, { key, mouse: mouse && !key, x: e.clientX, y: e.clientY, moved: 0 });
    if (key) tapped.add(key);
    else {
      if (mouse) tapped.add('sting');
      // A finger on the free view is there to look. It takes over from a thumb on a button.
      const now = looker === null ? undefined : fingers.get(looker);
      if (!now || now.key) looker = e.pointerId;
    }
    paint();
  }

  function drag(e: PointerEvent): void {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    f.moved += Math.hypot(dx, dy);
    if (looker === null && f.moved > SLOP) looker = e.pointerId;
    if (looker !== e.pointerId) return;
    const t = lookTurn(dx, dy, speed, swapY);
    turn.x += t.x;
    turn.y += t.y;
  }

  function lift(id: number): void {
    if (!fingers.delete(id)) return;
    if (looker === id) looker = null;
    paint();
  }
  const lifted = (e: PointerEvent) => lift(e.pointerId);

  view.addEventListener('pointerdown', (e) => land(view, e, null));
  for (const b of buttons) b.el.addEventListener('pointerdown', (e) => land(b.el, e, b.key));
  for (const target of [view, ...buttons.map((b) => b.el)] as HTMLElement[]) {
    target.addEventListener('pointermove', drag);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) target.addEventListener(type, lifted);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(type, endStick);

  /** Lets go of one button, also of the fingers that still rest on it. */
  function drop(key: ActionKey): void {
    for (const f of fingers.values()) if (f.key === key) f.key = null;
    tapped.delete(key);
    paint();
  }

  function show(key: ActionKey, shown: boolean): void {
    const b = button(key).el;
    if (b.hidden === !shown) return;
    b.hidden = !shown;
    if (!shown) drop(key);
  }

  const axis = (v: number) => Math.max(-1, Math.min(1, v));
  const pressed = (key: ActionKey) => held(key) || tapped.has(key);

  return {
    el,
    read() {
      const way = (plus: KeyName, minus: KeyName) => (keyDown(plus) ? 1 : 0) - (keyDown(minus) ? 1 : 0);
      const input: Input = {
        x: axis((stick?.x ?? 0) + way('right', 'left') + (flat ? way('turnRight', 'turnLeft') : 0)),
        // The screen counts y down, the game counts z forward.
        z: axis(way('forward', 'back') - (stick?.y ?? 0)),
        lookX: turn.x + (flat ? 0 : way('turnLeft', 'turnRight') * KEY_TURN * speed),
        lookY: turn.y,
        up: pressed('up'), sting: pressed('sting'), honey: pressed('honey'), grab: pressed('grab'),
      };
      turn.x = turn.y = 0;
      tapped.clear();
      return input;
    },
    key(e, down, active) {
      const name = KEYS[e.code];
      if (!name || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (down && !active) return false;
      if (down) {
        keys.add(e.code);
        if (!e.repeat) tapped.add(name);
      } else keys.delete(e.code);
      paint();
      return true;
    },
    release() {
      stick = null;
      looker = null;
      fingers.clear();
      keys.clear();
      mouse.clear();
      tapped.clear();
      turn.x = turn.y = 0;
      drawStick();
      paint();
    },
    setGrab(state) {
      show('grab', state !== 'none');
      if (state !== 'none') setArt(button('grab').icon, state === 'throw' ? 'ui_throw' : 'ui_grab');
      button('grab').el.classList.toggle('throwing', state === 'throw');
    },
    setHoney(shown, enough) {
      show('honey', shown);
      button('honey').el.classList.toggle('poor', !enough);
    },
    setFly(canFly) {
      setArt(button('up').icon, canFly ? 'ui_fly' : 'ui_jump');
    },
    setLook(s, swap) {
      speed = s;
      swapY = swap;
    },
    setFlat(on) { flat = on; },
    turnBy(dx, dy) {
      const t = lookTurn(dx, dy, speed, swapY);
      turn.x += t.x;
      turn.y += t.y;
    },
    press(key, down) {
      if (down) { mouse.add(key); tapped.add(key); } else mouse.delete(key);
      paint();
    },
    land: (e) => land(view, e, null),
    lift,
  };
}
