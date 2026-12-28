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

## Version 2.3: items, honey shapes, hats, and a statue

**Items.** They float over the way and turn slowly. The bee takes one when it touches it. A friend bee explains each item one time, in the first level that has it. `src/sim/items.ts` holds the places by hand, and a level never needs an item.

| Item | What it does |
|---|---|
| Honey shield | Stops the next hit |
| Golden honey pot | Fills the honey |
| Heart flower | Gives one heart back. It waits while the bee has all hearts |
| Super stinger | For 10 seconds, a sting goes on to several bears and costs no honey |
| Magnet pollen | For 10 seconds, the honey of near flowers flies to the bee |
| Bee whistle | Two friends come and sting the nearest bears. Each friend stings a boss only one time |
| Bubble | Carries the bee up slowly, also in a cave. A look down sinks. A hit pops it |
| Key and chest | One of each is hidden in each level. The chest holds the hat of the level |

An endless round has three items and no chest. Items give no points, so the score check of the server stays the same.

**Honey shapes.** A long press on the Honey button (0.35 seconds) opens a wheel around the thumb, and the game slows down to a quarter. The player slides to a picture, sees a light of the shape in front of the bee, and lets go. The light is red if the shape does not fit there. A press shorter than half a second that chose nothing still throws honey, and a later one that ends in the middle makes nothing. On a PC the held right mouse button opens the same wheel. The mouse moves over the pictures, or the keys 1, 2, and 3 choose, and the view stands still. The wall stops bears and rocks. It stands 4.4 meters away, or nearer if an enemy is already near, so it is always between the two. While the bee is near, the wall is clear like yellow glass, so the player sees who waits behind it. From the side it stays solid. The bee itself can always go through its own honey, so no shape can lock it in. The step is a stair in a cave and a bridge over a pit. Bears run to the honey bear and lick it. Three shapes can stand at the same time. Before a shape melts, it gets lower, blinks, and drips for 4 seconds. No shape fits in a door, behind a closed door, or on a lever, a mushroom, or a plate. The rules are in `src/sim/sculpt.ts`.

**Hats.** There are ten hats. The player wears them at the mirror in the beehive, or with the hat button on the Levels page. The hat is on the own bee in the views from outside, on the bee in the mirror, and on the drawn bee of the pause page and the page after a level. After the last level the bee has a crown. A hat takes its place, and the choice "My crown" brings it back. Friend bees wear hats that the player has already found. The hats are part of the progress online. Two devices put their hats together, and the chosen hat comes from the side that changed last. Version 2.1 does not know hats: the device keeps them in a place of their own, and the server keeps the hats that it has when an old version sends its progress. "Delete progress" also deletes the hats.

**From outside.** In the views from behind and from the side, the shield is a ball of golden cells around the bee, the bubble is a soap bubble, the super stinger burns, and the magnet flies around the bee. In the eyes view, light at the edge of the screen shows the first three. The wheel, the mirror, and the table work in all three views. In the view from the side, a shape goes to where the bee looks. The rooms of the mirror and the statue have their own cameras, so they never get the small holes of `src/view/see.ts`.

**Statue.** At the small table in the beehive, the player builds with honey blocks in 7 x 7 x 7 places and six colors. A tap puts a block, or takes one away with the eraser. A finger that slides turns the statue. The statue stays only on the device, as a text of 343 letters.

**Buttons.** Each button is a thing of the game and moves: the stinger jabs, the wings beat, the pot shows how much honey is left, and the paw closes. A press makes the button flat at once and throws small drops. The buttons only change `transform` and `opacity`, and they stand still if the iPad asks for less motion.

## Version 2.4: stronger bears, a first level in the beehive, and an open world

**What the designer asked for.** The game should be harder, because the bears got tired and were easy to sting. The player did not find out how to build with honey. After a level the next one should start, without the way through the beehive. The first level should be the one in the beehive. And the endless mode should be an open world with different things, a little like Pokemon, but without missions: all animals become friends, and only the bears and bear-bats that steal honey are enemies.

**Stronger enemies.** One sting from far away used to stop a bear before it came near. Now a far sting makes a standing bear furious, and it runs faster. A second sting, a sting from near, or a sting into a bear that sticks in honey stops it. Bears run in curves, hop two times in a row (three times on Hard), and rest for about half a second. There are more of them. A boss with half of its lives or less makes two attacks before it gets tired. The numbers are in `src/sim/tuning.ts`.

**Build button.** The button with the honey bricks opens the wheel of shapes, and the wheel stays open for 7 seconds. A tap on a picture builds the shape, and a tap next to the pictures closes the wheel. The long press on the Honey button still works.

**The way through the story.** The first level is The Beehive: baby bear-bats, no honey, and an open exit. In the code it has the number 11, so the saves, the hats, the server, and the older versions keep their numbers. `placeOf` in `src/core/save.ts` gives the number that the player sees. After each level the page with the stars shows the button "Next level", and after 6 seconds the next level starts by itself. "Fly home" leads to the beehive.

**Open world.** It opens after the last level, like the endless mode before it. The rules are in `src/sim/wild.ts`.

| Thing | What it does |
|---|---|
| Lands | Six wide lands: flowers, jungle, snow, autumn, night, moon. A gate leads to the next land, and another one back. A land always looks the same. After the sixth one they come again with other places |
| Animals | Ten in each land, of eight kinds, and each one has a name. The bee stays near an animal for 1.5 seconds, or throws honey to it, and it is a friend. Bunnies, deer, and birds run away from a fast bee. A sting never hurts an animal |
| Friends | The newest five come along, find honey, and jump at thieves. The others stay in their land. The friends stay only on this device |
| Thieves | A bear or a bear-bat that hits the bee takes 15 honey and runs away. A sting brings it back. New thieves come after some time |
| Lanterns | They fill the hearts. A bee without hearts wakes up at the last one |

The list of the best bees now shows the points of the open world. One visit to a land counts at most 600 points, so the rules of the server did not change. The best scores of the endless mode stay in the list.
