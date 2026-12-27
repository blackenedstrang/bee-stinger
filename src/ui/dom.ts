import { ART } from '../art';
import { audio } from '../audio';
import { ICONS } from './icons';

/** Data URL of a picture, or '' if the key is missing. */
export function artUrl(key: string): string {
  const svg = ICONS[key] ?? ART[key]?.svg;
  return svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}` : '';
}

export function h<T extends keyof HTMLElementTagNameMap>(
  tag: T, cls = '', ...children: (Node | string | null)[]
): HTMLElementTagNameMap[T] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const c of children) if (c !== null) e.append(c);
  return e;
}

export function setArt(img: HTMLImageElement, key: string): void {
  if (img.dataset.art === key) return;
  img.dataset.art = key;
  const url = artUrl(key);
  if (url) img.src = url;
  else img.removeAttribute('src');
  img.hidden = !url;
}

export function pic(key: string, cls = ''): HTMLImageElement {
  const img = h('img', cls);
  img.alt = '';
  img.draggable = false;
  setArt(img, key);
  return img;
}

/** A bee picture has no wings, so two flapping wings go behind it. */
export function flyingBee(key: string, cls = ''): HTMLSpanElement {
  return h('span', `flying ${cls}`, pic('bee_wing', 'wing wing-back'), pic('bee_wing', 'wing wing-front'), pic(key, 'body'));
}

export function button(cls: string, testId: string, onTap: () => void, ...children: (Node | string | null)[]): HTMLButtonElement {
  const b = h('button', cls, ...children);
  b.type = 'button';
  if (testId) b.dataset.testid = testId;
  const run = () => {
    b.blur();
    audio.sfx('tap');
    onTap();
  };
  if (testId === 'play') {
    // Safari starts the sound only inside a real click.
    b.addEventListener('click', run);
    return b;
  }
  // Safari sends no click while another finger is on the screen. So the button listens to the finger itself.
  let finger = -1;
  b.addEventListener('pointerdown', (e) => { finger = e.pointerId; });
  b.addEventListener('pointercancel', () => { finger = -1; });
  b.addEventListener('pointerup', (e) => {
    if (e.pointerId !== finger) return;
    finger = -1;
    const r = b.getBoundingClientRect();
    if (!b.disabled && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) run();
  });
  b.addEventListener('click', (e) => { if (e.detail === 0) run(); });
  return b;
}
