/** Small pictures of what the bee has right now, with the time that is left, and a light at the edge of the view. */
import type { Gear, Helper, ItemKind } from '../sim/types';
import { T } from '../sim/tuning';
import { h } from './dom';
import { picture } from './pictures';

const SHOWN = ['key', 'shield', 'super', 'magnet', 'whistle', 'bubble'] as const satisfies readonly ItemKind[];
type Shown = (typeof SHOWN)[number];

export interface Powers { el: HTMLElement; fx: HTMLElement; set(g: Gear, helpers: readonly Helper[]): void; clear(): void }

export function createPowers(): Powers {
  const chips = new Map(SHOWN.map((kind) => {
    const img = h('img'), bar = h('i'), el = h('div', 'power', img, kind === 'key' || kind === 'shield' ? null : h('span', 'left', bar));
    img.alt = ''; el.hidden = true; el.dataset.testid = `power-${kind}`;
    return [kind, { el, img, bar, last: 0 }] as [Shown, { el: HTMLElement; img: HTMLImageElement; bar: HTMLElement; last: number }];
  }));
  const aura = { shield: h('div', 'aura shield'), bubble: h('div', 'aura bubble'), super: h('div', 'aura super') };
  /** `part` is 0 to 1 of the time that is left. */
  const show = (kind: Shown, part: number, seconds = 99) => {
    const c = chips.get(kind)!, v = Math.ceil(Math.max(0, Math.min(1, part)) * 50) / 50;
    if (v !== c.last) {
      c.last = v;
      if (v > 0 && !c.img.src) c.img.src = picture(`item-${kind}`);
      c.el.hidden = v === 0;
      c.bar.style.transform = `scaleX(${v})`;
      if (kind in aura) aura[kind as keyof typeof aura].classList.toggle('on', v > 0);
    }
    c.el.classList.toggle('ending', v > 0 && seconds < 2.5);
  };
  return {
    el: h('div', 'powers', ...[...chips.values()].map((c) => c.el)),
    fx: h('div', 'auras', ...Object.values(aura)),
    set(g, helpers) {
      const left = helpers.reduce((m, x) => Math.max(m, x.left), 0);
      show('key', g.key ? 1 : 0); show('shield', g.shield ? 1 : 0);
      show('super', g.power / T.item.power, g.power); show('magnet', g.magnet / T.item.magnet, g.magnet); show('bubble', g.bubble / T.item.bubble, g.bubble); show('whistle', left / T.item.whistle, left);
    },
    clear() { for (const kind of SHOWN) show(kind, 0); },
  };
}
