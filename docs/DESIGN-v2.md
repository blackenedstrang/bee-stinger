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

## Technology

Three.js 0.188 draws the game. All models are made in code from simple shapes. `src/sim` holds the rules and imports nothing from Three.js or the page, so tests play whole levels in Node. `src/view` draws the state of the rules and never changes it. `src/ui` is the HTML layer.

Limits for the iPad Air 3: 60 pictures a second, at most 150 draw calls and 200,000 triangles, at most 1.5 device pixels for each point.
