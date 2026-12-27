/** The parts of the HTML layer that change the view: the camera button, the choice in the settings, and the list of keys for a PC. */
import './views.css';
import { VIEWS, type ViewName } from '../core/views';
import { button, h, pic } from './dom';

export const VIEW_NAMES: Record<ViewName, string> = { eyes: 'Bee eyes', behind: 'Behind', side: 'Side' };

export interface ViewButton { el: HTMLElement; /** Shows the name of the view for a moment. */ tell(v: ViewName): void }
/** The round button next to the pause button. It is not one of the action buttons, so nobody presses it by accident in a fight. */
export function viewButton(onTap: () => void): ViewButton {
  const name = h('span', 'view-name'), b = h('button', 'view-button', pic('ui_view'), h('span', 'fallback', 'View'));
  b.type = 'button'; b.dataset.testid = 'btn-view'; b.setAttribute('aria-label', 'Change the view');
  // pointerup, not click: a second finger gets no click while the first thumb holds the stick.
  b.addEventListener('pointerup', onTap);
  name.hidden = true;
  let timer = 0;
  return {
    el: h('div', 'view-box', b, name),
    tell(v) {
      clearTimeout(timer); name.textContent = VIEW_NAMES[v]; name.hidden = true; void name.offsetWidth; name.hidden = false;
      timer = window.setTimeout(() => { name.hidden = true; }, 1300);
    },
  };
}

/** The same choice in the settings. */
export function viewRow(now: ViewName, on: (v: ViewName) => void): HTMLElement {
  const pills = VIEWS.map((v) => {
    const b = button('pill normal', `view-${v}`, () => { for (const p of pills) p.setAttribute('aria-pressed', String(p === b)); on(v); }, VIEW_NAMES[v]);
    b.setAttribute('aria-pressed', String(v === now));
    return b;
  });
  return h('div', 'switch look-speed view-row', h('strong', '', 'View'), h('div', 'mode-switch', ...pills));
}

const KEYS: [string, string][] = [
  ['Mouse', 'look'], ['Left button', 'sting'], ['Right button', 'honey'], ['Hold right button', 'shapes, 1 2 3'], ['Wheel', 'camera near or far'],
  ['W A S D', 'move'], ['Space', 'fly up, jump'], ['E', 'box'], ['V', 'next view'], ['Esc', 'pause'],
];
/** What the keys and the mouse do. The pause page shows it only on a PC. */
export function pcKeys(): HTMLElement {
  const e = h('div', 'pc-keys', ...KEYS.map(([key, what]) => h('span', '', h('b', '', key), ` ${what}`)));
  e.dataset.testid = 'pc-keys';
  return e;
}

