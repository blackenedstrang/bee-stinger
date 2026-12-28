/**
 * The faces of the five buttons. Each one is a thing from the game with a few layers, and only transform and opacity move.
 * So the iPad moves the finished layers and paints nothing again. buttons.css says how they move.
 */
import './buttons.css';
import { h } from './dom';
import type { ActionKey } from './logic';
import { picture } from './pictures';

const O = 'stroke="#3b2314" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
const layer = (cls: string, body: string): string => `<svg class="layer ${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

/** What the Grab button does: take a box, throw it, or open the mirror or the statue in the hive. */
export type GrabState = 'none' | 'take' | 'throw' | 'mirror' | 'statue';

const STING = layer('spike', `<path d="M23 30 L6 4 C5 2 7 1 9 2 L34 20 Z" fill="#fffdf2" ${O}/><path d="M13 9 L30 23" stroke="#ffd34d" stroke-width="3.5" stroke-linecap="round" fill="none"/>`)
  + layer('tail', `<g transform="rotate(-40 32 32)"><path d="M18 24 C20 14 44 14 46 24 C54 34 54 50 44 60 H20 C10 50 10 34 18 24 Z" fill="#ffc52e" ${O}/><path d="M15 29 C24 24 40 24 49 29 L51 37 C40 32 24 32 13 37 Z M12.5 45 C24 40 40 40 51.5 45 L49 53 C40 49 24 49 15 53 Z" fill="#3b2314"/><path d="M21 21 C24 17 29 17 31 18" stroke="#fff3b0" stroke-width="3" stroke-linecap="round" fill="none"/></g>`);
const wing = (q: string) => layer(`wing ${q}`, `<path d="M32 38 C28 14 12 4 5 10 C-1 16 8 34 32 38 Z" fill="#e9fbff" ${O}/><path d="M28 32 C22 20 14 14 9 14 M25 31 C18 26 13 23 9 22" stroke="#8fd3ee" stroke-width="2.2" fill="none" stroke-linecap="round"/>`);
const UP = wing('left') + wing('right')
  + layer('body', `<path d="M23 52 C20 56 20 59 22 61 M41 52 C44 56 44 59 42 61" ${O} fill="none"/><ellipse cx="32" cy="43" rx="14" ry="16" fill="#ffc52e" ${O}/><path d="M19.5 38 C28 34 36 34 44.5 38 L45.8 44 C36 40 28 40 18.2 44 Z M20 51 C28 47 36 47 44 51 L40 57 C34 54.5 30 54.5 24 57 Z" fill="#3b2314"/><circle cx="32" cy="26" r="9.5" fill="#ffc52e" ${O}/><path d="M28 18 C27 13 24 11 21 11 M36 18 C37 13 40 11 43 11" ${O} fill="none"/><circle cx="21" cy="11" r="2.5" fill="#3b2314"/><circle cx="43" cy="11" r="2.5" fill="#3b2314"/>`)
  + layer('arrow-up', `<path d="M32 1 L43 13 H36.5 V21 H27.5 V13 H21 Z" fill="#fff" ${O}/>`);
/** The inside of the pot is 28 units high. The honey layer moves down by the part that is missing. */
const HONEY = layer('back', `<path d="M15 17 H49 L47 22 C57 28 59 46 50 55 C45 60 19 60 14 55 C5 46 7 28 17 22 Z" fill="#7a3f12"/>`)
  + `<span class="pot-clip"><span class="level"><svg class="wave" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 64" preserveAspectRatio="none"><path d="M0 6 C10 0 22 0 32 6 C42 12 54 12 64 6 C74 0 86 0 96 6 C106 12 118 12 128 6 V64 H0 Z" fill="#ffb21f"/><path d="M0 6 C10 0 22 0 32 6 C42 12 54 12 64 6 C74 0 86 0 96 6 C106 12 118 12 128 6" stroke="#ffe27a" stroke-width="4" fill="none"/></svg></span></span>`
  + layer('pot', `<path d="M15 17 H49 L47 22 C57 28 59 46 50 55 C45 60 19 60 14 55 C5 46 7 28 17 22 Z" fill="none" stroke="#3b2314" stroke-width="7"/><path d="M15 17 H49 L47 22 C57 28 59 46 50 55 C45 60 19 60 14 55 C5 46 7 28 17 22 Z" fill="none" stroke="#e08a4a" stroke-width="3"/><rect x="12" y="9" width="40" height="10" rx="5" fill="#e08a4a" ${O}/><path d="M14 33 C14 30 15 28 17 27" stroke="#fff" stroke-width="3.5" stroke-linecap="round" fill="none" opacity="0.9"/>`);
const finger = (cls: string, d: string): string => layer(`finger ${cls}`, `<path d="${d}" fill="#ffd34d" ${O}/>`);
const GRAB = `<span class="thing"><img alt="" draggable="false"></span>`
  + finger('one', 'M22 40 C14 30 10 20 14 15 C19 11 25 20 29 34 Z') + finger('two', 'M27 36 C24 22 25 10 31 9 C37 9 38 22 36 36 Z') + finger('three', 'M34 35 C38 22 44 13 49 15 C54 19 49 31 42 41 Z')
  + layer('palm', `<path d="M17 42 C20 32 44 31 47 42 C50 53 42 61 32 61 C22 61 14 53 17 42 Z" fill="#ffd34d" ${O}/><ellipse cx="32" cy="48" rx="8" ry="6" fill="#ff9f8a"/><path d="M22 59 C28 63 36 63 42 59" stroke="#3b2314" stroke-width="4" fill="none" stroke-linecap="round"/>`);

/** Three bricks of honey. The top one drops into its place. */
const brick = (x: number, y: number) => `<path d="M${x} ${y + 4} L${x + 5} ${y} H${x + 25} L${x + 29} ${y + 4} V${y + 16} L${x + 25} ${y + 20} H${x + 5} L${x} ${y + 16} Z" fill="#ffb21f" ${O}/><path d="M${x + 6} ${y + 6} H${x + 16}" stroke="#fff3b0" stroke-width="3.5" stroke-linecap="round"/>`;
const BUILD = layer('low', brick(2, 39) + brick(33, 39)) + layer('brick', brick(17.5, 17)) + layer('plus', `<path d="M47 2 H54 V9 H61 V16 H54 V23 H47 V16 H40 V9 H47 Z" fill="#fff" ${O}/>`);

const FACES: Record<ActionKey, string> = { sting: STING, up: UP, honey: HONEY, grab: GRAB, build: BUILD };
/** The colors of the drops that jump out of a button. */
const DROPS: Record<ActionKey, string> = { sting: '#ff7a4a', up: '#dff8ff', honey: '#ffb21f', grab: '#ffd34d', build: '#ffb21f' };
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

export interface Face {
  el: HTMLElement;
  /** Squash, and a splash of small drops. Call it in the same moment as the touch. */
  splash(): void;
  /** 0 to 100, only for the Honey button. */
  setHoney(amount: number): void;
  setGrab(state: GrabState): void;
}

export function makeFace(key: ActionKey): Face {
  const toy = h('span', `toy toy-${key}`);
  toy.innerHTML = FACES[key];
  const drops = Array.from({ length: 7 }, () => { const d = h('i', 'drop'); d.style.setProperty('--drop', DROPS[key]); return d; });
  const el = h('span', 'face', h('span', 'splash', ...drops), h('span', 'skin'), toy);
  const level = toy.querySelector<HTMLElement>('.level'), wave = toy.querySelector<HTMLElement>('.wave'), thing = toy.querySelector<HTMLImageElement>('.thing img');
  let shown = -1;
  return {
    el,
    splash() {
      if (calm.matches) return;
      const turn = Math.random() * 6;
      drops.forEach((d, i) => {
        const a = turn + (i / drops.length) * Math.PI * 2, far = 56 + (i % 3) * 11, x = Math.cos(a) * far, y = Math.sin(a) * far;
        d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${x}%,${y}%) scale(1)`, opacity: 1, offset: 0.75 }, { transform: `translate(${x * 1.15}%,${y * 1.15 + 16}%) scale(0.4)`, opacity: 0 }], { duration: 450, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' });
      });
    },
    setHoney(amount) {
      const v = Math.round(Math.max(0, Math.min(100, amount)));
      if (v === shown || !level || !wave) return;
      // The honey moves in the pot each time the amount changes.
      if (shown >= 0 && !calm.matches) wave.animate([{ rotate: '0deg' }, { rotate: v < shown ? '-9deg' : '7deg', offset: 0.25 }, { rotate: v < shown ? '5deg' : '-4deg', offset: 0.6 }, { rotate: '0deg' }], { duration: 700, easing: 'ease-out' });
      shown = v;
      level.style.transform = `translateY(${92 - v * 0.86}%)`;
    },
    setGrab(state) {
      if (!thing || el.dataset.grab === state) return;
      el.dataset.grab = state;
      el.classList.toggle('place', state === 'mirror' || state === 'statue');
      const url = state === 'none' ? '' : picture({ take: 'box', throw: 'box', mirror: 'hat-3', statue: 'blocks' }[state]);
      if (url) thing.src = url;
    },
  };
}
