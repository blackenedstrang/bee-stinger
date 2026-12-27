# Bee Stinger

A platform game for the iPad. You are a small bee. You collect honey from flowers, fight bears and bear-bats, and beat the Bear King. The game was designed in an interview, and [docs/SPEC.md](docs/SPEC.md) holds the result.

The game has nine levels in four places (hive, forest, cave, Bear Moon), four bosses, and an endless mode. It runs in the browser, needs no server, and works without the internet after the first visit.

## Controls

| Touch | Keyboard | Action |
|---|---|---|
| Left thumb on the stick | Arrow keys or A and D | Move |
| Button with wings | Space, W, or arrow up | Fly up. In caves: jump, and hold to float |
| Button with the stinger | J or X | Sting. In a boss fight: shoot a stinger for 5 honey |
| Button with honey | K or C | Throw sticky honey that holds a bear for 5 seconds |

## Work on the game

You need Node 26.

```sh
npm ci
npm run dev       # play while you work
npm test          # unit tests and map tests
npm run build     # type check and build into dist/
npm run preview   # serve dist/ on http://localhost:4173
npm run e2e       # browser tests with touch events (needs Microsoft Edge)
npm run e2e:whole # a robot plays the whole story, about 20 minutes
```

The Safari-engine test needs one extra download: `npx playwright install webkit`.

| Folder | Content |
|---|---|
| `src/core` | Rules, map format, saved progress, endless mode. No Phaser here, so the unit tests can load it |
| `src/levels` | The maps, drawn with letters. `src/core/level.ts` explains each letter |
| `src/game` | The bee, enemies, bosses, boxes, doors, camera (Phaser) |
| `src/art` | All pictures, as SVG text in code |
| `src/audio` | Sound effects and music, made by code at run time |
| `src/ui` | Menus, touch controls, story pages (HTML and CSS) |
| `src/audio/buzz.ts` | The buzz language of the bees. The game computes the sound, so there are no voice files |
| `versions` | Finished versions of the game. Each one stays online under its own address, for example `/v1.0/` |
| `e2e` | Browser tests and the robot |

[docs/DEPLOY.md](docs/DEPLOY.md) explains how to put the game on Cloudflare Workers and on an iPad. [docs/CREDITS.md](docs/CREDITS.md) lists the software and the voice that the game uses.
