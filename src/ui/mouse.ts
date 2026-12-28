/**
 * The mouse of a PC. A click into the game catches the mouse, and then its movement turns the view without a held button.
 * If the browser refuses to catch it, the click stings and a drag turns the view, as without this file.
 */
import { wheelPoints } from '../core/views';
import type { Pad } from './controls';

/** The mouse turns the view a little slower than a finger, because a hand moves it faster. */
export const MOUSE_SPEED = 0.6;
/** Some systems report a wild jump after the mouse was caught. */
const JUMP = 260;

export interface Mouse {
  /** Lets the mouse go, for a menu. The game does not pause because of it. */
  free(): void;
  /** Catches the mouse again after a pause, if it was caught before. */
  again(): void;
  readonly caught: boolean;
  /** True after the first use of a mouse. */
  readonly used: boolean;
}

export function createMouse(o: { play: HTMLElement; pad: Pad; playing(): boolean; lost(): void; wheel(points: number): void }): Mouse {
  const { pad } = o, body = document.body;
  let caught = false, freeing = false, used = false, before = false;
  /** The click that asks for the mouse. */
  let click: { e: PointerEvent; up: boolean } | null = null;

  function refused(): void {
    const c = click;
    click = null;
    if (!c || !o.playing()) return;
    if (c.e.button === 2) { pad.press('honey', true); if (c.up) pad.press('honey', false); return; }
    pad.land(c.e);
    if (c.up) pad.lift(c.e.pointerId);
  }
  function ask(): boolean {
    if (typeof body.requestPointerLock !== 'function') return false;
    try {
      // Old browsers return nothing and send only the event.
      const r = body.requestPointerLock() as unknown;
      if (r instanceof Promise) r.catch(refused);
    } catch { return false; }
    return true;
  }

  o.play.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    used = true;
    // The open wheel wants a click on a picture.
    if (!o.playing() || caught || pad.choosing || !(e.target instanceof Element) || !e.target.closest('.lookzone, .stickzone')) return;
    if (e.button !== 0 && e.button !== 2) return;
    click = { e, up: false };
    e.preventDefault(); e.stopPropagation();
    if (!ask()) refused();
  }, true);
  document.addEventListener('pointerup', (e) => { if (click && e.pointerId === click.e.pointerId) click.up = true; }, true);
  document.addEventListener('pointerlockerror', refused);
  document.addEventListener('pointerlockchange', () => {
    const now = document.pointerLockElement === body;
    if (now === caught) return;
    caught = now;
    if (now) { click = null; if (!o.playing()) document.exitPointerLock(); return; }
    pad.press('sting', false); pad.press('honey', false, true);
    const byGame = freeing;
    freeing = false;
    // The player pressed Esc, or another window came to the front.
    if (!byGame && o.playing()) { before = true; o.lost(); }
  });
  document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') used = true; }, { passive: true });
  document.addEventListener('mousemove', (e) => {
    if (!caught) return;
    const fit = (v: number) => Math.max(-JUMP, Math.min(JUMP, v)) * MOUSE_SPEED;
    pad.turnBy(fit(e.movementX), fit(e.movementY));
  });
  const press = (e: MouseEvent, down: boolean) => {
    if (e.button !== 0 && e.button !== 2) return;
    // A right button without a caught mouse can only be the refused click.
    if (!caught && (down || e.button === 0)) return;
    pad.press(e.button === 0 ? 'sting' : 'honey', down);
  };
  document.addEventListener('mousedown', (e) => press(e, true));
  document.addEventListener('mouseup', (e) => press(e, false));
  document.addEventListener('wheel', (e) => {
    // While the player chooses a shape, the camera stays.
    if (!o.playing() || e.ctrlKey || pad.choosing) return;
    used = true;
    o.wheel(wheelPoints(e.deltaY, e.deltaMode));
  }, { passive: true });

  return {
    free() { click = null; if (!caught) return; before = freeing = true; document.exitPointerLock(); },
    again() { if (before) { before = false; ask(); } },
    get caught() { return caught; },
    get used() { return used; },
  };
}
