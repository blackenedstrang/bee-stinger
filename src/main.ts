import { keepFresh } from './update';
import { audio } from './audio';
import { LINES } from './audio/lines';
import { buildLap, endlessScale, seeded } from './core/endless';
import { SaveStore } from './core/save';
import { TUNING } from './core/tuning';
import type { Host, LevelResult, Run } from './game/level';
import { GameHost } from './game/scene';
import { BOSS_ROOMS, ENDLESS_PIECES, ENDLESS_START, LEVELS } from './levels';
import { createUi, type StoryPage } from './ui';
import { readMs } from './ui/logic';

function openStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

const STORY: Record<string, StoryPage[]> = {
  intro: [{ art: ['story_hive', 'story_pot_empty', 'bgbee1'], line: 'intro1' }, { art: ['beeking', 'bee_idle'], line: 'intro2' }],
  escape: [{ art: ['story_moon', 'king_walk1'], line: 'moon_escape' }, { art: ['story_rocket', 'king_jump', 'story_hive'], line: 'moon_escape2' }],
  ending: [{ art: ['bee_armed', 'king_hurt'], line: 'end1' }, { art: ['crown', 'bee_idle', 'bgbee1'], line: 'end2' }, { art: ['story_hive', 'logo_bee', 'crown'], line: 'end3' }],
};

async function main(): Promise<void> {
  const store = new SaveStore(openStorage());
  const query = new URLSearchParams(location.search);
  let current: { kind: 'level'; n: number } | { kind: 'endless' } | null = null;
  let playing = false;
  let endless = { lap: 0, score: 0, hearts: TUNING.bee.maxHearts as number, rng: seeded(Date.now() & 0xffffff) };

  const keepScore = () => { const l = game.level; if (current?.kind === 'endless' && l) store.endlessScore(l.state().score); };
  const setPaused = (v: boolean) => { game.paused = v; if (v) audio.pause(); else audio.resume(); };
  // The menus stay hidden until the pictures are ready. If not, an early tap on Play is lost.
  const uiRoot = document.getElementById('ui')!;
  uiRoot.style.visibility = 'hidden';
  const ui = createUi(uiRoot, store, {
    playLevel: (n) => void playLevel(n),
    playEndless: () => { endless = { ...endless, lap: 0, score: 0, hearts: TUNING.bee.maxHearts }; startEndless(); },
    pause: () => { if (playing) { ui.releaseControls(); setPaused(true); ui.showPause(); } },
    resume: () => { ui.showGame(); setPaused(false); },
    restartLevel: () => { keepScore(); audio.resume(); if (current?.kind === 'level') startLevel(current.n); else { endless = { ...endless, lap: 0, score: 0, hearts: TUNING.bee.maxHearts }; startEndless(); } },
    quitToMap: () => { keepScore(); audio.resume(); toMap(); },
  });

  const bar = document.getElementById('loading-bar');
  const game = await GameHost.create(document.getElementById('game')!, (p) => { if (bar) bar.style.width = `${Math.round(p * 100)}%`; });
  document.getElementById('loading')?.remove();

  const host = (finish: (r: LevelResult) => void): Host => ({
    controls: ui.controls,
    hud: (s) => ui.hud(s),
    say: (line) => { const ms = audio.voice(line); ui.caption(LINES[line] ?? '', Math.max(ms + 500, readMs(LINES[line] ?? ''))); },
    tell: (text, ms) => ui.caption(text, ms, true),
    blood: () => store.data.settings.blood,
    won: (honey) => { if (current?.kind === 'level') store.finishLevel(current.n, honey); },
    finish,
    endlessScore: (score) => { ui.banner(store.endlessScore(score) ? `New record: ${score}!` : `Score: ${score}`); },
  });

  let fresh: ReturnType<typeof keepFresh> | null = null;
  function toMap(): void {
    playing = false;
    current = null;
    game.stop();
    ui.showMap();
    audio.music('title');
    fresh?.check();
  }
  async function playLevel(n: number): Promise<void> {
    if (n === 1 && store.data.finished === 0) { audio.music('title'); await ui.story(STORY.intro!); }
    startLevel(n);
  }
  function begin(run: Run, finish: (r: LevelResult) => void, title: string): void {
    if (!playing) ui.releaseControls();
    audio.stopVoice();
    game.start(run, host(finish));
    ui.showGame();
    ui.banner(title);
    playing = true;
  }
  function startLevel(n: number): void {
    const level = LEVELS[n - 1]!;
    current = { kind: 'level', n };
    begin(
      { chunks: level.chunks, rule: level.rule, boss: level.boss ?? null, n, mode: store.data.mode, honey: store.data.honey, endless: null },
      (r) => void finishLevel(n, r),
      level.name,
    );
  }
  async function finishLevel(n: number, r: LevelResult): Promise<void> {
    playing = false;
    ui.releaseControls();
    store.finishLevel(n, r.honey);
    if (n === 8) await ui.story(STORY.escape!);
    if (n === 9) { audio.music('ending'); await ui.story(STORY.ending!); }
    const next = n < LEVELS.length ? n + 1 : null;
    const choice = await ui.levelDone(n, next);
    if (choice === 'next' && next) void playLevel(next); else toMap();
  }
  function startEndless(): void {
    current = { kind: 'endless' };
    const lap = buildLap(ENDLESS_PIECES, BOSS_ROOMS, ENDLESS_START, endless.rng, endless.lap);
    begin(
      { chunks: lap.chunks, rule: 'open', boss: lap.boss, n: 0, mode: store.data.mode, honey: store.data.honey, endless: { ...endless, ...endlessScale(endless.lap) } },
      (r) => {
        store.data.honey = r.honey;
        store.endlessScore(r.score);
        store.write();
        endless = { ...endless, lap: endless.lap + 1, score: r.score, hearts: r.hearts };
        // The old round must finish its frame before the next one starts.
        setTimeout(() => { if (current?.kind === 'endless') startEndless(); }, 0);
      },
      endless.lap === 0 ? 'Endless' : `Round ${endless.lap + 1}`,
    );
  }

  audio.setMusic(store.data.settings.music);
  audio.setSound(store.data.settings.sound);
  ui.showTitle();
  uiRoot.style.visibility = '';

  document.addEventListener('visibilitychange', () => { if (document.hidden) keepScore(); if (document.hidden && playing && !game.level?.paused) { ui.releaseControls(); setPaused(true); ui.showPause(); } });
  void navigator.storage?.persist?.().catch(() => false);
  if ('serviceWorker' in navigator && import.meta.env.PROD) fresh = keepFresh(`${import.meta.env.BASE_URL}sw.js`, () => playing || !!document.querySelector('.story'));

  // The page with "?test" gives the test robot a view of the game. It changes nothing for a player.
  if (query.has('test')) {
    Object.assign(window, {
      __bee: {
        state: () => game.level?.state() ?? null,
        grid: () => game.level?.map.grid ?? [],
        route: () => game.level?.map.route ?? [],
        speed: (v: number) => { if (game.level) game.level.speed = v; },
        start: (n: number) => { audio.unlock(); startLevel(n); },
        endless: (lap: number, seed: number) => { endless = { lap, score: 0, hearts: 3, rng: seeded(seed) }; startEndless(); },
        warp: (x: number, y: number) => game.level?.bee.place(x, y),
        give: (honey: number) => { if (game.level) game.level.bee.honey.amount = honey; },
        controls: ui.controls,
        level: () => game.level,
        store,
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
