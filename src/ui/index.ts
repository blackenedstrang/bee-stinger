/** The HTML layer above the game canvas. See the "HTML layer" contract in docs/PLAN.md. */
import './style.css';
import { audio } from '../audio';
import type { SaveStore } from '../core/save';
import { TUNING } from '../core/tuning';
import { createPad } from './controls';
import { h, pic } from './dom';
import { createHud } from './hud';
import { donePage, mapPage, modePage, pausePage, rotatePage, settingsPage, titlePage, versionsPage } from './pages';
import { runStory, type StoryRun } from './story';

/** x and y go from -1 to 1. Right and down are positive, as on the screen. */
export interface Controls { x: number; y: number; up: boolean; sting: boolean; sticky: boolean }
export interface HudState {
  hearts: number; honey: number; honeyOn: boolean;           // honeyOn false hides honey and the sticky button (level 1)
  goal: { icon: 'flower' | 'bear'; now: number; need: number } | null;
  boss: { name: string; now: number; max: number } | null;
  canFly: boolean; shooting: boolean; score: number | null;   // score only in endless mode
}
export interface StoryPage { art: string[]; line: string }    // line is an id in LINES
export interface UiActions {
  playLevel(n: number): void; playEndless(): void; pause(): void; resume(): void; restartLevel(): void; quitToMap(): void;
}
export interface Ui {
  controls: Controls;
  showTitle(): void; showMap(): void; showGame(): void;       // showGame hides all pages and shows hearts and controls
  showPause(): void; hud(s: HudState): void;
  caption(text: string, ms: number, always?: boolean): void;
  banner(text: string): void;                                 // big short text, for example the name of the level
  story(pages: StoryPage[]): Promise<void>;                   // a tap goes on; at most 20 seconds in total
  levelDone(n: number, next: number | null): Promise<'next' | 'map'>;
  releaseControls(): void;
}

type Screen = 'title' | 'versions' | 'mode' | 'map' | 'settings' | 'game' | 'pause' | 'done';

/** Nothing on the page may zoom, scroll, select or open a menu. */
function lockPage(): void {
  const stop = (e: Event) => e.preventDefault();
  for (const type of ['touchmove', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, stop, { passive: false });
  }
  // Ctrl and the wheel, or a pinch on a trackpad.
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
}

export function createUi(root: HTMLElement, store: SaveStore, actions: UiActions): Ui {
  root.classList.add('bee-ui');
  lockPage();
  audio.setMusic(store.data.settings.music);
  audio.setSound(store.data.settings.sound);

  let screen: Screen = 'title';
  const upright = window.matchMedia('(orientation: portrait)');
  let story: StoryRun | null = null;

  const pad = createPad();
  const hud = createHud(() => pauseGame());
  const play = h('div', 'play-layer', hud.el, pad.el);
  play.hidden = true;
  const pages = h('div', 'pages');
  const captionText = h('span');
  const captionBox = h('div', 'caption', pic('bgbee1'), captionText);
  captionBox.hidden = true;
  const bannerBox = h('div', 'banner');
  bannerBox.hidden = true;
  const over = h('div', 'over');
  root.append(play, pages, bannerBox, captionBox, over, rotatePage());

  let captionTimer = 0;
  let bannerTimer = 0;
  function hideTexts(): void {
    clearTimeout(captionTimer);
    clearTimeout(bannerTimer);
    captionBox.hidden = bannerBox.hidden = true;
  }

  /** Changes the page. The controls let go, and a running story ends. */
  function go(next: Screen, page: HTMLElement | null): void {
    // A thumb that stays on the stick keeps its hold from one endless round to the next.
    if (next !== 'game' || screen !== 'game') pad.release();
    story?.cancel();
    story = null;
    if (next !== 'game') hideTexts();
    screen = next;
    play.hidden = !(next === 'game' || next === 'pause');
    play.classList.toggle('frozen', next === 'pause');
    pages.replaceChildren(...(page ? [page] : []));
  }

  function showTitle(): void {
    go('title', titlePage(() => {
      audio.unlock();
      audio.music('title');
      if (store.data.finished === 0) {
        go('mode', modePage((m) => {
          store.data.mode = m;
          store.write();
          showMap();
        }));
      } else showMap();
    }, () => go('versions', versionsPage(showTitle))));
  }

  function showMap(): void {
    audio.music('title');
    go('map', mapPage(store.data, {
      level: (n) => actions.playLevel(n),
      endless: () => actions.playEndless(),
      mode: (m) => { store.data.mode = m; store.write(); },
      settings: showSettings,
    }));
  }

  function showSettings(): void {
    go('settings', settingsPage(store.data, {
      toggle(k, on) {
        store.data.settings[k] = on;
        store.write();
        if (k === 'music') {
          audio.setMusic(on);
          if (on) audio.music('title');
        }
        if (k === 'sound') audio.setSound(on);
      },
      openAll() { store.data.openAll = true; store.write(); },
      reset() { store.reset(); },
      back: showMap,
    }));
  }

  function showGame(): void {
    if (screen !== 'pause') {
      hud.clear();
      hideTexts();
    }
    go('game', null);
    if (upright.matches) queueMicrotask(pauseGame);
  }

  function showPause(): void {
    if (screen === 'pause') return pad.release();
    go('pause', pausePage({
      resume: resumeGame,
      restart() { showGame(); actions.restartLevel(); },
      quit() { showMap(); actions.quitToMap(); },
    }));
  }

  function pauseGame(): void {
    if (screen !== 'game' || story) return;
    showPause();
    actions.pause();
  }

  function resumeGame(): void {
    showGame();
    actions.resume();
  }

  const storyHeld = () => upright.matches || document.hidden;
  // Control Center and Siri cover the game without hiding the page. They only take the focus away.
  const letGo = () => { pad.release(); pauseGame(); };
  window.addEventListener('blur', letGo);
  window.addEventListener('pagehide', letGo);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (screen !== 'pause') audio.resume(); return; }
    pad.release();
    pauseGame();
    audio.pause();
  });
  upright.addEventListener('change', () => {
    if (!upright.matches) return;
    pad.release();
    pauseGame();
  });

  window.addEventListener('keydown', (e) => {
    if (upright.matches) return;
    if (story) {
      if (!e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        story.next();
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'game') pauseGame();
      else if (screen === 'pause') resumeGame();
      return;
    }
    if (pad.key(e, true, screen === 'game')) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { pad.key(e, false, screen === 'game'); });

  showTitle();

  return {
    controls: pad.controls,
    showTitle,
    showMap,
    showGame,
    showPause,
    hud(s) {
      hud.set(s);
      pad.setIcons(s.canFly, s.shooting);
      pad.setSticky(s.honeyOn, s.honey >= TUNING.honey.stickyCost);
    },
    caption(text, ms, always = false) {
      if (!text || (!always && !store.data.settings.captions)) return;
      clearTimeout(captionTimer);
      captionText.textContent = text;
      captionBox.hidden = false;
      captionTimer = window.setTimeout(() => { captionBox.hidden = true; }, Math.max(1200, ms));
    },
    banner(text) {
      clearTimeout(bannerTimer);
      bannerBox.textContent = text;
      bannerBox.hidden = true;
      void bannerBox.offsetWidth; // starts the animation again
      bannerBox.hidden = false;
      bannerTimer = window.setTimeout(() => { bannerBox.hidden = true; }, 1600);
    },
    async story(list) {
      if (!list.length) return;
      pad.release();
      hideTexts();
      story?.cancel();
      const run = runStory(over, list, storyHeld);
      story = run;
      await run.done;
      if (story === run) story = null;
    },
    levelDone(n, next) {
      return new Promise((resolve) => { go('done', donePage(n, next, resolve)); });
    },
    releaseControls: () => pad.release(),
  };
}
