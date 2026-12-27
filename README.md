# Bee Stinger

A 3D game for the iPad. You are the bee, and you see what the bee sees. You collect honey from giant flowers, sting bears and bear-bats, throw boxes, and beat ten bosses. After each level you fly home to the beehive. [docs/DESIGN-v2.md](docs/DESIGN-v2.md) describes version 2, and [docs/SPEC.md](docs/SPEC.md) holds the first design from the interview with the designer.

The game has ten levels in ten worlds and an endless mode. It runs in the browser, needs no server, and works without the internet after the first visit. Older versions stay online, for example at `/v1.0/`.

## Controls

| Touch | Keyboard and mouse | Action |
|---|---|---|
| Left thumb on the stick | W, A, S, D | Move |
| Drag on the right side | Drag with the mouse, or arrow left and right | Look around. In the open air, the bee flies the way it looks |
| Large button with the stinger | J or a click | Sting a near enemy, shoot a stinger at a far one |
| Button with wings | Space | Fly up. In caves: jump, and hold to fall slowly |
| Button with honey | K | Throw sticky honey that holds a bear for 5 seconds |
| Button with the box, only near a box | E | Pick up a box, and throw it |

## Work on the game

You need Node 26.

```sh
npm ci
npm run dev       # play while you work
npm test          # unit tests, and a robot that plays all levels without pictures
npm run build     # type check and build into dist/
npm run preview   # serve dist/ on http://localhost:4173
npm run e2e       # browser tests with touch events (needs Microsoft Edge)
npm run e2e:whole # a robot plays all levels in the browser
```

The Safari-engine test needs one extra download: `npx playwright install webkit`.

| Folder | Content |
|---|---|
| `src/sim` | The rules: bee, bears, bosses, levels. It imports no 3D library, so the unit tests can play whole levels. `types.ts` describes the parts, and `tuning.ts` holds the numbers |
| `src/view` | The 3D pictures, made in code with Three.js. It reads the rules and never changes them |
| `src/ui` | Menus, touch controls, story pages (HTML and CSS) |
| `src/art` | The flat pictures of the menus, as SVG text in code |
| `src/audio` | Sound effects, music, and the buzz language of the bees, computed at run time |
| `src/core` | Saved progress |
| `versions` | Finished versions of the game. Each one stays online under its own address |
| `e2e` | Browser tests |

[docs/DEPLOY.md](docs/DEPLOY.md) explains how to put the game on Cloudflare Workers and on an iPad, and how to start a new version. [docs/CREDITS.md](docs/CREDITS.md) lists the software that the game uses.
