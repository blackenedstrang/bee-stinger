/** The pages for the online part: the list of the best bees, the name, the recovery code, and the block in the settings. */
import type { DifficultyMode } from '../core/save';
import { CODE_LENGTH, CODE_SIGNS, formCode } from '../online/code';
import { NAME_LISTS, nameText, randomName, type BeeName } from '../online/names';
import type { Board, Online, Row } from '../online/sync';
import { button, flyingBee, h, pic } from './dom';

/** Normal and Hard next to each other. The levels page and the list of the best bees use it. */
export function modeSwitch(now: DifficultyMode, onPick: (m: DifficultyMode) => void): HTMLElement {
  const pills = (['normal', 'hard'] as const).map((m) => {
    const b = button(`pill ${m}`, `mode-${m}`, () => {
      for (const p of pills) p.setAttribute('aria-pressed', String(p === b));
      onPick(m);
    }, m === 'hard' ? 'Hard' : 'Normal');
    b.setAttribute('aria-pressed', String(now === m));
    return b;
  });
  return h('div', 'mode-switch', ...pills);
}

// ---------- the best bees ----------
const MEDALS = ['gold', 'silver', 'bronze'];

function line(r: Row): HTMLElement {
  const e = h('li', `best-row ${MEDALS[(r.place ?? 99) - 1] ?? ''}${r.me ? ' me' : ''}`,
    h('b', 'place', r.place === null ? '…' : String(r.place)), h('span', 'who', r.name), r.me ? h('em', '', 'You') : null, h('strong', '', String(r.score)));
  e.dataset.testid = r.me ? 'best-me' : 'best-row';
  return e;
}

export function boardPage(on: { mode: DifficultyMode; name: BeeName; load(m: DifficultyMode): Promise<Board | null>; rename(): void; back(): void }): HTMLElement {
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
    if (!board.top.length) { tell('Nobody is in this list yet. Play Endless and be the first bee!', 'bee_idle'); return; }
    const list = h('ol', 'best-list', ...board.top.map(line));
    const own = board.me && !board.top.some((r) => r.me) ? h('ol', 'best-list own', line(board.me)) : null;
    box.replaceChildren(list, own ?? (board.me ? '' : h('p', 'note', 'Play Endless, and your bee gets a place here.')));
  };
  void show(on.mode);
  return h('section', 'page levels board',
    h('header', '', modeSwitch(on.mode, (m) => void show(m)), h('h2', 'ribbon', 'Best bees')),
    box,
    h('footer', '',
      button('big honeyed my-name', 'rename', on.rename, h('small', '', 'Your bee name'), h('span', '', nameText(on.name))),
      button('big', 'board-back', on.back, 'Back')),
  );
}

// ---------- the name ----------
export function namePage(start: BeeName, done: (n: BeeName) => void): HTMLElement {
  const name: BeeName = [...start];
  const words = NAME_LISTS.map(() => h('b', 'word-now'));
  const paint = () => { words.forEach((w, i) => { w.textContent = NAME_LISTS[i]![name[i]!]!; }); };
  const turn = (i: number, by: number) => { const n = NAME_LISTS[i]!.length; name[i] = (name[i]! + by + n) % n; paint(); };
  const arrow = (i: number, by: 1 | -1) => {
    const b = button(`reel-arrow ${by < 0 ? 'before' : 'after'}`, `name-${i}-${by < 0 ? 'before' : 'after'}`, () => turn(i, by), h('i'));
    b.setAttribute('aria-label', by < 0 ? 'The word before' : 'The next word');
    return b;
  };
  paint();
  return h('section', 'page levels name-page',
    h('h2', 'ribbon', 'What is your bee name?'),
    h('div', 'reels', ...words.map((w, i) => h('div', 'reel', arrow(i, -1), w, arrow(i, 1)))),
    h('p', 'note', 'Other players see this name in the list of the best bees.'),
    h('footer', '',
      button('big honeyed', 'name-random', () => { name.splice(0, 3, ...randomName()); paint(); }, 'Surprise me'),
      button('big play', 'name-done', () => done([...name]), 'Done')),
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
      box.replaceChildren(text('Your progress on another iPad', note || (online.hasProgress ? 'You get a secret code here as soon as the internet is on.' : 'Finish a level, and you get a secret code here.')), other());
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
