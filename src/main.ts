import { audio, type Sfx, type Track } from './audio';
import { LINES } from './audio/lines';
import { createCorners } from './corners';
import { HOME_LEVEL, isEndlessOpen, isLevelOpen, levelAfter, SaveStore, type DifficultyMode } from './core/save';
import type { Stats } from './core/stats';
import { Online } from './online/sync';
import { Hive } from './sim/hive';
import { levelOf, LEVELS, type LevelDef } from './sim/levels';
import { createRobot } from './sim/robot';
import { landLevel, landOf, type WildStart } from './sim/wild';
import { countable, ROUNDS_MOST } from './online/score';
import { T } from './sim/tuning';
import { CAVES, type News, type Theme } from './sim/types';
import { World } from './sim/world';
import { createUi, type StoryPage } from './ui';
import { readMs } from './ui/logic';
import { keepFresh } from './update';
import { Stage } from './view/stage';

const STORY: Record<string, StoryPage[]> = {
  intro: [{ art: ['story_hive', 'story_pot_empty', 'bgbee1'], line: 'intro1' }, { art: ['beeking', 'bee_idle'], line: 'intro2' }],
  king: [{ art: ['king_jump', 'story_hive'], line: 'king_fall' }],
  ending: [{ art: ['bee_armed', 'king_hurt'], line: 'end1' }, { art: ['crown', 'bee_idle', 'bgbee1'], line: 'end2' }, { art: ['story_hive', 'logo_bee', 'crown'], line: 'end3' }],
};
const MUSIC = (t: Theme): Track => (CAVES.includes(t) ? 'cave' : t === 'moon' || t === 'night' ? 'moon' : t === 'hive' ? 'hive' : 'forest');
const openStorage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const nextPicture = () => new Promise<void>((r) => { requestAnimationFrame(() => requestAnimationFrame(() => r())); });

async function main(): Promise<void> {
  const store = new SaveStore(openStorage()), test = new URLSearchParams(location.search).has('test');
  let world: World | null = null, hive: Hive | null = null, paused = true, loading = false, speed = 1;
  let run: { kind: 'story'; n: number } | { kind: 'wild'; /** How many lands the bee saw since it left the hive. */ lands: number; score: number; mode: DifficultyMode } | null = null;
  let robot: ReturnType<typeof createRobot> | null = null;
  let thumbs: ReturnType<typeof createRobot> | null = null;
  let hello = 0;

  const uiRoot = document.getElementById('ui')!;
  uiRoot.style.visibility = 'hidden';
  const say = (line: string) => { const text = LINES[line] ?? ''; if (text) ui.caption(text, Math.max(audio.voice(line) + 500, readMs(text))); };
  const hold = (v: boolean) => { paused = v; if (v) { ui.releaseControls(); audio.pause(); } else audio.resume(); };
  const record = (mode: DifficultyMode, all: number, lands: number) => {
    const round = Math.min(lands, ROUNDS_MOST), score = countable(all, round);
    online.score(mode, score, round);
    store.count({ [mode]: score, round });
    return store.endlessScore(score);
  };
  // What happened since the last write. The time and the bears go into the storage every few seconds, not in each picture.
  const tally = { bosses: 0, bears: 0, seconds: 0 };
  const keepCounts = (more: Partial<Stats> = {}) => {
    const seconds = Math.floor(tally.seconds);
    if (seconds || tally.bears || tally.bosses || more.won) store.count({ ...tally, ...more, seconds });
    tally.bosses = tally.bears = 0;
    tally.seconds -= seconds;
  };
  const keepScore = () => { if (run?.kind === 'wild' && world) record(run.mode, run.score + world.score, run.lands); };
  // The storage of the device is the first place for the progress. Nothing here waits for the server.
  const online = new Online(store, openStorage(), {
    version: __VERSION__,
    network: () => navigator.onLine !== false,
    leaving: () => document.hidden,
    changed: () => {
      if (hive && !world && doorsOf() !== doors) showDoors();
      ui.refresh(store.data.finished);
    },
  });
  const ui = createUi(uiRoot, store, online, {
    play: () => void start(),
    playLevel: (n) => void playLevel(n),
    playWild: () => startWild(),
    pause: () => { keepCounts(); hold(true); ui.showPause(); },
    resume: () => hold(false),
    restartLevel: () => { keepScore(); keepCounts(); audio.resume(); if (run?.kind === 'story') begin(levelOf(run.n)); else startWild(); },
    goHome: () => { keepScore(); keepCounts(); online.flush(); audio.resume(); goHome(); },
    hats: () => corners.hats(ui),
    view: (v) => stage.show(v),
    wheel: (points) => stage.wheel(points),
  });
  const stage = new Stage(document.getElementById('game')!), corners = createCorners(stage, store, openStorage());
  stage.show(store.data.settings.view);

  /** What the doors of the hive show. */
  const doorsOf = () => `${store.data.finished} ${store.data.openAll}`;
  let doors = '';
  function showDoors(): void {
    const next = new Hive(store.data.finished, (n) => isLevelOpen(store.data, n), isEndlessOpen(store.data));
    // Another device opened a door while the bee flies here. The bee stays where it is.
    if (hive) next.bee = hive.bee;
    doors = doorsOf();
    hive = next;
    stage.showHive(next);
  }
  async function start(): Promise<void> {
    audio.unlock();
    // A new bee starts in its broken hive and finds the way out.
    if (!store.data.began) { audio.music('title'); await ui.story(STORY.intro!); void playLevel(HOME_LEVEL); return; }
    goHome();
  }
  function goHome(line?: string): void {
    audio.stopVoice();
    world = null; run = null;
    hive = null;
    showDoors();
    ui.releaseControls();
    ui.showHive({ pots: store.data.finished });
    audio.music('hive');
    paused = false;
    fresh?.check();
    say(line ?? `hive_hello${(hello++ % 3) + 1}`);
  }
  async function playLevel(n: number): Promise<void> {
    paused = true;
    audio.stopVoice();
    if (n === LEVELS.length) await ui.story(STORY.king!);
    run = { kind: 'story', n };
    begin(levelOf(n));
  }
  /** The bee goes on in the land where it was the last time. */
  function startWild(): void { run = { kind: 'wild', lands: 1, score: 0, mode: store.data.mode }; goToLand(store.wild.land, 'start'); }
  function goToLand(land: number, from: WildStart['from'], hearts?: number): void {
    store.visit(land);
    begin(landLevel({ land, from, pals: store.wild.pals }), hearts);
  }
  /** Through a gate to the next land, or back to the one before. */
  function travel(w: World, to: number): void {
    if (run?.kind !== 'wild') return;
    keepScore(); keepCounts();
    store.data.honey = w.bee.honey; store.write();
    run.score += w.score; run.lands++;
    goToLand(to, to < w.def.wild!.land ? 'end' : 'start', w.bee.hearts);
  }
  function begin(def: LevelDef, hearts?: number): void {
    audio.stopVoice();
    hive = null;
    // A trip through the open world keeps its difficulty, also if another device changes the setting.
    world = new World(def, run?.kind === 'wild' ? run.mode : store.data.mode, store.data.honey, hearts);
    stage.effects.blood = store.data.settings.blood;
    stage.crowned = store.data.finished >= LEVELS.length;
    stage.showWorld(world);
    ui.releaseControls();
    ui.showGame();
    ui.setWorld(def.theme);
    ui.banner(def.name);
    audio.music(MUSIC(def.theme));
    paused = false;
    // The level stands still until all materials are ready, so that nothing stutters in the first fight.
    loading = true;
    const mine = world;
    void stage.warmUp().then(() => { corners.warmUp(); if (world === mine) loading = false; });
  }
  async function won(w: World): Promise<void> {
    paused = true;
    ui.releaseControls();
    keepCounts({ won: 1 });
    const n = w.n;
    store.finishLevel(n, w.bee.honey);
    void online.sync();
    if (n === LEVELS.length) { audio.music('ending'); await ui.story(STORY.ending!); }
    const next = levelAfter(n), what = await ui.levelDone(n);
    if (what === 'next' && next !== null) { void playLevel(next); return; }
    goHome(n === LEVELS.length ? 'pots_full' : `home${(n % 3) + 1}`);
  }
  function news(w: World): void {
    for (const n of w.news.splice(0) as News[]) {
      stage.news(n);
      // A sound far away is no help to the player.
      if (n.type === 'sfx' && (!n.at || Math.hypot(n.at.x - w.bee.x, n.at.z - w.bee.z) < 45)) audio.sfx(n.name as Sfx);
      else if (n.type === 'say') say(n.line);
      else if (n.type === 'tell') ui.caption(n.text, readMs(n.text), true);
      else if (n.type === 'hurt') ui.hurt();
      else if (n.type === 'friend') { store.befriend(n.pal); ui.banner(`${n.pal.name} the ${n.pal.kind} is your friend!`); }
      else if (n.type === 'travel') { travel(w, n.to); return; }
      else if (n.type === 'hat') { const first = store.findHat(n.hat); if (first) ui.banner('A new hat!'); say(first ? 'hat_new' : 'hat_again'); } else if (n.type === 'won') void won(w);
    }
  }
  /** A friend explains each corner of the hive the first time that the bee comes near it. */
  const told = new Set<string>();
  function corner(kind: 'mirror' | 'statue'): void { if (!told.has(kind)) { told.add(kind); say(`hive_${kind}`); } }
  let phase = '';
  function show(w: World): void {
    const b = w.bee, target = w.aim();
    ui.setAim(!!target); stage.target = target; ui.setBlind(Math.min(1, b.blind)); ui.setFast(b.fast / T.bee.fastTime);
    ui.setGear(w.gear, w.helpers); ui.setBlocked(!!w.ghost && !w.ghost.ok);
    ui.setGrab(b.held ? 'throw' : w.nearBox() ? 'take' : 'none');
    ui.hud({ hearts: b.hearts, honey: Math.round(b.honey), honeyOn: !w.def.dry, honeyReady: b.honey >= T.honey.cost, goal: w.goal(), boss: w.boss && w.phase === 'fight' ? { name: w.def.bossName, now: w.boss.lives, max: w.boss.max } : null, canFly: w.fly, score: run?.kind === 'wild' ? run.score + w.score : null });
    if (w.phase !== phase) { phase = w.phase; if (phase === 'fight') audio.music(w.def.boss === 'king' ? 'king' : 'boss'); else if (phase === 'way') audio.music(MUSIC(w.theme)); }
  }

  let last = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (corners.frame(dt)) return;
    if (paused || (world && loading)) return;
    tally.seconds += dt;
    if (tally.seconds > 15) keepCounts();
    if (world) {
      // Long pictures are cut into short steps, so that nothing flies through a door.
      const w = world, total = dt * speed, steps = Math.max(1, Math.ceil(total / 0.02)), input = stage.steer(ui.read(), dt);
      const bears = w.beaten, boss = w.bossBeaten;
      for (let i = 0; i < steps && world === w; i++) {
        w.step(total / steps, robot ? robot(w, total / steps) : i === 0 ? input : { ...input, lookX: 0, lookY: 0 });
      }
      tally.bears += w.beaten - bears;
      if (w.bossBeaten && !boss) tally.bosses++;
      news(w);
      if (world === w) show(w);
    } else if (hive) {
      const input = stage.steer(ui.read(), dt), n = hive.step(dt, input), near = hive.near?.kind;
      ui.setGrab(near ?? 'none');
      if (near) corner(near);
      if (near && input.grab) { audio.sfx('tap'); if (near === 'mirror') corners.hats(ui); else corners.statuePage(ui); } else if (n !== null) { audio.sfx('door'); if (n === 0) startWild(); else void playLevel(n); }
    }
    stage.frame(dt);
    if (world) ui.setMark(stage.mark(dt));
  };

  audio.setMusic(store.data.settings.music);
  audio.setSound(store.data.settings.sound);
  const bar = document.getElementById('loading-bar');
  if (bar) bar.style.width = '60%';
  await nextPicture();
  showDoors();
  await stage.warmUp();
  stage.frame(0);
  document.getElementById('loading')?.remove();
  ui.showTitle();
  uiRoot.style.visibility = '';
  let fresh: ReturnType<typeof keepFresh> | null = null;
  requestAnimationFrame(loop);
  void online.sync();
  window.addEventListener('online', () => void online.sync());

  document.addEventListener('visibilitychange', () => { if (!document.hidden) return; keepScore(); keepCounts(); online.flush(); if (!paused) { hold(true); ui.showPause(); } });
  stage.renderer.domElement.addEventListener('webglcontextlost', () => { keepScore(); keepCounts(); location.reload(); });
  void navigator.storage?.persist?.().catch(() => false);
  if ('serviceWorker' in navigator && import.meta.env.PROD) fresh = keepFresh(`${import.meta.env.BASE_URL}sw.js`, () => !!world || !!document.querySelector('.story, .code-page, .name-page'));

  // The page with "?test" lets a robot play. It changes nothing for a player.
  if (test) {
    Object.assign(window, {
      __bee: {
        store, online, stage, world: () => world, hive: () => hive, info: () => stage.renderer.info.render,
        start: (n: number) => { audio.unlock(); run = { kind: 'story', n }; begin(levelOf(n)); },
        wild: (land: number) => { store.visit(land); startWild(); }, landOf,
        robot: (on: boolean, times = 1) => { robot = on ? createRobot() : null; speed = times; },
        plan: (dt: number) => { thumbs ??= createRobot(1, stage.view === 'side'); return world ? thumbs(world, dt) : null; },
        home: () => goHome(), corners, news: () => world && news(world),
        state: () => world && { n: world.n, phase: world.phase, zone: world.zone, time: world.time, deaths: world.deaths, x: world.bee.x, y: world.bee.y, z: world.bee.z, yaw: world.bee.yaw, pitch: world.bee.pitch, hearts: world.bee.hearts, honey: world.bee.honey, lives: world.boss?.lives ?? null, paused },
      },
    });
  }
}

main().catch(() => {
  // The start failed, for example because the iPad had too little memory. A second try usually helps.
  document.getElementById('loading')?.remove();
  const again = document.createElement('button');
  again.textContent = 'Try again';
  again.style.cssText = 'position:fixed;inset:0;margin:auto;width:260px;height:90px;border-radius:45px;border:5px solid #3b2314;background:#ffd34d;font:800 32px system-ui';
  again.addEventListener('click', () => location.reload());
  document.body.append(again);
});
