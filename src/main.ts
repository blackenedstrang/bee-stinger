import { audio, type Sfx, type Track } from './audio';
import { LINES } from './audio/lines';
import { isEndlessOpen, isLevelOpen, SaveStore } from './core/save';
import { Hive } from './sim/hive';
import { endlessLevel, LEVELS, type LevelDef } from './sim/levels';
import { createRobot } from './sim/robot';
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
  let run: { kind: 'story'; n: number } | { kind: 'endless'; seed: number; lap: number; score: number } | null = null;
  let robot: ReturnType<typeof createRobot> | null = null;
  let thumbs: ReturnType<typeof createRobot> | null = null;
  let hello = 0;

  const uiRoot = document.getElementById('ui')!;
  uiRoot.style.visibility = 'hidden';
  const say = (line: string) => { const text = LINES[line] ?? ''; if (text) ui.caption(text, Math.max(audio.voice(line) + 500, readMs(text))); };
  const hold = (v: boolean) => { paused = v; if (v) { ui.releaseControls(); audio.pause(); } else audio.resume(); };
  const keepScore = () => { if (run?.kind === 'endless' && world) store.endlessScore(run.score + world.score); };
  const ui = createUi(uiRoot, store, {
    play: () => void start(),
    playLevel: (n) => void playLevel(n),
    playEndless: () => startEndless(),
    pause: () => { hold(true); ui.showPause(); },
    resume: () => hold(false),
    restartLevel: () => { keepScore(); audio.resume(); if (run?.kind === 'story') begin(LEVELS[run.n - 1]!); else startEndless(); },
    goHome: () => { keepScore(); audio.resume(); goHome(); },
    view: (v) => stage.show(v),
    wheel: (points) => stage.wheel(points),
  });
  const stage = new Stage(document.getElementById('game')!);
  stage.show(store.data.settings.view);

  async function start(): Promise<void> {
    audio.unlock();
    if (store.data.finished === 0) { audio.music('title'); await ui.story(STORY.intro!); }
    goHome();
  }
  function goHome(line?: string): void {
    audio.stopVoice();
    world = null; run = null;
    hive = new Hive(store.data.finished, (n) => isLevelOpen(store.data, n), isEndlessOpen(store.data));
    stage.showHive(hive);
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
    begin(LEVELS[n - 1]!);
  }
  function startEndless(): void { run = { kind: 'endless', seed: Date.now() % 100000, lap: 0, score: 0 }; begin(endlessLevel(run.seed, 0)); }
  function begin(def: LevelDef, hearts?: number): void {
    audio.stopVoice();
    hive = null;
    world = new World(def, store.data.mode, store.data.honey, hearts);
    stage.effects.blood = store.data.settings.blood;
    stage.crowned = store.data.finished >= LEVELS.length;
    stage.showWorld(world);
    ui.releaseControls();
    ui.showGame();
    ui.banner(def.name);
    audio.music(MUSIC(def.theme));
    paused = false;
    // The level stands still until all materials are ready, so that nothing stutters in the first fight.
    loading = true;
    const mine = world;
    void stage.warmUp().then(() => { if (world === mine) loading = false; });
  }
  async function won(w: World): Promise<void> {
    paused = true;
    ui.releaseControls();
    if (run?.kind === 'endless') {
      store.data.honey = w.bee.honey;
      run.score += w.score; run.lap++;
      if (store.endlessScore(run.score)) ui.banner(`New record: ${run.score}!`);
      store.write();
      begin(endlessLevel(run.seed, run.lap), w.bee.hearts);
      return;
    }
    const n = w.n;
    store.finishLevel(n, w.bee.honey);
    if (n === LEVELS.length) { audio.music('ending'); await ui.story(STORY.ending!); }
    await ui.levelDone(n);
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
      else if (n.type === 'won') void won(w);
    }
  }
  let phase = '';
  function show(w: World): void {
    const b = w.bee, target = w.aim();
    ui.setAim(!!target); stage.target = target; ui.setBlind(Math.min(1, b.blind)); ui.setFast(b.fast / T.bee.fastTime);
    ui.setGrab(b.held ? 'throw' : w.nearBox() ? 'take' : 'none');
    ui.hud({ hearts: b.hearts, honey: Math.round(b.honey), honeyOn: true, honeyReady: b.honey >= T.honey.cost, goal: w.goal(), boss: w.boss && w.phase === 'fight' ? { name: w.def.bossName, now: w.boss.lives, max: w.boss.max } : null, canFly: w.fly, score: run?.kind === 'endless' ? run.score + w.score : null });
    if (w.phase !== phase) { phase = w.phase; if (phase === 'fight') audio.music(w.def.boss === 'king' ? 'king' : 'boss'); else if (phase === 'way') audio.music(MUSIC(w.theme)); }
  }

  let last = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (paused || (world && loading)) return;
    if (world) {
      // Long pictures are cut into short steps, so that nothing flies through a door.
      const w = world, total = dt * speed, steps = Math.max(1, Math.ceil(total / 0.02)), input = stage.steer(ui.read(), dt);
      for (let i = 0; i < steps && world === w; i++) {
        w.step(total / steps, robot ? robot(w, total / steps) : i === 0 ? input : { ...input, lookX: 0, lookY: 0 });
      }
      news(w);
      if (world === w) show(w);
    } else if (hive) {
      const n = hive.step(dt, stage.steer(ui.read(), dt));
      if (n !== null) { audio.sfx('door'); if (n === 0) startEndless(); else void playLevel(n); }
    }
    stage.frame(dt);
    if (world) ui.setMark(stage.mark(dt));
  };

  audio.setMusic(store.data.settings.music);
  audio.setSound(store.data.settings.sound);
  const bar = document.getElementById('loading-bar');
  if (bar) bar.style.width = '60%';
  await nextPicture();
  hive = new Hive(store.data.finished, (n) => isLevelOpen(store.data, n), isEndlessOpen(store.data));
  stage.showHive(hive);
  await stage.warmUp();
  stage.frame(0);
  document.getElementById('loading')?.remove();
  ui.showTitle();
  uiRoot.style.visibility = '';
  let fresh: ReturnType<typeof keepFresh> | null = null;
  requestAnimationFrame(loop);

  document.addEventListener('visibilitychange', () => { if (!document.hidden) return; keepScore(); if (!paused) { hold(true); ui.showPause(); } });
  stage.renderer.domElement.addEventListener('webglcontextlost', () => { keepScore(); location.reload(); });
  void navigator.storage?.persist?.().catch(() => false);
  if ('serviceWorker' in navigator && import.meta.env.PROD) fresh = keepFresh(`${import.meta.env.BASE_URL}sw.js`, () => !!world || !!document.querySelector('.story'));

  // The page with "?test" lets a robot play. It changes nothing for a player.
  if (test) {
    Object.assign(window, {
      __bee: {
        store, stage, world: () => world, hive: () => hive, info: () => stage.renderer.info.render,
        start: (n: number) => { audio.unlock(); run = { kind: 'story', n }; begin(LEVELS[n - 1]!); },
        endless: (seed: number, lap: number) => { run = { kind: 'endless', seed, lap, score: 0 }; begin(endlessLevel(seed, lap)); },
        robot: (on: boolean, times = 1) => { robot = on ? createRobot() : null; speed = times; },
        plan: (dt: number) => { thumbs ??= createRobot(1, stage.view === 'side'); return world ? thumbs(world, dt) : null; },
        home: () => goHome(),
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
