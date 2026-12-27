/** The full-screen pages. Each function builds a fresh element. */
import { isEndlessOpen, LEVEL_COUNT, type SaveData } from '../core/save';
import type { DifficultyMode } from '../core/tuning';
import type { Settings } from '../core/types';
import { button, flyingBee, h, pic } from './dom';
import { nodeState } from './logic';
import { ENDLESS_SPOT, mapSvg, SPOTS } from './mapArt';

const NAMES = ['Beehive', 'Forest 1', 'Forest 2', 'Forest 3', 'Cave 1', 'Cave 2', 'Cave 3', 'Bear Moon', 'Home'];
const BOSS_LEVELS = [4, 7, 8, 9];

/** An old version runs in a folder such as /v1.0/. The newest one runs at the main address. */
export const isOldVersion = /\/v\d+\.\d+\/$/.test(new URL('.', location.href).pathname);

/** All versions of the game. The player can go back to an old one. */
export function versionsPage(back: () => void): HTMLElement {
  const row = (name: string, title: string, href: string | null) => {
    const e = h(href ? 'a' : 'div', `version ${href ? '' : 'now'}`, h('strong', '', name), h('span', '', title));
    if (href) (e as HTMLAnchorElement).href = href;
    e.dataset.testid = `version-${name}`;
    return e;
  };
  return h('section', 'page versions',
    h('h2', 'ribbon', 'Versions of the game'),
    h('div', 'version-list',
      isOldVersion ? row('newest', 'Go to the newest version', '../') : null,
      row(`v${__VERSION__}`, 'You play this version now', null),
      ...(isOldVersion ? [] : __OLD_VERSIONS__.map((v) => row(`v${v.version}`, `${v.title} (${v.date})`, `./v${v.version}/`)))),
    button('big', 'versions-back', back, 'Back'),
  );
}

export function titlePage(onPlay: () => void, onVersions: () => void): HTMLElement {
  const name = h('h1', 'name');
  for (const word of ['Bee', 'Stinger']) {
    const w = h('span', 'word', word);
    w.dataset.text = word;
    name.append(w, ' ');
  }
  const bees = [1, 2, 3].map((i) => pic(i === 2 ? 'bgbee2' : 'bgbee1', `drifter drifter-${i}`));
  return h('section', 'page title',
    h('div', 'rays'), ...bees,
    h('div', 'hero', pic('logo_bee', 'logo')),
    name,
    button('big play', 'play', onPlay, h('span', 'pulse', h('i', 'triangle'), 'Play')),
    button('version-chip', 'versions', onVersions, `v${__VERSION__}`),
  );
}

function modeButton(mode: DifficultyMode, onPick: () => void): HTMLButtonElement {
  const hard = mode === 'hard';
  return button(`card ${mode}`, `mode-${mode}`, onPick,
    pic(hard ? 'bear_crouch' : 'bee_fly', 'card-art'),
    h('strong', '', hard ? 'Hard' : 'Normal'),
    h('span', '', hard ? 'More bears, faster bosses, fewer checkpoints.' : 'A real challenge. The best place to start.'),
  );
}

export function modePage(pick: (m: DifficultyMode) => void): HTMLElement {
  return h('section', 'page modes',
    h('h2', 'ribbon', 'How brave are you?'),
    h('div', 'cards', modeButton('normal', () => pick('normal')), modeButton('hard', () => pick('hard'))),
    h('p', 'note', 'You can change this on the map.'),
  );
}

export interface MapActions {
  level(n: number): void;
  endless(): void;
  mode(m: DifficultyMode): void;
  settings(): void;
}

export function mapPage(save: SaveData, on: MapActions): HTMLElement {
  const stage = h('div', 'stage');
  stage.innerHTML = mapSvg();
  const place = (e: HTMLElement, [x, y]: readonly [number, number]) => {
    e.style.left = `${x / 10}%`;
    e.style.top = `${y / 6.4}%`;
  };
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const state = nodeState(save, n);
    const open = state !== 'locked';
    const b = button(`node ${state}${BOSS_LEVELS.includes(n) ? ' boss-node' : ''}`, `map-level-${n}`, () => on.level(n),
      h('span', 'disc', open ? String(n) : pic('ui_lock', 'lock')),
      state === 'done' ? pic('ui_star', 'badge star') : null,
      BOSS_LEVELS.includes(n) && state !== 'done' ? pic(n === 9 ? 'crown' : 'ui_bear', 'badge') : null,
      h('span', 'label', NAMES[n - 1]),
    );
    b.disabled = !open;
    b.setAttribute('aria-label', `Level ${n}, ${NAMES[n - 1]}, ${state}`);
    place(b, SPOTS[n - 1]);
    stage.append(b);
  }
  const endlessOpen = isEndlessOpen(save);
  const endless = button(`node endless ${endlessOpen ? 'open' : 'locked'}`, 'map-endless', () => on.endless(),
    h('span', 'disc', endlessOpen ? '∞' : pic('ui_lock', 'lock')),
    h('span', 'label', endlessOpen && save.endlessBest > 0 ? `Endless · best ${save.endlessBest}` : 'Endless'),
  );
  endless.disabled = !endlessOpen;
  place(endless, ENDLESS_SPOT);
  stage.append(endless);

  const modes = h('div', 'mode-switch');
  const pills = (['normal', 'hard'] as const).map((m) => {
    const b = button(`pill ${m}`, `mode-${m}`, () => {
      for (const p of pills) p.setAttribute('aria-pressed', String(p === b));
      on.mode(m);
    }, m === 'hard' ? 'Hard' : 'Normal');
    b.setAttribute('aria-pressed', String(save.mode === m));
    modes.append(b);
    return b;
  });

  return h('section', 'page map',
    h('header', '', modes, h('h2', 'ribbon', 'Bee Stinger'), button('round gear', 'settings', () => on.settings(), pic('ui_gear'))),
    h('div', 'board', stage),
  );
}

export interface SettingsActions {
  toggle(k: keyof Settings, on: boolean): void;
  openAll(): void;
  reset(): void;
  back(): void;
}

export function settingsPage(save: SaveData, on: SettingsActions): HTMLElement {
  const rows: [keyof Settings, string, string][] = [
    ['blood', 'Blood', 'Small red drops in fights'],
    ['music', 'Music', 'A tune for each place'],
    ['sound', 'Sound and voices', 'Effects and talking bees'],
    ['captions', 'Captions', 'Show what the bees say'],
  ];
  const switches = rows.map(([k, label, hint]) => {
    const b = button('switch', `set-${k}`, () => {
      const v = b.getAttribute('aria-checked') !== 'true';
      b.setAttribute('aria-checked', String(v));
      on.toggle(k, v);
    }, h('span', 'text', h('strong', '', label), h('small', '', hint)), h('span', 'track', h('i')));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(save.settings[k]));
    return b;
  });

  const openAll = button('big small honeyed', 'open-all', () => {
    on.openAll();
    openAll.textContent = 'All levels are open';
    openAll.disabled = true;
  }, save.openAll ? 'All levels are open' : 'Open all levels');
  openAll.disabled = save.openAll;

  const tools = h('div', 'tools');
  const ask = () => {
    const status = h('p', 'status');
    const reset = button('big small danger', 'reset', () => {
      tools.replaceChildren(
        h('p', 'question', 'Really delete all progress?'),
        button('big small danger', 'reset-yes', () => {
          on.reset();
          ask();
          openAll.textContent = 'Open all levels';
          openAll.disabled = false;
          tools.append(h('p', 'status', 'Progress deleted.'));
        }, 'Yes, delete it'),
        button('big small', 'reset-no', ask, 'No, keep it'),
      );
    }, 'Delete progress');
    tools.replaceChildren(openAll, reset, status);
  };
  ask();

  return h('section', 'page settings-page',
    h('div', 'panel',
      h('header', '', h('h2', '', 'Settings'), button('big small honeyed', 'back', () => on.back(), 'Done')),
      h('div', 'switches', ...switches),
      tools,
    ),
  );
}

export function pausePage(on: { resume(): void; restart(): void; quit(): void }): HTMLElement {
  return h('section', 'page pause-page',
    h('div', 'panel',
      flyingBee('bee_idle', 'pause-bee'),
      h('h2', '', 'Paused'),
      button('big play', 'resume', on.resume, h('i', 'triangle'), 'Go on'),
      button('big small honeyed', 'restart', on.restart, 'Start again'),
      button('big small', 'quit', on.quit, 'Map'),
    ),
  );
}

export function donePage(n: number, next: number | null, pick: (w: 'next' | 'map') => void): HTMLElement {
  const last = n >= LEVEL_COUNT;
  return h('section', 'page level-done',
    h('div', 'rays'),
    h('div', 'stars', ...[1, 2, 3].map((i) => pic('ui_star', `star star-${i}`))),
    h('h2', 'ribbon', last ? 'You are the new king!' : `${NAMES[n - 1] ?? `Level ${n}`} done!`),
    h('div', 'hero', flyingBee('bee_fly', 'hero-bee'), last ? pic('crown', 'king-crown') : null),
    h('div', 'row',
      next === null ? null : button('big play', 'done-next', () => pick('next'), h('i', 'triangle'), 'Next level'),
      button('big honeyed', 'done-map', () => pick('map'), 'Map'),
    ),
  );
}

export function rotatePage(): HTMLElement {
  const e = h('div', 'rotate', pic('ui_rotate', 'turn'), h('p', '', 'Turn your iPad sideways'));
  e.dataset.testid = 'rotate';
  return e;
}
