/**
 * Sends the progress to the server and brings it back. The storage of the device stays the first place for each save:
 * the game never waits for this file, and each failure is silent. What did not go out stays marked and goes out later.
 * No DOM here, so tests run it in Node.
 */
import { freshSave, type DifficultyMode, type SaveStore } from '../core/save';
import { addStats, anyStats, checkStats, noStats, readStats, sameStats, statsFell, type Stats } from '../core/stats';
import { isCode, isDevice, makeDevice } from './code';
import { checkCloud, hasProgress, merge, sameCloud, toCloud, type CloudSave } from './merge';
import { cleanName, randomName } from './names';
import { isPossible } from './score';

/** A key of its own: the old version at /v2.0/ shares the save, but it does not know this one. */
export const ONLINE_KEY = 'bee-stinger-online-v1';
const WAIT_MS = 6000;
/** Changes of the settings go out together after this time. */
export const BUNDLE_MS = 4000;
const RETRY_MS = 60_000;

interface Best { score: number; round: number; sent: boolean }
interface State {
  /** False after the player deleted the online data. Then nothing goes out until the player turns it on again. */
  on: boolean;
  code: string | null;
  /** Null until the player enters one. Then there is no player on the server either. */
  name: string | null;
  nameSent: boolean;
  /** The progress as this file saw it the last time, with the number of deletions and the time of the last change. */
  last: CloudSave;
  /** True if `last` has something that the server does not have. */
  dirty: boolean;
  /** The best endless scores of this device. */
  best: Partial<Record<DifficultyMode, Best>>;
  /** The counts of this device have their own row on the server, under this random text. */
  device: string;
  /** The counts of this device as this file saw them the last time, and as the server got them the last time. */
  counted: Stats;
  countSent: Stats;
  /** What the other devices of the player counted together, from the last answer of the server. */
  others: Stats;
}

export interface Row { place: number | null; name: string; score: number; me: boolean }
export interface Board { top: Row[]; me: Row | null }
export type Answer = 'ok' | 'offline';

export interface OnlineOptions {
  /** The progress changed because of another device, or the player got or lost the code. The pages must follow. */
  changed?: () => void;
  fetch?: typeof fetch;
  now?: () => number;
  random?: () => number;
  version?: string;
  /** False if the device knows that it has no network. Then no call starts. */
  network?: () => boolean;
  /** True while the page goes away. The browser then finishes the call without the page. */
  leaving?: () => boolean;
}

/** The server did not answer, or it answered something that the game cannot use. */
class Failed extends Error {}
interface Reply { status: number; body: Record<string, unknown> }

export class Online {
  private s: State;
  /**
   * The progress as this page knew it the last time. Another tab can write a newer one into the storage.
   * Only a comparison with this copy shows what happened here.
   */
  private seen: CloudSave;
  /** False if the browser does not store anything. A player made there would be lost at once. */
  private usable = true;
  private tail: Promise<unknown> = Promise.resolve();
  private waiting: Promise<Answer> | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private fails = 0;

  constructor(private store: SaveStore, private storage: Pick<Storage, 'getItem' | 'setItem'> | null, private o: OnlineOptions = {}) {
    this.s = this.load();
    this.seen = this.s.last;
    // A save that is lost must not look like deleted progress. The copy of this file brings it back.
    if (store.lost && hasProgress(this.s.last)) this.fill();
    if (store.hatsLost && this.s.last.hats?.length) store.setHats(this.s.last.hats, this.s.last.hat ?? 0);
    if (store.statsLost && anyStats(this.s.counted)) store.stats = this.s.counted;
    this.touch();
    this.keep();
    store.onWrite = () => { if (this.touch()) this.later(BUNDLE_MS); };
  }

  get on(): boolean { return this.s.on; }
  get code(): string | null { return this.s.code; }
  get name(): string | null { return this.s.name; }
  /** What the player did on all devices, as far as this one knows. */
  get stats(): Stats { return addStats(this.store.stats, this.s.others); }

  // ---------- the state on the device ----------
  private load(): State {
    let o: Record<string, unknown> = {};
    try { o = (JSON.parse(this.storage?.getItem(ONLINE_KEY) ?? '{}') ?? {}) as Record<string, unknown>; } catch { /* starts fresh */ }
    const best: State['best'] = {}, b = (typeof o.best === 'object' && o.best ? o.best : {}) as Record<string, Best | undefined>;
    for (const mode of ['normal', 'hard'] as const) { const v = b[mode]; if (v && isPossible(v.score, v.round)) best[mode] = { score: v.score, round: v.round, sent: v.sent === true }; }
    return {
      on: o.on !== false,
      code: isCode(o.code) ? o.code : null,
      name: cleanName(o.name),
      nameSent: o.nameSent === true,
      last: this.withHats(checkCloud(o.last) ?? toCloud(freshSave(), 0, 0)),
      dirty: o.dirty === true,
      best,
      device: isDevice(o.device) ? o.device : makeDevice(),
      counted: readStats(o.counted), countSent: readStats(o.countSent), others: readStats(o.others),
    };
  }
  /** An older version on the same iPad writes its state without hats. They are still on the device, so they come from there. */
  private withHats(last: CloudSave): CloudSave {
    if (last.hats) return last;
    // Only a deletion leaves a higher number and no progress. It was a deletion of the hats too.
    if (last.gen > this.store.hatsGen && !hasProgress(last)) this.store.setHats([], 0);
    return toCloud({ ...last, hats: this.store.data.hats, hat: this.store.data.hat }, last.gen, last.at);
  }
  private keep(): void {
    if (this.store.hatsGen !== this.s.last.gen) { this.store.hatsGen = this.s.last.gen; this.store.setHats(this.store.data.hats, this.store.data.hat); }
    try { if (this.storage) this.storage.setItem(ONLINE_KEY, JSON.stringify(this.s)); else this.usable = false; } catch { this.usable = false; }
  }
  /** Another tab can write too, so the stored state is the true one. */
  private fresh(): void { if (this.usable) this.s = this.load(); }

  /**
   * Compares the save with the last known one and notes what changed. This also finds changes of the old version at /v2.0/,
   * which knows nothing about the server. A level, a record, or a count only goes down when the player deleted the progress.
   */
  private touch(): boolean {
    this.fresh();
    const was = this.s.last, seen = this.seen, mine = toCloud(this.store.data, seen.gen, seen.at);
    let counts = this.store.stats;
    const wiped = statsFell(this.s.counted, counts);
    const deleted = wiped || mine.finished < seen.finished || mine.endlessBest < seen.endlessBest || (seen.openAll && !mine.openAll) || !!seen.hats?.some((n) => !mine.hats?.includes(n));
    if (deleted) {
      mine.gen = Math.max(was.gen, seen.gen) + 1;
      // The old version deletes the save only. The counts belong to the same progress.
      if (!wiped) this.store.stats = counts = noStats();
      this.s.others = noStats();
      this.store.setHats([], 0);
      mine.hats = []; mine.hat = 0;
    }
    // One more than the last time, so a clock that is wrong does not make this change look old.
    const here = deleted || !sameCloud(mine, seen);
    if (here) mine.at = Math.max(this.time(), was.at + 1, seen.at + 1);
    const next = here ? merge(was, mine) : was, changed = !sameCloud(next, was), counted = !sameStats(counts, this.s.counted);
    this.s.last = this.seen = next;
    this.s.counted = counts;
    if (changed) this.s.dirty = true;
    if (changed || counted) this.keep();
    // Another tab went further. This one follows.
    this.fill();
    return changed;
  }
  private time(): number { return (this.o.now ?? Date.now)(); }

  /** Takes the copy of the server, together with everything that changed on the device since `sent` went out. */
  private take(sent: CloudSave, r: Reply, count: Stats, joined = false): void {
    let got = Online.saveOf(r);
    const others = checkStats(r.body.others);
    if (!others) throw new Failed();
    this.touch();
    const mine = this.s.last;
    // A server of version 2.1 says nothing about hats. So the hats of the device stay, except after a deletion.
    if (!got.hats) got = toCloud({ ...got, ...(!joined && got.gen > mine.gen ? { hats: [], hat: 0 } : { hats: mine.hats, hat: mine.hat }) }, got.gen, got.at);
    // After joining another player, only the deletions since `sent` count, on top of the number of that player.
    const next = sameCloud(mine, sent) ? got : merge(got, joined ? { ...mine, gen: got.gen + mine.gen - sent.gen } : mine);
    // Another device deleted the progress. What this one counted before belongs to it.
    if (!joined && got.gen > mine.gen) this.store.stats = this.s.counted = noStats();
    this.s.last = this.seen = next;
    this.s.countSent = count;
    this.s.others = next.gen === got.gen ? others : noStats();
    this.s.dirty = !sameCloud(next, got);
    this.keep();
    if (this.fill()) this.o.changed?.();
  }
  /** Puts the last known progress into the save of the game. False if it is there already. */
  private fill(): boolean {
    const { gen, at, hats = [], hat = 0, ...progress } = this.s.last;
    if (sameCloud(toCloud(this.store.data, gen, at), this.s.last)) return false;
    // The game changes its settings in place, so it gets its own copy. The view belongs to this device.
    this.store.data = { v: 2, ...progress, began: this.store.data.began || progress.finished > 0, hats: [...hats], hat, settings: { ...progress.settings, view: this.store.data.settings.view } };
    this.store.write();
    return true;
  }

  // ---------- calls ----------
  private async call(method: string, path: string, code: string | null, body?: unknown): Promise<Reply> {
    if (this.o.network?.() === false) throw new Failed();
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // The race also ends a call that does not listen to the signal.
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => { no(new Failed()); stop.abort(); }, WAIT_MS); });
    const work = async (): Promise<Reply> => {
      const r = await (this.o.fetch ?? fetch)(path, {
        method, signal: stop.signal, cache: 'no-store', redirect: 'error', keepalive: this.o.leaving?.() === true,
        headers: { ...(code ? { Authorization: `Bearer ${code}` } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const v = await r.json() as unknown;
      if (typeof v !== 'object' || v === null) throw new Failed();
      return { status: r.status, body: v as Record<string, unknown> };
    };
    const job = work();
    job.catch(() => undefined);
    try { return await Promise.race([job, late]); } catch { throw new Failed(); } finally { clearTimeout(timer); }
  }
  /** Only the own server says "no_player". A login page of a hotel also answers 401 and must not cost the player the code. */
  private static gone = (r: Reply): boolean => r.status === 401 && r.body.error === 'no_player';
  private static saveOf(r: Reply): CloudSave {
    const save = checkCloud(r.body.save);
    if (!save) throw new Failed();
    return save;
  }

  /** One call after the other, so a sync never runs into a deletion. */
  private queue<T>(job: () => Promise<T>): Promise<T> {
    const p = this.tail.then(job);
    this.tail = p.catch(() => undefined);
    return p;
  }
  private later(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { void this.sync(); }, ms);
  }

  /** Sends what is new and takes what other devices sent. Never throws. */
  sync(): Promise<Answer> {
    this.waiting ??= this.queue(() => { this.waiting = null; return this.exchange(); });
    return this.waiting;
  }
  /** Sends at once what still waits, for example when the player leaves the game. */
  flush(): void { this.touch(); if (this.open() || !sameStats(this.s.counted, this.s.countSent)) void this.sync(); }
  /** The counts are not a part of this: the time grows all the time, and it goes out together with the next news. */
  private open(): boolean { return this.s.on && (this.s.code || this.s.name) !== null && (this.s.dirty || !this.s.nameSent || this.unsent().length > 0); }
  private unsent(): DifficultyMode[] { return (['normal', 'hard'] as const).filter((m) => this.s.best[m]?.sent === false); }

  private async exchange(): Promise<Answer> {
    clearTimeout(this.timer);
    this.touch();
    if (!this.s.on || !this.usable) return 'offline';
    // A visitor who only looks at the game costs nothing and leaves nothing. The name makes the player.
    if (!this.s.code && !this.s.name) return 'ok';
    try {
      const sent = this.s.last, name = this.s.name, stats = this.s.counted, news = { save: sent, device: this.s.device, stats };
      if (!this.s.code) {
        const r = await this.call('POST', '/api/player', null, { name, ...news });
        this.refused(r);
        if (r.status !== 201 || !isCode(r.body.code)) throw new Failed();
        Online.saveOf(r);
        this.fresh();
        this.s.code = r.body.code;
        this.s.nameSent = name === this.s.name;
        this.keep();
        this.take(sent, r, stats);
        this.o.changed?.();
      } else {
        const r = await this.call('PUT', '/api/progress', this.s.code, news);
        if (Online.gone(r)) { this.forget(); return 'ok'; }
        if (r.status !== 200) throw new Failed();
        this.take(sent, r, stats);
        // Another device, or the owner of the game, changed the name.
        const now = cleanName(r.body.name);
        if (this.s.nameSent && now && now !== this.s.name) { this.s.name = now; this.keep(); this.o.changed?.(); }
      }
      if (!this.s.nameSent && this.s.name) {
        const mine = this.s.name, r = await this.call('PUT', '/api/name', this.s.code, { name: mine });
        this.refused(r);
        if (r.status !== 200) throw new Failed();
        this.fresh();
        this.s.nameSent = mine === this.s.name;
        this.keep();
      }
      for (const mode of this.unsent()) {
        const { score, round } = this.s.best[mode]!;
        const r = await this.call('POST', '/api/scores', this.s.code, { mode, score, round, version: this.o.version ?? '0.0' });
        // The server refuses an impossible score with 400. Sending it again does not help.
        if (r.status !== 200 && r.status !== 400) throw new Failed();
        this.fresh();
        const b = this.s.best[mode];
        if (b?.score === score) b.sent = true;
        this.keep();
      }
      this.fails = 0;
      if (this.open()) this.later(BUNDLE_MS);
      return 'ok';
    } catch {
      if (this.open()) this.later(RETRY_MS * 2 ** Math.min(4, this.fails++));
      return 'offline';
    }
  }

  /** A server with a newer list of bad words can refuse a name that this game took. A name from the word lists always works. */
  private refused(r: Reply): void {
    if (r.status !== 400 || r.body.error !== 'bad_name') return;
    this.fresh();
    this.s.name = randomName(this.o.random);
    this.s.nameSent = false;
    this.keep();
    this.o.changed?.();
    throw new Failed();
  }

  /** The online data is gone, here or on another device. The progress on this device stays, and nothing goes out any more. */
  private forget(): void {
    this.fresh();
    Object.assign(this.s, { on: false, code: null, best: {}, nameSent: false, dirty: true, countSent: noStats(), others: noStats() });
    this.keep();
    this.o.changed?.();
  }

  // ---------- what the player does ----------
  /** Notes an endless score. The next sync sends it. */
  score(mode: DifficultyMode, score: number, round: number): void {
    this.fresh();
    if (!this.s.on || !isPossible(score, round) || score <= (this.s.best[mode]?.score ?? 0)) return;
    this.s.best[mode] = { score, round, sent: false };
    this.keep();
    this.later(BUNDLE_MS);
  }

  /** The first name makes the player on the server, a later one changes it. The game goes on at once. */
  setName(text: string): void {
    this.fresh();
    const name = cleanName(text);
    if (!name || name === this.s.name) return;
    this.s.name = name;
    this.s.nameSent = false;
    this.keep();
    void this.sync();
  }

  /** This device joins the player of the code. Both sides keep their best progress. */
  useCode(code: string): Promise<Answer | 'wrong'> {
    return this.queue(async () => {
      this.touch();
      if (!isCode(code)) return 'wrong';
      if (!this.usable) return 'offline';
      const sent = this.s.last, old = this.s.code, stats = this.s.counted;
      try {
        const r = await this.call('POST', '/api/recover', code, { save: sent, device: this.s.device, stats, ...(old && old !== code ? { leave: old } : {}) });
        if (Online.gone(r)) return 'wrong';
        if (r.status !== 200) throw new Failed();
        Online.saveOf(r);
        this.fresh();
        this.s.on = true;
        this.s.code = code;
        this.s.name = cleanName(r.body.name) ?? this.s.name ?? randomName(this.o.random);
        this.s.nameSent = true;
        this.keep();
        this.take(sent, r, stats, true);
        if (this.open()) this.later(BUNDLE_MS);
        return 'ok';
      } catch { return 'offline'; }
    });
  }

  /** Deletes everything that the server has about this player. */
  deleteOnline(): Promise<Answer> {
    return this.queue(async () => {
      this.fresh();
      if (!this.s.code) { this.forget(); return 'ok'; }
      try {
        const r = await this.call('DELETE', '/api/player', this.s.code);
        // "No player" means that an earlier try worked and only its answer got lost.
        if (r.status !== 200 && !Online.gone(r)) throw new Failed();
        this.forget();
        return 'ok';
      } catch { return 'offline'; }
    });
  }

  turnOn(): Promise<Answer> {
    this.fresh();
    this.s.on = true;
    this.keep();
    return this.sync();
  }

  /** The list of the best bees, or null without a connection. Own news goes out first, so the own place is right. */
  async board(mode: DifficultyMode): Promise<Board | null> {
    this.touch();
    if (this.open() && await this.sync() === 'offline' && this.usable) return null;
    try {
      const r = await this.call('GET', `/api/scores?mode=${mode}`, this.s.code);
      if (r.status !== 200 || !Array.isArray(r.body.top)) throw new Failed();
      const row = (v: Record<string, unknown>, place: number | null, me: boolean): Row => ({ place, name: String(v.name), score: Number(v.score), me });
      const me = r.body.me as Record<string, unknown> | null;
      return {
        top: (r.body.top as Record<string, unknown>[]).map((v, i) => row(v, i + 1, v.me === true)),
        me: me ? row(me, typeof me.place === 'number' ? me.place : null, true) : null,
      };
    } catch { return null; }
  }
}
