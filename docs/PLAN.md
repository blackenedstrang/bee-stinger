# Bee Stinger: implementation plan

Goal: build the game in [SPEC.md](SPEC.md) as static files that run on an iPad, also without a network connection.

Tech stack: Phaser 4.3.0 (Arcade Physics), TypeScript, Vite, Vitest, Playwright.

## Architecture

- `src/core/` holds the rules without Phaser: numbers, honey, hearts, save, level maps, endless mode. Vitest tests it in Node.
- `src/game/` holds the one Phaser scene that plays a level. It runs its own fixed step of 1/60 second, so the game has the same speed at 30, 60, and 120 frames each second.
- `src/ui/` holds everything that is not the game world, as HTML above the canvas: title, map, settings, pause, story, hearts, honey, captions, and touch controls. HTML text stays sharp, and pointer capture handles two thumbs.
- `src/art/` holds all pictures as SVG text in code. The game draws them to textures at the start. No picture files.
- `src/audio/` makes the effects and the music with Web Audio in code. Only the bee voices are files, in `public/voice/`.
- `src/levels/` holds the level maps as text.
- A service worker stores all files after the first visit, so the game works offline.

## Global constraints

- World: one tile is 64 pixels, a level is 12 rows (768 pixels) high, and the view is 640 world pixels high.
- Target device: iPad Air 3, 1112 x 834 points, landscape, 2 device pixels for each point.
- No request goes to another site. No trackers. No names, age, or photo of the child.
- `dist/` stays under 20 MB, and no file is larger than 25 MiB.
- All pictures and sounds are original or public domain. `docs/CREDITS.md` lists the sources. Do not copy anything from a Red Ball game.
- `src/core/` and `src/levels/` never import Phaser.
- All numbers for playtests are in `src/core/tuning.ts`.

## Contract: art (`src/art/`)

`src/art/index.ts` exports `ART: Record<string, Art>` with `interface Art { w: number; h: number; svg: string }`. `w` and `h` are the size in world pixels. `svg` is a complete `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 w h" width="w" height="h">` text without `<text>`, external links, filters, or fonts. Ids of gradients start with the art key, so that two pictures in one HTML page never collide. Characters look to the RIGHT. Feet or the lowest point touch the bottom edge.

Style: bright cartoon, dark brown outline `#3b2314` about 3 pixels wide with round joins, soft two-tone shading, round shapes, big eyes with a highlight.

Characters (`src/art/characters.ts`):

| Keys | Size | Notes |
|---|---|---|
| `bee_idle` `bee_fly` `bee_sting` `bee_hurt` `bee_armed` `bee_stuck` | 64x56 | No wings in the picture. `bee_sting`: body bent, stinger forward. `bee_armed`: holds its stinger like a blaster. `bee_stuck` is not used by the game: leave it out |
| `bee_wing` | 34x40 | One wing, root at the bottom centre |
| `stinger` | 34x12 | The shot, points right |
| `crown` | 34x24 | |
| `bear_walk1` `bear_walk2` `bear_crouch` `bear_hop` `bear_stuck1` `bear_stuck2` `bear_sleep` `bear_alarm` | 112x112 | Grizzly bear. Stuck: honey on the feet, 2 licks it. Alarm: holds a hand siren |
| `bat_fly1` `bat_fly2` `bat_screech` `bat_stuck` | 108x84 | Bear-bat: grizzly head and body with bat wings. Funny and a little scary |
| `baby_fly1` `baby_fly2` | 54x44 | Tiny baby bear-bat |
| `gbear_*` `mbear_*` `king_*` with `walk1` `walk2` `crouch` `jump` `throw` `charge` `stuck` `hurt` | 230x220 | Giant bear with a scar, moon bear in silver with a space helmet, Bear King with crown and red cape |
| `gbat_*` with `fly1` `fly2` `dive` `screech` `stuck` `hurt` | 250x190 | Giant bear-bat |
| `beeking` `beeking_down` | 84x88 | Bee king with crown and beard. Down: lies on its back, crossed eyes, no wounds |
| `bgbee1` `bgbee2` | 40x34 | Friendly worker bee with a honey pot |

World (`src/art/world.ts`):

| Keys | Size | Notes |
|---|---|---|
| `tile_<place>_top` `tile_<place>_in` | 64x64 | Seamless left and right. Places: hive, forest, cave, moon |
| `thin_<place>` | 64x24 | Thin platform, seamless left and right |
| `bg_<place>_far` `bg_<place>_near` | 1280x768 | Background, seamless left and right. `far` is opaque, `near` is transparent above its shapes. Quiet colors, so that the characters stand out. Caves are dark blue and purple but well readable |
| `flower_full_<place>` `flower_empty_<place>` | 64x64 | Flower head, centre in the middle, for forest, cave (glows), moon (silver) |
| `stem` | 16x64 | Seamless up and down |
| `box` | 64x64 | Wooden beekeeper box |
| `door` `gate` `bossdoor` | 64x64 | Seamless up and down. Honeycomb door, wooden gate, dark door with a bear paw |
| `button_up` `button_down` `lever_off` `lever_on` `bell` `spikes` | 64x64 | Stand on the bottom edge |
| `platform` | 64x28 | Seamless left and right |
| `checkpoint_off` `checkpoint_on` | 64x96 | Small honey lamp on a pole |
| `exit_closed` `exit_open` | 128x144 | Round hive door |
| `log` | 72x36 | |
| `blob` `honeyblob` | 32x32 | Black blob, honey blob |
| `honeypuddle` | 110x26 | |
| `drop` `spark` `zzz` `dust` `warn` | 16x16, 24x24, 40x40, 32x32, 40x48 | Red drop, yellow spark, snoring letters drawn as shapes, dust cloud, exclamation mark |
| `ui_heart_full` `ui_heart_half` `ui_heart_empty` `ui_honey` `ui_flower` `ui_bear` `ui_fly` `ui_jump` `ui_sting` `ui_shoot` `ui_sticky` `ui_pause` `ui_gear` `ui_lock` `ui_rotate` `ui_star` | 64x64 | Symbols for the HTML layer, readable at 32 pixels |
| `logo_bee` | 360x320 | The hero bee for the title page, with wings and stinger |
| `icon` | 512x512 | Home Screen icon: bee face on honey yellow, opaque, no round corners |
| `story_rocket` `story_moon` `story_hive` `story_pot_empty` | 220x260, 420x420, 420x420, 160x150 | For the story scenes |

## Contract: audio (`src/audio/index.ts`)

```ts
export type Sfx = 'jump'|'buzz'|'sting'|'shoot'|'collect'|'hurt'|'stomp'|'crouch'|'splat'|'lick'|'enemyDown'|'siren'|'snore'|'quake'|'warn'|'screech'|'blob'|'bossHit'|'bossDown'|'summon'|'door'|'button'|'lever'|'bell'|'checkpoint'|'exitOpen'|'win'|'lose'|'tap'|'empty'|'dash';
export type Track = 'title'|'hive'|'forest'|'cave'|'moon'|'boss'|'king'|'ending';
export interface Audio {
  unlock(): void;                       // call on a tap; also sets navigator.audioSession.type = 'playback'
  sfx(name: Sfx): void;
  music(track: Track | null): void;     // cross-fades, keeps playing if the track is the same
  voice(lineId: string): number;        // plays the line, lowers the music, returns the length in ms (0 if off)
  stopVoice(): void;
  setMusic(on: boolean): void;
  setSound(on: boolean): void;          // effects and voices
  pause(): void;                        // game paused or page hidden
  resume(): void;
}
export const audio: Audio;
```

`src/audio/lines.ts` exports `LINES: Record<string, string>`, the text of each voice line. `public/voice/<id>.wav` holds the sound. `tools/make_voices.py` makes the files.

## Contract: HTML layer (`src/ui/index.ts`)

```ts
export interface Controls { x: number; y: number; up: boolean; sting: boolean; sticky: boolean } // x and y from -1 to 1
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
  caption(text: string, ms: number): void;
  banner(text: string): void;                                 // big short text, for example the name of the level
  story(pages: StoryPage[]): Promise<void>;                   // a tap goes on; at most 20 seconds in total
  levelDone(n: number, next: number | null): Promise<'next' | 'map'>;
  releaseControls(): void;
}
export function createUi(root: HTMLElement, store: SaveStore, actions: UiActions): Ui;
```

Test ids for Playwright: `play`, `map-level-<n>`, `map-endless`, `stick`, `btn-up`, `btn-sting`, `btn-sticky`, `btn-pause`, `story`, `done-next`, `done-map`, `settings`, `set-blood`, `set-music`, `set-sound`, `set-captions`, `open-all`, `reset`, `reset-yes`, `mode-normal`, `mode-hard`, `resume`, `restart`, `quit`, `rotate`.

## Contract: levels (`src/levels/`)

Types are in `src/core/types.ts`, and the legend and the rules for a chunk are in `src/core/level.ts` (`LEGEND`, `checkChunk`). `src/levels/index.ts` exports `LEVELS: LevelDef[]` (9 levels), `BOSS_ROOMS: Chunk[]`, `ENDLESS_PIECES: Chunk[]`, `ENDLESS_START: Chunk`.

Reach of the bee without flying (caves), from the numbers in `tuning.ts`: a jump is 2 tiles high and crosses a gap of 3 tiles safely, or 4 tiles with floating. Design for 1 to 2 tiles up and gaps of 2 to 3 tiles.

## Milestones

| No. | Content | Proof |
|---|---|---|
| 1 | Engine, bee, touch controls, flowers, bear, sticky honey, box, vertical platform, sound, blob darkness | Unit tests, screenshot, touch test |
| 2 | Levels 1 to 4, siren scene, giant bear | Robot finishes levels 1 to 4 |
| 3 | Levels 5 to 7, giant bear-bat | Robot finishes levels 5 to 7 |
| 4 | Levels 8 and 9, moon bear, Bear King, ending | Robot finishes levels 8 and 9 |
| 5 | Endless mode, voices, music, settings, offline | Offline test, endless test |
| 6 | Review, fixes, Cloudflare guide | All checks of the goal pass |

Commit after each milestone. Do not push.
