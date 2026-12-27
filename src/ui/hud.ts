/** Hearts, honey, goal, boss bar, score and pause button. `set` runs 60 times a second, so it writes only changes. */
import { TUNING } from '../core/tuning';
import { h, pic, setArt } from './dom';
import { heartState } from './logic';
import type { HudState } from './index';

export interface Hud {
  el: HTMLElement;
  set(s: HudState): void;
  /** Forgets the old values, so that a new level starts without "lost a heart" effects. */
  clear(): void;
}

function replay(e: Element, cls: string): void {
  e.classList.remove(cls);
  void (e as HTMLElement).offsetWidth;
  e.classList.add(cls);
}

export function createHud(onPause: () => void): Hud {
  const hearts = Array.from({ length: TUNING.bee.maxHearts }, () => {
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
  const bossName = h('b', 'boss-name');
  const bossFill = h('i');
  const bossPips = h('span', 'pips');
  const boss = h('div', 'boss', bossName, h('span', 'bar', bossFill, bossPips));
  const scoreNum = h('b');
  const score = h('div', 'score chip', pic('ui_star'), scoreNum);
  const pause = h('button', 'pause', pic('ui_pause'), h('span', 'fallback', 'II'));
  pause.type = 'button';
  pause.dataset.testid = 'btn-pause';
  pause.setAttribute('aria-label', 'Pause');
  // pointerup, not click: a second finger gets no click while the first thumb holds the stick.
  pause.addEventListener('pointerup', onPause);
  const el = h('div', 'hud', h('div', 'corner-left', heartRow, honey, goal), boss, h('div', 'corner-right', score, pause));

  let last: Record<string, unknown> = {};
  const changed = (key: string, v: unknown): boolean => {
    if (last[key] === v) return false;
    last[key] = v;
    return true;
  };

  return {
    el,
    clear() {
      last = {};
      for (const x of hearts) x.box.classList.remove('lost');
      honey.classList.remove('bump');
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
        honeyFill.style.width = `${Math.min(100, (amount / TUNING.honey.max) * 100)}%`;
        if (had !== undefined && amount > had) replay(honey, 'bump');
      }
      if (changed('goalIcon', s.goal?.icon ?? null)) {
        goal.hidden = !s.goal;
        if (s.goal) setArt(goalIcon, s.goal.icon === 'bear' ? 'ui_bear' : 'ui_flower');
      }
      if (s.goal) {
        // Bears count up to "beaten", flowers count up to what opens the exit.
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
