/** The full-screen pages. Each function builds a fresh element. */
import { HOME_LEVEL, isEndlessOpen, LEVEL_COUNT, levelAfter, LOOK_SPEEDS, placeOf, type DifficultyMode, type LookSpeed, type SaveData, type Settings } from '../core/save';
import { button, flyingBee, h, pic } from './dom';
import { hatPic, withHat } from './worn';
import { nodeState } from './logic';
import { bestButton, hello, modeSwitch, nameButton, onlineBlock } from './online';
import type { Online } from '../online/sync';
import { pcKeys, viewRow } from './views';

/** The worlds of the levels, in order, with the colors of their cards. */
const WORLDS: [name: string, from: string, to: string][] = [
  ['Flower Meadow', '#bdf26b', '#ff8fc0'],
  ['Crystal Cave', '#8ff0ff', '#4a55c8'],
  ['Night Forest', '#4a63b8', '#141640'],
  ['Lava Cave', '#ffb02e', '#7a1420'],
  ['Autumn Forest', '#ffc94d', '#c2471f'],
  ['Mushroom Cave', '#f07ad0', '#4a2378'],
  ['Snow Forest', '#f4fdff', '#79b8e8'],
  ['Jungle', '#5fd36a', '#0c5b48'],
  ['Bear Moon', '#d9ddf2', '#585a8c'],
  ['Our Beehive', '#ffe27a', '#e58a0c'],
];
/** The story starts with the way out of the hive. */
const HOME_CARD: (typeof WORLDS)[number] = ['The Beehive', '#ffd34d', '#c8741a'];
const cardOf = (n: number) => (n === HOME_LEVEL ? HOME_CARD : WORLDS[n - 1]!);
const ROAD = [HOME_LEVEL, ...WORLDS.map((_, i) => i + 1)];
/** Cards with a dark picture need white letters. */
const DARK = new Set([2, 3, 4, 6, 8, 9]);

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

export function titlePage(player: string | null, onPlay: () => void, onVersions: () => void): HTMLElement {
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
    h('p', 'subtitle', hello(player)),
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
    h('p', 'note', 'You can change this on the Levels page.'),
  );
}

export interface LevelsActions {
  level(n: number): void;
  wild(): void;
  mode(m: DifficultyMode): void;
  settings(): void;
  best(): void;
  hive(): void;
  hats(): void;
}

/** Shows the hat that the bee wears, or a question mark hat if there is none yet. */
function hatButton(save: SaveData, open: () => void): HTMLButtonElement {
  const b = button('round hat-button', 'hats', open, hatPic(save.hat || save.hats[0] || 1));
  b.setAttribute('aria-label', 'My hats');
  return b;
}

export function levelsPage(save: SaveData, on: LevelsActions): HTMLElement {
  const cards = ROAD.map((n) => {
    const [name, from, to] = cardOf(n);
    const state = nodeState(save, n);
    const open = state !== 'locked';
    const b = button(`level ${state}${DARK.has(n) ? ' dark' : ''}`, `level-${n}`, () => on.level(n),
      h('span', 'number', String(placeOf(n))),
      open ? null : pic('ui_lock', 'lock'),
      state === 'done' ? pic('ui_star', 'done-star') : null,
      h('span', 'world', name),
    );
    b.style.background = `linear-gradient(160deg, ${from}, ${to})`;
    b.disabled = !open;
    b.setAttribute('aria-label', `Level ${placeOf(n)}, ${name}, ${state}`);
    return b;
  });
  const free = isEndlessOpen(save);
  // The test id is from the time when this was the endless mode.
  const wild = button(`level wild ${free ? 'open' : 'locked'}`, 'level-endless', () => on.wild(),
    free ? pic('ui_friend', 'paw') : pic('ui_lock', 'lock'), h('span', 'world', 'Open World', free && save.endlessBest > 0 ? h('small', '', `Your best: ${save.endlessBest}`) : null));
  wild.disabled = !free;
  wild.setAttribute('aria-label', `Open World, ${free ? 'open' : 'locked'}`);

  return h('section', 'page levels',
    h('header', '', modeSwitch(save.mode, on.mode), h('h2', 'ribbon', 'Levels'), h('div', 'round-pair', hatButton(save, on.hats), button('round gear', 'settings', () => on.settings(), pic('ui_gear')))),
    h('div', 'level-grid', ...cards, wild),
    h('footer', '', bestButton(() => on.best()), button('big honeyed', 'hive', () => on.hive(), pic('ui_hive', 'hive-icon'), 'To the hive')),
  );
}

export interface SettingsActions {
  toggle(k: 'blood' | 'music' | 'sound' | 'captions' | 'swapY', on: boolean): void;
  look(v: LookSpeed): void;
  view(v: Settings['view']): void;
  openAll(): void;
  reset(): void;
  back(): void;
  useCode(): void;
  rename(): void;
}

const SPEED_NAMES: Record<LookSpeed, [string, string]> = { 0.6: ['slow', 'Slow'], 1: ['normal', 'Normal'], 1.5: ['fast', 'Fast'] };

export function settingsPage(save: SaveData, online: Online, on: SettingsActions): HTMLElement {
  const rows: [Exclude<keyof Settings, 'look' | 'view'>, string, string][] = [
    ['blood', 'Blood', 'Small red drops in fights'],
    ['music', 'Music', 'A tune for each place'],
    ['sound', 'Sound and voices', 'Effects and talking bees'],
    ['captions', 'Captions', 'Show what the bees say'],
    ['swapY', 'Look up and down is swapped', 'Drag up to look down'],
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

  const speeds = LOOK_SPEEDS.map((v) => {
    const [id, label] = SPEED_NAMES[v];
    const b = button('pill normal', `look-${id}`, () => {
      for (const p of speeds) p.setAttribute('aria-pressed', String(p === b));
      on.look(v);
    }, label);
    b.setAttribute('aria-pressed', String(save.settings.look === v));
    return b;
  });
  const look = h('div', 'switch look-speed', h('strong', '', 'Look speed'), h('div', 'mode-switch', ...speeds));

  const openAll = button('big small honeyed', 'open-all', () => {
    on.openAll();
    openAll.textContent = 'All levels are open';
    openAll.disabled = true;
  }, save.openAll ? 'All levels are open' : 'Open all levels');
  openAll.disabled = save.openAll;

  const tools = h('div', 'tools');
  const ask = () => {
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
    tools.replaceChildren(openAll, reset);
  };
  ask();

  return h('section', 'page settings-page',
    h('div', 'panel',
      h('header', '', h('h2', '', 'Settings'), nameButton(online, on.rename), button('big small honeyed', 'back', () => on.back(), 'Done')),
      h('div', 'switches', ...switches, look, viewRow(save.settings.view, on.view)),
      onlineBlock(online, on),
      tools,
    ),
  );
}

/** In the hive there is nothing to start again and nowhere to fly home to, so `restart` and `quit` are null. */
export function pausePage(hat: number, on: { resume(): void; restart: (() => void) | null; quit: (() => void) | null; keys?: boolean }): HTMLElement {
  return h('section', 'page pause-page',
    h('div', 'panel',
      withHat(flyingBee('bee_idle', 'pause-bee'), hat),
      h('h2', '', 'Paused'),
      button('big play', 'resume', on.resume, h('i', 'triangle'), 'Go on'),
      on.restart ? button('big small honeyed', 'restart', on.restart, 'Start again') : null,
      on.quit ? button('big small', 'quit', on.quit, 'Fly home') : null,
      on.keys ? pcKeys() : null,
    ),
  );
}

/** After a level the next one starts by itself. The ring on the button shows how long that takes. The last level leads home. */
export function donePage(n: number, hat: number, on: { next(): void; home(): void }): HTMLElement {
  const last = n === LEVEL_COUNT, after = levelAfter(n), name = cardOf(n)[0];
  return h('section', 'page level-done',
    h('div', 'rays'),
    h('div', 'stars', ...[1, 2, 3].map((i) => pic('ui_star', `star star-${i}`))),
    h('h2', 'ribbon', last ? 'You are the new king!' : `${name} done!`),
    h('div', 'hero', withHat(flyingBee('bee_fly', 'hero-bee'), last ? 0 : hat), last ? pic('crown', 'king-crown') : null),
    h('div', 'row', ...(after === null ? [button('big play', 'done-home', on.home, h('i', 'triangle'), 'Fly home')]
      : [button('big small', 'done-home', on.home, 'Fly home'), button('big play goes', 'done-next', on.next, h('i', 'triangle'), h('span', '', 'Next level', h('small', '', cardOf(after)[0])))])),
  );
}

export function rotatePage(): HTMLElement {
  const e = h('div', 'rotate', pic('ui_rotate', 'turn'), h('p', '', 'Turn your iPad sideways'));
  e.dataset.testid = 'rotate';
  return e;
}
