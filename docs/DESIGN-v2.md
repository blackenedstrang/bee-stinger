# Bee Stinger 2.0: you are the bee

## What the designer asked for

- First person: the player sees what the bee sees, in 3D.
- Different worlds one after the other: a forest, then a cave, then another kind of forest, and so on.
- After each level the bee flies back to the beehive.
- More bosses, and bosses that are not too hard.
- Better drawings and better animations of the bears and the bees.
- More things to do: pick up boxes and throw them, levers, mushrooms that bounce, rings that make the bee fast.
- Faster movement, and no flying up and down for each flower.
- The buttons are close together. The bees speak buzz language.

## The game

The bee lives in a 3D beehive. Each level is a door in the wall of the hive. A level is a course with several zones and a boss at the end. After the boss, the bee flies home, the honey goes into the pots, and the next door opens.

| Level | World | Fly? | Boss | Lives |
|---|---|---|---|---|
| 1 | Flower Meadow | yes | Boulder Bear | 3 |
| 2 | Crystal Cave | no | Crystal Bat | 3 |
| 3 | Night Forest | yes | Siren Bear | 4 |
| 4 | Lava Cave | no | Lava Bear | 4 |
| 5 | Autumn Forest | yes | Leaf Bear | 4 |
| 6 | Mushroom Cave | no | Goo Bat | 4 |
| 7 | Snow Forest | yes | Snow Bear | 5 |
| 8 | Jungle | yes | Jungle Bear | 5 |
| 9 | Bear Moon | yes, low gravity | Moon Bear | 5 |
| 10 | Our Beehive | yes | Bear King | 10 |

After level 10 the endless door opens: mixed zones from all worlds, with a boss at the end of each round.

Rules that stay from the first game: 3 hearts, a normal bear and a baby bear-bat fall after one sting, big bear-bats throw black goo that hides the view for a moment, honey holds a bear on the floor for 5 seconds, no flying in caves, the bee goes back to a checkpoint and loses a little honey.

## Controls

The left thumb holds the stick: forward, back, and to the sides. The right thumb drags anywhere on the right half to look around. Where the bee can fly, it flies the way it looks. The buttons stand together in the right corner: Sting (large), Up (fly up or jump), Honey, and Grab, which shows only near a box and becomes Throw. Sting jumps at a near enemy and shoots a stinger at a far one. The game helps with the aim.

## Three views

The player can change the view at any time: with the round camera button, in the settings, or with the key V. Each view is a full way to play, in the levels and in the beehive.

- **Bee eyes**: the first view of the game, and the one at the first start.
- **Behind**: the camera flies behind the bee and a little above it. The thumbs do the same as in the first view.
- **Side**: the way runs from left to right. The stick speaks about the screen, and `src/view/steer.ts` turns this into the input of the bee. The bee turns to where it goes, or to an enemy that is near, so it aims by itself. In the open air it also goes back to a good height by itself. The right thumb tilts the bee up and down. In the beehive this view looks at the bee at an angle, and the thumb turns the camera.

The rules in `src/sim` know nothing about cameras. `src/view/camera.ts` computes the place of the camera from the course, without Three.js, so a test checks it in all ten courses. The camera never stands in a wall, a tree, a door, or the ground. If something is in the way, it comes nearer to the bee. Plants and single things between the camera and the bee get a hole of small dots (`src/view/see.ts`). The first view uses shaders without this part, because it costs time on an iPad. The game prepares both kinds before a level starts.

The aim mark stands where the next sting goes, in each view. The own bee (`src/view/models/hero.ts`) needs 3 draw calls and less than 7,000 triangles. The save on the device keeps the view. The copy online does not have it, because an iPad and a PC of the same player can need different views.

## Technology

Three.js 0.188 draws the game. All models are made in code from simple shapes. `src/sim` holds the rules and imports nothing from Three.js or the page, so tests play whole levels in Node. `src/view` draws the state of the rules and never changes it. `src/ui` is the HTML layer.

Limits for the iPad Air 3: 60 pictures a second, at most 150 draw calls and 200,000 triangles, at most 1.5 device pixels for each point.

## Version 2.1: a name, and progress online

**The name.** At the first start, after "Play", the player types a name. A button with a dice fills in a funny one. The name makes the player on the server. If the server is away, the game goes on at once and sends the name later. A name is not a key: two players can have the same one. The rules are in `src/online/names.ts`, and the server checks them again.

**Progress.** The storage of the iPad stays the first place for the progress. The game never waits for the server and shows no technical errors. It sends the progress at the start, after each level, after each endless round, on the way home, and a few seconds after a change of the settings. Changes without the internet go out later.

**Two devices.** Only the secret code brings a second device to the same player. Both sides use the rules in `src/online/merge.ts`:

- The higher level and the higher endless score win. If one side has opened all levels, they stay open.
- Honey, difficulty, and settings come from the side that changed last.
- "Delete progress" adds one to a counter. The save with the higher counter wins as a whole, so old progress does not come back from another iPad. A level that another iPad finished in the same time without the internet is lost too.
- When a player types a code, the best progress of both sides stays, with the name and the settings of the player that the code belongs to.

**Stats.** The game counts levels won, bosses beaten, bears stung, and the time played, and it keeps the best endless scores and the highest round. Each device counts only its own play and always sends its whole count. The server keeps one row for each device and adds the rows up. So a call that comes two times does not count two times. "Delete progress" also clears the stats on all devices. Play before version 2.1 is not in the stats.

**Delete.** "Delete progress" keeps the name, the code, and the place in the list. "Delete my online data" removes everything from the server, and the progress on the iPad stays. Other iPads with the same code then stop saving online, so that they do not send the data again.

**Best bees.** There is one list for Normal and one for Hard, each with the best 20 and the own place. A player has one row for each list. The server accepts only scores that the number of rounds permits. It cannot see if somebody really played, so a person with technical skills can still send a false score below that limit. The owner can delete such a score, see [DEPLOY.md](DEPLOY.md).
