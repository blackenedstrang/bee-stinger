/** Floating stick on the left, drag to look everywhere else, five buttons in the right corner, and the keyboard. */
import { T } from '../sim/tuning';
import type { Input, ShapeKind, Theme } from '../sim/types';
import { makeFace, type GrabState } from './buttons';
import { h } from './dom';
import { BUILD_MS, BUTTONS, followThumb, HOLD_LATE, HOLD_MS, HOLD_SLOP, lookTurn, stickValue, wheelPush, WHEEL, type ActionKey } from './logic';
import { createWheel } from './wheel';

const RADIUS = 72;
const DEAD = 0.12;
/** A finger on a button turns the view only after it has moved this far, so a press does not shake the view. */
const SLOP = 8;
/** The caught mouse has no finger, so its hold on Honey has this number. Real pointers count from 0. */
const MOUSE = -1;
/** Turn of the arrow keys for one step of the game, at 60 steps a second. */
const KEY_TURN = 0.04;

type KeyName = 'left' | 'right' | 'forward' | 'back' | 'turnLeft' | 'turnRight' | ActionKey;

const KEYS: Record<string, KeyName> = {
  KeyA: 'left', KeyD: 'right', KeyW: 'forward', KeyS: 'back',
  ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight',
  Space: 'up', KeyJ: 'sting', KeyK: 'honey', KeyE: 'grab', KeyB: 'build',
};

/** After B, or with K or the right mouse button held, these choose a shape of honey. */
const DIGITS: Record<string, ShapeKind> = { Digit1: 'wall', Digit2: 'step', Digit3: 'bear', Numpad1: 'wall', Numpad2: 'step', Numpad3: 'bear' };

const LABEL: Record<ActionKey, string> = { sting: 'Sting', up: 'Up', honey: 'Honey', grab: 'Grab', build: 'Build' };

export type { GrabState } from './buttons';

export interface Pad {
  el: HTMLElement;
  /** Call once for each step of the game. The collected turn of the view starts again at 0. */
  read(): Input;
  /** Returns true if the key belongs to the pad. `active` is false outside the game. */
  key(e: KeyboardEvent, down: boolean, active: boolean): boolean;
  release(): void;
  setGrab(state: GrabState): void;
  /** `amount` is 0 to 100. The pot on the button shows it. */
  setHoney(shown: boolean, enough: boolean, amount?: number): void;
  /** The buttons take a little of the color of each world. */
  setWorld(theme: Theme): void;
  /** The shape under the thumb does not fit where the bee looks. */
  setBlocked(blocked: boolean): void;
  setFly(canFly: boolean): void;
  /** The look settings: speed 0.6, 1 or 1.5, and swapped up and down. */
  setLook(speed: number, swapY: boolean): void;
  /** In the side view the arrow keys left and right move the bee, because the view does not turn there. */
  setFlat(on: boolean): void;
  /** The mouse: a turn in points, a held button, and a click that works like a finger. See mouse.ts. */
  turnBy(dx: number, dy: number): void;
  /** `cancelled`: the browser took the mouse away, so a held Honey button does nothing. */
  press(key: ActionKey, down: boolean, cancelled?: boolean): void;
  /** The wheel of honey shapes is open. */
  readonly choosing: boolean;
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
    const label = LABEL[key], face = makeFace(key);
    const b = h('button', `act act-${key}`, face.el);
    b.type = 'button';
    b.dataset.testid = `btn-${key}`;
    b.setAttribute('aria-label', label);
    b.style.width = b.style.height = `${size}px`;
    b.style.right = `calc(${right - size / 2}px + var(--sar))`;
    b.style.bottom = `calc(${bottom - size / 2}px + var(--sab))`;
    return { key, el: b, face };
  });
  const button = (key: ActionKey) => buttons.find((b) => b.key === key)!;
  button('grab').el.hidden = true;
  const wheel = createWheel({ wall: T.sculpt.wall.cost, step: T.sculpt.step.cost, bear: T.sculpt.bear.cost }, () => ({ width: el.clientWidth, height: el.clientHeight }));
  const el = h('div', 'pad', view, zone, ...buttons.map((b) => b.el), wheel.el);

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

  /** The press of the Honey button that can still open the wheel. `id` is the finger, MOUSE for the right mouse button, or null for the key K. */
  let hold: { id: number | null; at: number; x: number; y: number; moved: number } | null = null;
  /** The Build button opened the wheel, and it waits for a tap on a picture. `finger` still rests on the button. */
  let build: { at: number; finger: number | null } | null = null;
  let place: ShapeKind | null = null;
  /** Where the caught mouse points on the wheel, seen from its middle. */
  const push = { x: 0, y: 0 };
  function startHold(id: number | null, x: number, y: number): void { hold ??= { id, at: performance.now(), x, y, moved: 0 }; }
  /** A short press throws honey, and a long one places the chosen shape. */
  function endHold(id: number | null, cancelled = false): void {
    if (!hold || hold.id !== id) return;
    // A child often presses a little too long. The wheel that opened just now and got no choice is still a short press.
    const short = !wheel.shown || (!wheel.choice && performance.now() - hold.at < HOLD_LATE);
    if (!cancelled) { if (short) tapped.add('honey'); else place = wheel.choice; }
    hold = null;
    wheel.close();
  }
  function openWheel(): void {
    if (!hold || wheel.shown || button('honey').el.hidden) return;
    const r = el.getBoundingClientRect(), b = button('honey').el.getBoundingClientRect();
    push.x = push.y = 0;
    if (hold.id === null || hold.id === MOUSE) wheel.open(b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top); else wheel.open(hold.x - r.left, hold.y - r.top);
    // This thumb now moves over the wheel. It does not turn the view.
    if (looker === hold.id) looker = null;
  }

  const least = Math.min(T.sculpt.wall.cost, T.sculpt.step.cost, T.sculpt.bear.cost);
  /** Opens the wheel, or closes it if it is open. */
  function startBuild(finger: number | null): void {
    if (build) { endBuild(false); return; }
    if (button('build').el.hidden) return;
    hold = null;
    const r = el.getBoundingClientRect(), b = button('build').el.getBoundingClientRect();
    push.x = push.y = 0;
    build = { at: performance.now(), finger };
    wheel.open(b.left + b.width / 2 - r.left, b.top + b.height / 2 - r.top);
    if (looker === finger) looker = null;
  }
  function endBuild(take: boolean): void {
    if (!build) return;
    if (take && wheel.choice) place = wheel.choice;
    build = null;
    wheel.close();
  }
  const over = (e: PointerEvent) => { const r = el.getBoundingClientRect(); wheel.move(e.clientX - r.left, e.clientY - r.top); };

  const keyDown = (name: KeyName) => [...keys].some((code) => KEYS[code] === name);
  const held = (key: ActionKey) => keyDown(key) || mouse.has(key) || [...fingers.values()].some((f) => f.key === key || (key === 'sting' && f.mouse));

  function paint(): void {
    for (const b of buttons) { const on = held(b.key); if (on && !b.el.classList.contains('pressed')) b.face.splash(); b.el.classList.toggle('pressed', on); }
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
    if (build) {
      // A tap on a picture builds it. A tap next to the pictures closes the wheel and does nothing else.
      const r = el.getBoundingClientRect();
      wheel.tap(e.clientX - r.left, e.clientY - r.top);
      const none = !wheel.choice;
      endBuild(true);
      // Another button still does its own work.
      if (!none || !key || key === 'build') return;
    }
    capture(target, e.pointerId);
    fingers.set(e.pointerId, { key, mouse: mouse && !key, x: e.clientX, y: e.clientY, moved: 0 });
    if (key === 'honey') startHold(e.pointerId, e.clientX, e.clientY);
    else if (key === 'build') startBuild(e.pointerId);
    else if (key) tapped.add(key);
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
    // The player can also slide from the button to a picture and let go there.
    if (build?.finger === e.pointerId) { over(e); return; }
    if (hold?.id === e.pointerId) {
      if (wheel.shown) { const r = el.getBoundingClientRect(); wheel.move(e.clientX - r.left, e.clientY - r.top); return; }
      hold.x = e.clientX; hold.y = e.clientY;
      // The thumb goes away before the wheel opens: the player throws honey and looks around.
      if (f.moved > HOLD_SLOP) endHold(e.pointerId);
    }
    if (looker === null && f.moved > SLOP) looker = e.pointerId;
    if (looker !== e.pointerId) return;
    const t = lookTurn(dx, dy, speed, swapY);
    turn.x += t.x;
    turn.y += t.y;
  }

  function lift(id: number, cancelled = false): void {
    if (!fingers.delete(id)) return;
    endHold(id, cancelled);
    if (build && build.finger === id) { if (wheel.choice || cancelled) endBuild(!cancelled); else build.finger = null; }
    if (looker === id) looker = null;
    paint();
  }
  const lifted = (e: PointerEvent) => lift(e.pointerId, e.type !== 'pointerup');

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
    if (key === 'honey') { hold = null; wheel.close(); }
    if (key === 'build') endBuild(false);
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
      if (hold && performance.now() - hold.at >= HOLD_MS) openWheel();
      if (build && performance.now() - build.at > BUILD_MS) endBuild(false);
      const way = (plus: KeyName, minus: KeyName) => (keyDown(plus) ? 1 : 0) - (keyDown(minus) ? 1 : 0);
      const input: Input = {
        x: axis((stick?.x ?? 0) + way('right', 'left') + (flat ? way('turnRight', 'turnLeft') : 0)),
        // The screen counts y down, the game counts z forward.
        z: axis(way('forward', 'back') - (stick?.y ?? 0)),
        lookX: turn.x + (flat ? 0 : way('turnLeft', 'turnRight') * KEY_TURN * speed),
        lookY: turn.y,
        up: pressed('up'), sting: pressed('sting'), honey: tapped.has('honey'), grab: pressed('grab'),
        ...(wheel.shown ? { wheel: wheel.choice ?? 'open' } : {}), ...(place ? { place } : {}),
      };
      place = null;
      turn.x = turn.y = 0;
      tapped.clear();
      return input;
    },
    key(e, down, active) {
      const shape = DIGITS[e.code];
      if (shape) {
        if (down && active && build) { wheel.pick(shape); endBuild(true); return true; }
        if (!down || !active || !hold || (hold.id !== null && hold.id !== MOUSE)) return false;
        openWheel(); wheel.pick(shape);
        // The mouse goes on from the chosen picture.
        const p = WHEEL.places.find((q) => q.kind === shape)!; push.x = p.x; push.y = p.y;
        return true;
      }
      const name = KEYS[e.code];
      if (!name || e.ctrlKey || e.metaKey || e.altKey) return false;
      if (down && !active) return false;
      if (down) {
        keys.add(e.code);
        if (e.repeat) { /* the first one counts */ } else if (name === 'honey') startHold(null, 0, 0); else if (name === 'build') startBuild(null); else tapped.add(name);
      } else { keys.delete(e.code); if (name === 'honey') endHold(null); }
      paint();
      return true;
    },
    release() {
      stick = null;
      looker = null;
      hold = null; build = null; place = null; wheel.close();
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
      if (state !== 'none') button('grab').face.setGrab(state);
      button('grab').el.classList.toggle('throwing', state === 'throw');
    },
    setHoney(shown, enough, amount = 0) {
      show('honey', shown);
      show('build', shown);
      button('build').el.classList.toggle('poor', amount < least);
      button('honey').el.classList.toggle('poor', !enough);
      button('sting').el.classList.toggle('empty', shown && amount < T.sting.cost);
      button('honey').face.setHoney(amount);
      wheel.setHoney(amount);
    },
    setBlocked(blocked) { wheel.setBlocked(blocked); },
    setWorld(theme) { el.dataset.world = theme; },
    setFly(canFly) {
      button('up').el.classList.toggle('jump', !canFly);
    },
    setLook(s, swap) {
      speed = s;
      swapY = swap;
    },
    setFlat(on) { flat = on; },
    turnBy(dx, dy) {
      // The mouse moves over the wheel, and the view stands still.
      if ((build || hold?.id === MOUSE) && wheel.shown) { const p = wheelPush(push.x + dx, push.y + dy); push.x = p.x; push.y = p.y; wheel.push(p.x, p.y); return; }
      const t = lookTurn(dx, dy, speed, swapY);
      turn.x += t.x;
      turn.y += t.y;
    },
    press(key, down, cancelled) {
      // A click of the caught mouse takes the picture that it points to.
      if (build && down) { endBuild(key === 'sting'); return; }
      if (!down) { if (mouse.delete(key) && key === 'honey') endHold(MOUSE, cancelled); }
      else { mouse.add(key); if (key === 'honey') startHold(MOUSE, 0, 0); else tapped.add(key); }
      paint();
    },
    get choosing() { return wheel.shown; },
    land: (e) => land(view, e, null),
    lift,
  };
}
