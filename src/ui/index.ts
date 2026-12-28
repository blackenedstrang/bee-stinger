/** The HTML layer above the 3D view. main.ts gives it the state of the rules and reads the input from it. */
import './style.css';
import { audio } from '../audio';
import { levelAfter, type DifficultyMode, type SaveStore } from '../core/save';
import { nextView, type ViewName } from '../core/views';
import type { Online } from '../online/sync';
import type { Gear, Helper, Input, Theme } from '../sim/types';
import { createPad, type GrabState } from './controls';
import { h, pic } from './dom';
import { createHud } from './hud';
import { createMouse } from './mouse';
import { boardPage, codePage, hello, namePage, type CodePage } from './online';
import { donePage, levelsPage, modePage, pausePage, rotatePage, settingsPage, titlePage, versionsPage } from './pages';
import { NEXT_MS } from './logic';
import { createPowers } from './powers';
import { runStory, type StoryRun } from './story';
import { isTablet } from './tablet';

export type { GrabState } from './controls';

export interface HudState {
  hearts: number;
  honey: number;
  /** False hides the honey bar and the Honey button. */
  honeyOn: boolean;
  /** False makes the Honey button grey. */
  honeyReady: boolean;
  goal: { icon: 'flower' | 'bear' | 'switch' | 'friend'; now: number; need: number } | null;
  boss: { name: string; now: number; max: number } | null;
  canFly: boolean;
  /** Only in the open world. */
  score: number | null;
}
export interface StoryPage { art: string[]; line: string }    // line is an id in LINES
export interface UiActions {
  /** From the title page, after the difficulty is chosen. Goes to the hive. */
  play(): void;
  playLevel(n: number): void;
  playWild(): void;
  pause(): void;
  /** The page is already back when this is called. */
  resume(): void;
  restartLevel(): void;
  goHome(): void;
  /** The player wants to try on hats. main.ts answers with showCorner. */
  hats(): void;
  /** The player wants another view. */
  view(v: ViewName): void;
  /** The wheel of a mouse moved the camera. Returns the view that this leads to. */
  wheel(points: number): ViewName;
}
export interface Ui {
  /** Call once for each step of the game. */
  read(): Input;
  showTitle(): void;
  showLevels(): void;
  showHive(state: { pots: number }): void;
  showGame(): void;
  showPause(): void;
  hud(s: HudState): void;
  setAim(on: boolean): void;
  setMark(at: { x: number; y: number } | null): void;
  setBlind(v: number): void;
  setFast(v: number): void;
  hurt(): void;
  setGrab(state: GrabState): void;
  /** What the bee has right now, and the friends that help it. */
  setGear(g: Gear, helpers: readonly Helper[]): void;
  /** The shape that the player wants does not fit here. */
  setBlocked(blocked: boolean): void;
  /** The buttons take a little of the color of this world. */
  setWorld(theme: Theme): void;
  /** Opens the page of a corner of the hive. `back` goes to where the player was before. */
  showCorner(make: (back: () => void) => HTMLElement): void;
  caption(text: string, ms: number, always?: boolean): void;
  banner(text: string): void;                                 // big short text, for example the name of the level
  story(pages: StoryPage[]): Promise<void>;                   // a tap goes on; at most 20 seconds in total
  /** Resolves with what comes now. Without a tap it is the next level. */
  levelDone(n: number): Promise<'next' | 'home'>;
  releaseControls(): void;
  /** Another device changed the save. The open page and the settings follow. */
  refresh(pots: number): void;
}

type Screen = 'title' | 'versions' | 'mode' | 'levels' | 'settings' | 'board' | 'name' | 'code' | 'hive' | 'game' | 'pause' | 'done' | 'corner';

const playing = (s: Screen) => s === 'game' || s === 'hive';

const isField = (e: Event) => e.target instanceof HTMLInputElement;

/** Nothing on the page may zoom, scroll, select or open a menu. */
function lockPage(): void {
  // The field for the name needs its own touches, for example to paste or to move the cursor.
  const stop = (e: Event) => { if (!isField(e)) e.preventDefault(); };
  for (const type of ['touchmove', 'gesturestart', 'gesturechange', 'gestureend', 'dblclick', 'contextmenu', 'selectstart', 'dragstart']) {
    document.addEventListener(type, stop, { passive: false });
  }
  // Ctrl and the wheel, or a pinch on a trackpad.
  document.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
}

export function createUi(root: HTMLElement, store: SaveStore, online: Online, actions: UiActions): Ui {
  root.classList.add('bee-ui');
  lockPage();
  audio.setMusic(store.data.settings.music);
  audio.setSound(store.data.settings.sound);

  let screen: Screen = 'title';
  /** Where the pause page goes back to. */
  let paused: 'hive' | 'game' = 'game';
  let pots = 0;
  const upright = window.matchMedia('(orientation: portrait)');
  let story: StoryRun | null = null;

  const pad = createPad();
  const applyLook = () => pad.setLook(store.data.settings.look, store.data.settings.swapY);
  applyLook();
  const hud = createHud({ pause: () => pauseGame(), levels: () => showLevels(), view: () => setView(nextView(store.data.settings.view)) });
  const powers = createPowers();
  hud.fx.prepend(powers.fx);
  hud.el.querySelector('.corner-left')!.append(powers.el);
  const play = h('div', 'play-layer', hud.fx, pad.el, hud.el);
  play.hidden = true;
  const pages = h('div', 'pages');
  const captionText = h('span');
  const captionBox = h('div', 'caption', pic('bgbee1'), captionText);
  captionBox.hidden = true;
  const bannerBox = h('div', 'banner');
  bannerBox.hidden = true;
  const over = h('div', 'over');
  root.append(play, pages, bannerBox, captionBox, over, rotatePage());

  /** The button, the key V, the wheel, and the settings all end here, so the save always holds the view. */
  function setView(v: ViewName, tell = true): void {
    if (store.data.settings.view !== v) { store.data.settings.view = v; store.write(); }
    follow(v);
    actions.view(v);
    if (tell) hud.tellView(v);
  }
  /** From outside the player sees the shield on the bee, so the light at the edge of the screen is only for the eyes. */
  function follow(v: ViewName): void { pad.setFlat(v === 'side'); play.dataset.view = v; }
  follow(store.data.settings.view);
  let lostAt = -1e9, typed = false;
  const mouse = createMouse({
    play, pad, playing: () => playing(screen) && !story,
    lost: () => { lostAt = performance.now(); pauseGame(); },
    wheel: (points) => { const v = actions.wheel(points); if (v !== store.data.settings.view) setView(v); },
  });

  let captionTimer = 0;
  let bannerTimer = 0;
  function hideTexts(): void {
    clearTimeout(captionTimer);
    clearTimeout(bannerTimer);
    captionBox.hidden = bannerBox.hidden = true;
  }

  /** Changes the page. The controls let go, and a running story ends. */
  function go(next: Screen, page: HTMLElement | null): void {
    // A thumb that stays on the stick keeps its hold from one land of the open world to the next.
    if (next !== screen || !playing(next)) pad.release();
    story?.cancel();
    story = null;
    if (!playing(next)) { hideTexts(); mouse.free(); }
    screen = next;
    play.hidden = !(playing(next) || next === 'pause');
    play.classList.toggle('frozen', next === 'pause');
    pages.replaceChildren(...(page ? [page] : []));
    // The keyboard of the iPad can move the page.
    window.scrollTo(0, 0);
  }

  function showTitle(): void {
    // The very first start asks for a name, then for the difficulty.
    const askMode = () => {
      if (store.data.began) { actions.play(); return; }
      go('mode', modePage((m) => {
        store.data.mode = m;
        store.write();
        actions.play();
      }));
    };
    const askName = () => go('name', namePage({
      now: '',
      done: (name) => { online.setName(name); askMode(); },
      code: () => showCode(askName, askMode),
    }));
    go('title', titlePage(online.name, () => {
      audio.unlock();
      audio.music('title');
      if (online.name) askMode();
      else askName();
    }, () => go('versions', versionsPage(showTitle))));
  }

  /** The save that the levels page shows. */
  let shown = '';
  function showLevels(): void {
    shown = JSON.stringify(store.data);
    go('levels', levelsPage(store.data, {
      level: (n) => actions.playLevel(n),
      wild: () => actions.playWild(),
      mode: (m) => { store.data.mode = m; store.write(); },
      settings: showSettings,
      best: () => showBoard(store.data.mode),
      hive: () => actions.goHome(),
      hats: () => actions.hats(),
    }));
  }

  function showBoard(mode: DifficultyMode): void {
    go('board', boardPage({
      mode,
      online,
      load: (m) => { mode = m; return online.board(m); },
      progress: () => store.data,
      rename: () => showName(() => showBoard(mode)),
      back: showLevels,
    }));
  }

  /** Changes the name later on. */
  function showName(back: () => void): void {
    go('name', namePage({ now: online.name ?? '', done: (name) => { online.setName(name); back(); }, back }));
  }

  let codeKeys: CodePage | null = null;
  function showCode(back: () => void, done: () => void): void {
    codeKeys = codePage({ use: (code) => online.useCode(code), back, done });
    go('code', codeKeys.el);
  }

  function showSettings(): void {
    go('settings', settingsPage(store.data, online, {
      toggle(k, on) {
        store.data.settings[k] = on;
        store.write();
        applyLook();
        if (k === 'music') audio.setMusic(on);
        if (k === 'sound') audio.setSound(on);
      },
      look(v) {
        store.data.settings.look = v;
        store.write();
        applyLook();
      },
      view: (v) => setView(v, false),
      openAll() { store.data.openAll = true; store.write(); },
      reset() { store.reset(); },
      back: showLevels,
      useCode: () => showCode(showSettings, showLevels),
      rename: () => showName(showSettings),
    }));
  }

  function showHive(state: { pots: number }): void {
    pots = state.pots;
    if (screen !== 'hive') {
      hud.clear();
      powers.clear();
      if (screen !== 'pause') hideTexts();
    }
    hud.hive(pots);
    pad.setGrab('none');
    pad.setHoney(false, false);
    pad.setFly(true);
    go('hive', null);
    if (upright.matches) queueMicrotask(pauseGame);
  }

  function showGame(): void {
    if (screen !== 'pause' || paused !== 'game') {
      if (screen !== 'game') {
        hud.clear();
        powers.clear();
        hideTexts();
        pad.setGrab('none');
      }
      hud.hive(null);
    }
    go('game', null);
    if (upright.matches) queueMicrotask(pauseGame);
  }

  function showPause(): void {
    if (screen === 'pause') return pad.release();
    paused = screen === 'hive' ? 'hive' : 'game';
    go('pause', pausePage(store.data.hat, {
      resume: resumeGame,
      restart: paused === 'game' ? () => { showGame(); actions.restartLevel(); } : null,
      quit: paused === 'game' ? () => actions.goHome() : null,
      keys: (mouse.used || typed) && !isTablet(navigator),
    }));
  }

  function pauseGame(): void {
    if (!playing(screen) || story) return;
    showPause();
    actions.pause();
  }

  function resumeGame(): void {
    if (paused === 'hive') showHive({ pots });
    else showGame();
    actions.resume();
    mouse.again();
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
    // Letters that the player types into the name are no keys of the game.
    if (upright.matches || isField(e)) return;
    if (story) {
      if (!e.repeat && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) {
        e.preventDefault();
        story.next();
      }
      return;
    }
    if (screen === 'code') { codeKeys?.key(e); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      // Some browsers also send the Esc key that has just freed the mouse.
      if (e.repeat || performance.now() - lostAt < 400) return;
      if (playing(screen)) pauseGame();
      else if (screen === 'pause') resumeGame();
      return;
    }
    if (e.code === 'KeyV' && playing(screen) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { typed = true; setView(nextView(store.data.settings.view)); return; }
    if (pad.key(e, true, playing(screen))) { typed = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { if (!isField(e)) pad.key(e, false, playing(screen)); });

  showTitle();

  return {
    read() {
      const input = pad.read();
      if (playing(screen) && !story) return input;
      return { x: 0, z: 0, lookX: 0, lookY: 0, up: false, sting: false, honey: false, grab: false };
    },
    showTitle,
    showLevels,
    showHive,
    showGame,
    showPause,
    hud(s) {
      hud.set(s);
      pad.setFly(s.canFly);
      pad.setHoney(s.honeyOn, s.honeyReady, s.honey);
    },
    setAim: (on) => hud.setAim(on),
    setMark: (at) => hud.setMark(at),
    setBlind: (v) => hud.setBlind(v),
    setFast: (v) => hud.setFast(v),
    hurt: () => hud.hurt(),
    setGrab: (state) => pad.setGrab(state),
    setGear: (g, helpers) => powers.set(g, helpers),
    setBlocked: (blocked) => pad.setBlocked(blocked),
    setWorld: (theme) => pad.setWorld(theme),
    showCorner(make) {
      const from = screen;
      go('corner', make(() => { if (from === 'levels') showLevels(); else showHive({ pots }); }));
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
      mouse.free();
      hideTexts();
      story?.cancel();
      const run = runStory(over, list, storyHeld);
      story = run;
      await run.done;
      if (story === run) story = null;
    },
    levelDone(n) {
      return new Promise((resolve) => {
        let left = NEXT_MS;
        const end = (what: 'next' | 'home') => { clearInterval(timer); resolve(what); };
        // The time stands still while nobody can see the page, so no level starts without the player.
        const timer = window.setInterval(() => { if (!document.hidden && !upright.matches && (left -= 100) <= 0) end('next'); }, 100);
        const page = donePage(n, store.data.hat, { next: () => end('next'), home: () => end('home') });
        page.style.setProperty('--next-ms', `${NEXT_MS}ms`);
        if (levelAfter(n) === null) clearInterval(timer);
        go('done', page);
      });
    },
    releaseControls: () => pad.release(),
    refresh(count) {
      pots = count;
      applyLook();
      audio.setMusic(store.data.settings.music);
      audio.setSound(store.data.settings.sound);
      if (screen === 'hive') hud.hive(pots);
      else if (screen === 'title') pages.querySelector('.subtitle')!.textContent = hello(online.name);
      // A question that waits for an answer stays open.
      else if (screen === 'levels' && shown !== JSON.stringify(store.data)) showLevels();
      else if (screen === 'settings' && !pages.querySelector('.question')) showSettings();
    },
  };
}
