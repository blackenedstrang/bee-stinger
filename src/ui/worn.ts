/** The hat of the player on the drawn bees of the pages. */
import { h } from './dom';
import { picture } from './pictures';

export function hatPic(n: number, key = 'hat'): HTMLImageElement {
  const img = h('img');
  img.alt = ''; img.draggable = false;
  const url = picture(`${key}-${n}`);
  if (url) img.src = url;
  return img;
}
/** Puts the hat on a bee of flyingBee(). 0 is no hat. */
export function withHat(bee: HTMLElement, n: number): HTMLElement {
  if (!n) return bee;
  const img = hatPic(n, 'worn');
  img.classList.add('worn');
  bee.append(img);
  return bee;
}
