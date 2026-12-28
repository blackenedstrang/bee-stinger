/** The pages for the online part: the name, the list of the best bees, the stats, the secret code, and the block in the settings. */
import { LEVEL_COUNT, levelsDone, type DifficultyMode, type SaveData } from '../core/save';
import { CODE_LENGTH, CODE_SIGNS, formCode } from '../online/code';
import { cleanName, NAME_MOST, nameProblem, randomName, type NameProblem } from '../online/names';
import type { Board, Online, Row } from '../online/sync';
import { button, flyingBee, h, pic } from './dom';

/** Normal and Hard next to each other. The levels page and the list of the best bees use it. The list also has a third side. */
export function modeSwitch(now: DifficultyMode, onPick: (m: DifficultyMode) => void, third?: { id: string; label: string; onPick(): void }): HTMLElement {
  const pill = (cls: string, id: string, label: string, pressed: boolean, pick: () => void) => {
    const b = button(`pill ${cls}`, id, () => {
      for (const p of pills) p.setAttribute('aria-pressed', String(p === b));
      pick();
    }, label);
    b.setAttribute('aria-pressed', String(pressed));
    return b;
  };
  const pills = (['normal', 'hard'] as const).map((m) => pill(m, `mode-${m}`, m === 'hard' ? 'Hard' : 'Normal', now === m, () => onPick(m)));
  if (third) pills.push(pill('normal', third.id, third.label, false, () => third.onPick()));
  return h('div', 'mode-switch', ...pills);
}

/** Makes the letters smaller until the text fits. Eighteen times "W" is more than two times as wide as a normal name. */
function fit(e: HTMLElement): void {
  for (let size = parseFloat(getComputedStyle(e).fontSize); size > 11 && e.scrollWidth > e.clientWidth; size--) e.style.fontSize = `${size - 1}px`;
}

export const hello = (name: string | null): string => (name ? `Hello, ${name}!` : 'You are the bee!');
/** Shows the name, and a touch changes it. */
export function nameButton(online: Online, onTap: () => void): HTMLButtonElement {
  const name = h('bdi', '', online.name ?? '…');
  // The page gets this button a moment later, and only then it has a size.
  queueMicrotask(() => fit(name));
  return button('big honeyed my-name', 'rename', onTap, h('small', '', 'Your bee name'), name);
}

// ---------- the best bees ----------
const MEDALS = ['gold', 'silver', 'bronze'];

function line(r: Row): HTMLElement {
  const e = h('li', `best-row ${MEDALS[(r.place ?? 99) - 1] ?? ''}${r.me ? ' me' : ''}`,
    h('b', 'place', r.place === null ? '…' : String(r.place)), h('bdi', 'who', r.name), r.me ? h('em', '', 'You') : null, h('strong', '', String(r.score)));
  e.dataset.testid = r.me ? 'best-me' : 'best-row';
  return e;
}

const time = (s: number): string => (s < 60 ? `${s} s` : s < 3600 ? `${Math.floor(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min`);

/** What the player did on all devices. It also works without the internet. */
function statsBox(online: Online, save: SaveData): HTMLElement {
  const s = online.stats;
  const tiles: [string, string | number, string][] = [
    ['finished', `${levelsDone(save)} of ${LEVEL_COUNT + 1}`, 'Levels finished'], ['won', s.won, 'Levels won'], ['honey', Math.round(save.honey), 'Honey now'],
    ['bears', s.bears, 'Bears stung'], ['bosses', s.bosses, 'Bosses beaten'], ['time', time(s.seconds), 'Time played'],
    ['normal', s.normal || '–', 'Best Open World, Normal'], ['hard', s.hard || '–', 'Best Open World, Hard'], ['round', s.round || '–', 'Most lands in one trip'],
  ];
  const box = h('div', 'stats', ...tiles.map(([id, value, label]) => {
    const v = h('b', '', String(value));
    v.dataset.testid = `stat-${id}`;
    return h('div', 'stat', v, h('span', '', label));
  }));
  box.dataset.testid = 'stats';
  return box;
}

export function boardPage(on: { mode: DifficultyMode; online: Online; load(m: DifficultyMode): Promise<Board | null>; progress(): SaveData; rename(): void; back(): void }): HTMLElement {
  const box = h('div', 'best');
  box.dataset.testid = 'best';
  let asked = 0;
  const tell = (text: string, bee: string) => { box.replaceChildren(h('div', 'best-text', flyingBee(bee, 'best-bee'), h('p', '', text))); };
  const show = async (mode: DifficultyMode) => {
    const mine = ++asked;
    tell('The bees fetch the list …', 'bee_fly');
    const board = await on.load(mode);
    // The player can touch the other mode before the answer comes.
    if (mine !== asked) return;
    if (!board) { tell('The list is on the internet, and the bees cannot get there now. You can still play. Look again later!', 'bee_idle'); return; }
    if (!board.top.length) { tell('Nobody is in this list yet. Play in the Open World and be the first bee!', 'bee_idle'); return; }
    const list = h('ol', 'best-list', ...board.top.map(line));
    const own = board.me && !board.top.some((r) => r.me) ? h('ol', 'best-list own', line(board.me)) : null;
    box.replaceChildren(list, own ?? (board.me ? '' : h('p', 'note', 'Play in the Open World, and your bee gets a place here.')));
    box.querySelectorAll<HTMLElement>('.who').forEach(fit);
  };
  const showStats = () => {
    const mine = ++asked, paint = () => { if (mine === asked && box.isConnected) box.replaceChildren(statsBox(on.online, on.progress())); };
    paint();
    // The counts of the other iPads come a moment later.
    void on.online.sync().then(paint);
  };
  void show(on.mode);
  return h('section', 'page levels board',
    h('header', '', modeSwitch(on.mode, (m) => void show(m), { id: 'my-stats', label: 'My stats', onPick: showStats }), h('h2', 'ribbon', 'Best bees')),
    box,
    h('footer', '', nameButton(on.online, on.rename), button('big', 'board-back', on.back, 'Back')),
  );
}

// ---------- the name ----------
const PROBLEMS: Record<NameProblem, string> = {
  short: 'Your name needs 2 letters or more.',
  long: `Your name can have ${NAME_MOST} letters.`,
  signs: 'Use letters and numbers only.',
  digits: 'Not so many numbers, please.',
  word: 'Please pick another name.',
};

/**
 * The player types a name. The keyboard of the iPad covers the lower half, so everything stands at the top.
 * `code` is for the first start: a second iPad gets the name and the progress with the secret code. Later there is `back`.
 */
export function namePage(on: { now: string; done(name: string): void; code?: () => void; back?: () => void }): HTMLElement {
  const field = h('input', 'name-field');
  Object.assign(field, { type: 'text', value: on.now, maxLength: NAME_MOST, placeholder: 'Type here', autocomplete: 'off', spellcheck: false, autocapitalize: 'words', enterKeyHint: 'done' });
  field.setAttribute('autocorrect', 'off');
  field.setAttribute('aria-label', 'Your bee name');
  field.dir = 'auto';
  field.dataset.testid = 'name-field';
  const text = h('p', 'note code-text');
  text.setAttribute('role', 'status');
  const leave = (then: () => void) => { field.blur(); then(); };
  const send = () => {
    const name = cleanName(field.value);
    if (name) leave(() => on.done(name));
    else paint(true);
  };
  const ok = button('big play', 'name-ok', send, 'OK');
  /** While the player types the first letters, the page does not complain yet. */
  const paint = (strict = false) => {
    const wrong = nameProblem(field.value), tell = wrong !== null && (strict || wrong !== 'short');
    ok.disabled = wrong !== null;
    text.textContent = tell ? PROBLEMS[wrong] : 'Pick a fun name. Do not use your real name.';
    text.classList.toggle('bad', tell);
  };
  field.addEventListener('input', () => paint());
  field.addEventListener('keydown', (e) => {
    // Enter also ends a word of a keyboard for Chinese or Japanese. That is not an OK.
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    send();
  });
  // Safari can leave the page moved up when the keyboard closes.
  field.addEventListener('blur', () => { setTimeout(() => window.scrollTo(0, 0), 50); });
  const dice = button('big honeyed dice', 'name-dice', () => { field.value = randomName(); paint(); }, pic('ui_dice', 'dice-icon'));
  dice.setAttribute('aria-label', 'A funny name');
  paint();
  return h('section', 'page levels name-page',
    h('h2', 'ribbon', 'What is your bee name?'),
    h('div', 'name-row', field, dice, ok),
    text,
    on.code ? button('big small', 'have-code', () => leave(on.code!), 'I have a code') : null,
    on.back ? button('big small', 'name-back', () => leave(on.back!), 'Back') : null,
    flyingBee('bee_idle', 'name-bee'),
  );
}

// ---------- the recovery code ----------
export interface CodePage { el: HTMLElement; key(e: KeyboardEvent): void }

/** Big keys with exactly the signs of a code. The keyboard of the iPad would cover half of the page, and it has too many signs. */
export function codePage(on: { use(code: string): Promise<'ok' | 'wrong' | 'offline'>; back(): void; done(): void }): CodePage {
  let signs = '', busy = false;
  const boxes = Array.from({ length: CODE_LENGTH }, () => h('i'));
  const text = h('p', 'note code-text');
  text.setAttribute('role', 'status');
  const say = (t: string, bad = false) => { text.textContent = t; text.classList.toggle('bad', bad); };
  const use = button('big play', 'code-use', () => void send(), 'Use it');
  const paint = () => {
    boxes.forEach((b, i) => { b.textContent = signs[i] ?? ''; b.classList.toggle('now', i === signs.length); });
    use.disabled = busy || signs.length < CODE_LENGTH;
  };
  const hint = 'Did you write it down? It is also in the settings of your other iPad.';
  const add = (s: string) => { if (busy || signs.length >= CODE_LENGTH) return; signs += s; say(hint); paint(); };
  const drop = () => { if (busy) return; signs = signs.slice(0, -1); say(hint); paint(); };
  async function send(): Promise<void> {
    if (busy || signs.length < CODE_LENGTH) return;
    busy = true;
    paint();
    say('The bees look for your progress …');
    const r = await on.use(formCode(signs));
    // The player can leave the page before the answer comes. Then nothing may pull the player out of a level.
    if (!text.isConnected) return;
    busy = false;
    paint();
    if (r === 'ok') on.done();
    else if (r === 'wrong') say('No bee has this code. Look at each letter again.', true);
    else say('That did not work now. Is the internet on? Try again later.', true);
  }
  const part = (from: number) => h('span', '', ...boxes.slice(from, from + 4));
  const keys = [...CODE_SIGNS].map((s) => button('key', `key-${s}`, () => add(s), s));
  say(hint);
  paint();
  return {
    el: h('section', 'page levels code-page',
      h('h2', 'ribbon', 'Type your code'),
      h('div', 'code-boxes', h('b', '', 'BEE'), part(0), part(4), part(8)),
      text,
      h('div', 'keys', ...keys),
      h('footer', '',
        button('big', 'code-back', on.back, 'Back'),
        button('big honeyed', 'code-drop', drop, 'Delete one'),
        use),
    ),
    key(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const s = e.key.toUpperCase();
      if (s.length === 1 && CODE_SIGNS.includes(s)) add(s);
      else if (e.key === 'Backspace') drop();
      else if (e.key === 'Enter') void send();
    },
  };
}

// ---------- the block in the settings ----------
export function onlineBlock(online: Online, on: { useCode(): void }): HTMLElement {
  const box = h('div', 'online');
  box.dataset.testid = 'online';
  const text = (title: string, hint: string, code: string | null = null) => {
    const c = code ? h('b', 'code', code) : null;
    if (c) c.dataset.testid = 'my-code';
    return h('div', 'text', h('strong', '', title), c, h('small', '', hint));
  };
  const other = () => button('big small', 'use-code', on.useCode, 'Use a code');
  const show = (note = '') => {
    if (!online.on) {
      box.replaceChildren(text('Your progress is only on this iPad', note || 'Nothing of it is on the internet.'),
        button('big small honeyed', 'online-on', () => { void online.turnOn().then(() => show()); show('The bees carry it up …'); }, 'Save it online'), other());
    } else if (online.code) {
      box.replaceChildren(text('Your secret code', note || 'Write it down. It brings your progress to another iPad.', online.code), other(),
        button('big small danger', 'online-delete', ask, 'Delete my online data'));
    } else {
      box.replaceChildren(text('Your progress on another iPad', note || 'You get a secret code here as soon as the internet is on.'), other());
    }
  };
  const ask = () => {
    box.replaceChildren(
      h('p', 'question', 'Really delete your online data? Your code and your place in the list go away. The progress on this iPad stays.'),
      button('big small danger', 'online-delete-yes', () => {
        box.replaceChildren(h('p', 'question', 'The bees clean up …'));
        void online.deleteOnline().then((r) => show(r === 'ok' ? 'Your online data is deleted.' : 'That did not work now. Is the internet on? Try again later.'));
      }, 'Yes, delete it'),
      button('big small', 'online-delete-no', () => show(), 'No, keep it'));
  };
  show();
  return box;
}

/** A small button with a crown, on the levels page. */
export const bestButton = (onTap: () => void): HTMLButtonElement => button('big best-button', 'best-bees', onTap, pic('crown', 'hive-icon'), 'Best bees');
