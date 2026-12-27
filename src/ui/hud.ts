/** Hearts, honey, goal, boss bar, aim ring, pause, and the effects over the view. `set` runs 60 times a second, so it writes only changes. */
import { button, h, pic, setArt } from './dom';
import { heartState } from './logic';
import type { HudState } from './index';
import { viewButton } from './views';
import type { ViewName } from '../core/views';

const HEARTS = 3;
const HONEY_MAX = 100;

export interface Hud {
  /** Above the controls. */
  el: HTMLElement;
  /** Over the view and below the controls, so that the buttons stay readable. */
  fx: HTMLElement;
  set(s: HudState): void;
  /** In the hive there is only pause, Levels, and the honey pots. */
  hive(pots: number | null): void;
  setAim(on: boolean): void;
  /** The place of the aim mark, from 0 to 1. Null is the middle of the screen. */
  setMark(at: { x: number; y: number } | null): void;
  tellView(v: ViewName): void;
  setBlind(v: number): void;
  setFast(v: number): void;
  hurt(): void;
  /** Forgets the old values, so that a new level starts without "lost a heart" effects. */
  clear(): void;
}

function replay(e: Element, cls: string): void {
  e.classList.remove(cls);
  void (e as HTMLElement).offsetWidth;
  e.classList.add(cls);
}

/** Black goo from the top: a sheet with drips, and a few blobs that fly ahead of it. */
const GOO =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 750" preserveAspectRatio="xMidYMin slice">' +
  '<g fill="#14081f">' +
  '<path d="M-200 -50 H1200 V430 C1150 440 1140 560 1095 555 C1050 550 1070 450 1010 440 C950 430 960 640 900 645 C840 650 870 470 800 450 ' +
  'C730 430 740 540 680 535 C630 530 650 440 570 455 C500 470 530 700 455 705 C385 710 420 480 340 470 C270 460 285 575 225 578 C165 580 190 450 110 440 C40 430 50 610 -15 605 C-80 600 -60 420 -200 400 Z"/>' +
  '<circle cx="170" cy="660" r="62"/><circle cx="290" cy="665" r="34"/><circle cx="640" cy="640" r="70"/><circle cx="585" cy="700" r="24"/><circle cx="790" cy="675" r="40"/><circle cx="960" cy="700" r="55"/><circle cx="60" cy="720" r="30"/>' +
  '</g><g fill="#3a2452"><ellipse cx="200" cy="140" rx="70" ry="34" transform="rotate(-25 200 140)"/><ellipse cx="690" cy="270" rx="46" ry="22" transform="rotate(-25 690 270)"/>' +
  '<ellipse cx="620" cy="618" rx="20" ry="11" transform="rotate(-25 620 618)"/><ellipse cx="870" cy="90" rx="30" ry="16" transform="rotate(-25 870 90)"/></g></svg>';

export function createHud(on: { pause(): void; levels(): void; view(): void }): Hud {
  const hearts = Array.from({ length: HEARTS }, () => {
    const img = pic('ui_heart_full');
    const box = h('span', 'heart', img);
    return { box, img };
  });
  const heartRow = h('div', 'hearts', ...hearts.map((x) => x.box));
  const honeyFill = h('i');
  const honeyNum = h('b', '', '0');
  const honey = h('div', 'honey chip', pic('ui_honey'), h('span', 'meter', honeyFill), honeyNum);
  const goalIcon = pic('ui_flower');
  const goalText = h('b');
  const goal = h('div', 'goal chip', goalIcon, goalText);
  const potsNum = h('b');
  const pots = h('div', 'pots chip', pic('ui_pot'), potsNum);
  const bossName = h('b', 'boss-name');
  const bossFill = h('i');
  const bossPips = h('span', 'pips');
  const boss = h('div', 'boss', bossName, h('span', 'bar', bossFill, bossPips));
  const scoreNum = h('b');
  const score = h('div', 'score chip', pic('ui_star'), scoreNum);
  const levels = button('levels-button', 'levels', on.levels, pic('ui_hive'), 'Levels');
  const pause = h('button', 'pause', pic('ui_pause'), h('span', 'fallback', 'II'));
  pause.type = 'button';
  pause.dataset.testid = 'btn-pause';
  pause.setAttribute('aria-label', 'Pause');
  // pointerup, not click: a second finger gets no click while the first thumb holds the stick.
  pause.addEventListener('pointerup', on.pause);
  const view = viewButton(on.view);
  const aim = h('div', 'aim');
  const el = h('div', 'hud', aim,
    h('div', 'corner-left', heartRow, honey, goal, pots), boss, h('div', 'corner-right', score, levels, view.el, pause));

  const blind = h('div', 'blind');
  blind.innerHTML = GOO;
  const speed = h('div', 'speed');
  const hurtEdge = h('div', 'hurt');
  const fx = h('div', 'fx', speed, blind, hurtEdge);
  blind.hidden = speed.hidden = pots.hidden = levels.hidden = true;

  let last: Record<string, unknown> = {};
  const changed = (key: string, v: unknown): boolean => {
    if (last[key] === v) return false;
    last[key] = v;
    return true;
  };
  const unit = (v: number) => Math.round(Math.max(0, Math.min(1, v || 0)) * 100) / 100;

  function clear(): void {
    last = {};
    for (const x of hearts) {
      x.box.classList.remove('lost');
      delete x.box.dataset.state;
    }
    honey.classList.remove('bump');
    hurtEdge.classList.remove('flash');
    aim.classList.remove('on');
    blind.hidden = speed.hidden = true;
    boss.hidden = goal.hidden = score.hidden = true;
    el.classList.remove('has-boss');
  }
  clear();

  return {
    el,
    fx,
    clear,
    hive(count) {
      const inHive = count !== null;
      el.classList.toggle('in-hive', inHive);
      heartRow.hidden = aim.hidden = inHive;
      honey.hidden = inHive;
      pots.hidden = levels.hidden = !inHive;
      if (inHive) potsNum.textContent = String(count);
    },
    setAim(v) {
      if (changed('aim', v)) aim.classList.toggle('on', v);
    },
    setMark(at) {
      // Only whole points count, so a still picture writes nothing.
      const screen = el.parentElement!, x = at ? Math.round(at.x * screen.clientWidth) : -1, y = at ? Math.round(at.y * screen.clientHeight) : -1;
      if (!changed('mark', x * 1e5 + y)) return;
      aim.style.left = at ? `${x}px` : ''; aim.style.top = at ? `${y}px` : '';
    },
    tellView: view.tell,
    setBlind(v) {
      const n = unit(v);
      if (!changed('blind', n)) return;
      blind.hidden = n === 0;
      blind.style.transform = `translateY(${(n - 1) * 100}%)`;
    },
    setFast(v) {
      const n = unit(v);
      if (!changed('fast', n)) return;
      speed.hidden = n === 0;
      speed.style.opacity = String(n);
    },
    hurt() {
      replay(hurtEdge, 'flash');
    },
    set(s) {
      const before = last.hearts as number | undefined;
      if (changed('hearts', s.hearts)) {
        hearts.forEach((x, i) => {
          const state = heartState(s.hearts, i);
          if (x.box.dataset.state === state) return;
          x.box.dataset.state = state;
          setArt(x.img, `ui_heart_${state}`);
          if (before !== undefined && s.hearts < before) replay(x.box, 'lost');
        });
      }
      if (changed('honeyOn', s.honeyOn)) honey.hidden = !s.honeyOn;
      const amount = Math.floor(s.honey);
      const had = last.honey as number | undefined;
      if (changed('honey', amount)) {
        honeyNum.textContent = String(amount);
        honeyFill.style.width = `${Math.min(100, (amount / HONEY_MAX) * 100)}%`;
        if (had !== undefined && amount > had) replay(honey, 'bump');
      }
      if (changed('goalIcon', s.goal?.icon ?? null)) {
        goal.hidden = !s.goal;
        if (s.goal) setArt(goalIcon, `ui_${s.goal.icon}`);
      }
      if (s.goal) {
        // Bears count up to "beaten", flowers and switches count up to what opens the door.
        const text = `${s.goal.now} of ${s.goal.need}`;
        if (changed('goal', text)) {
          goalText.textContent = text;
          goal.classList.toggle('complete', s.goal.now >= s.goal.need);
        }
      }
      if (changed('bossName', s.boss?.name ?? null)) {
        boss.hidden = !s.boss;
        el.classList.toggle('has-boss', !!s.boss);
        bossName.textContent = s.boss?.name ?? '';
      }
      if (s.boss) {
        if (changed('bossNow', s.boss.now)) bossFill.style.width = `${Math.max(0, (s.boss.now / s.boss.max) * 100)}%`;
        if (changed('bossMax', s.boss.max)) bossPips.style.setProperty('--n', String(s.boss.max));
      }
      if (changed('score', s.score)) {
        score.hidden = s.score === null;
        scoreNum.textContent = String(s.score ?? '');
      }
    },
  };
}
