# Bee Stinger: design spec

Status: approved by the parent on 2026-12-27.

A child designed this game in a spoken interview, and he is its only planned player. This document records his decisions and fills the gaps with proposals.

How to read it:

- Plain text records what the designer decided.
- Text marked **[P]** is a proposal that fills a gap. The builder can tune it, but the designer or the parent can overrule it.
- Every number marked [P] is a starting value for playtesting.
- Text marked **[A]** is a proposal that the designer heard in the interview and accepted, or did not object to. Treat it as his decision unless he changes it.
- The non-goals in section 1 and all of sections 10 to 14 are proposals too, except that the game runs on an iPad from free static hosting, which the parent asked for.

## 1. Intent

The designer wants to be a bee that saves its hive. The bee collects honey, fights bears, beats bosses, and becomes the new king. He describes it as "a platformer game with bears" that is "kind of similar" to a Red Ball game but "not exactly like that".

The parent wants a web page on free static hosting. The child opens the link on an iPad and plays.

### Goals

- The child can play the full story from the first level to the ending on an iPad.
- After the story, the child can keep playing for as long as he likes.
- The game feels like his idea. His monsters, his Bear Moon, and his story are all in it.
- Hosting costs nothing, and the game needs no server.

### Non-goals for the first version

- Play with two or more people, or between two iPads.
- Accounts, online scores, ads, purchases, or analytics.
- A level editor.
- An App Store version.
- A layout for phones.

### Anti-goals

If one of these is true, the game fails, even when it works technically:

- The game is boring. The designer said that games marked "10 plus" are often "really boring" for him.
- There is nobody to fight. The designer rejected sneaking past the first bear because "you couldn't actually play the game".
- The bees sound like a plain computer voice.
- **[P]** The player gets stuck because he has no honey left.
- There is a lot of blood.
- **[P]** The player loses a life to something that he could not see coming.

## 2. Story

1. The hive runs out of honey. The bee fights past baby bear-bats and leaves home.
2. In the forest a bear sleeps, and everything is quiet. The bee passes quietly, but the bear wakes up and starts a siren. The siren brings all the bears.
3. The bee travels through the forests and beats a giant bear.
4. The bee travels through the caves and beats a giant bear-bat.
5. The bee goes to Bear Moon and beats all the bears there. Only one bear is left: the Bear King. He gets away. **[P]** A short scene shows him leaving for the beehive.
6. The bee comes home. The Bear King kills the bee king.
7. The bee beats the Bear King. The bee becomes the new king and the hero.
8. The player can then play forever.

**[P]** Each story scene is short, 20 seconds at most, and a tap skips it.

## 3. The bee

### Lives

- The bee has 3 lives. The screen shows them as 3 hearts, and a heart can be half empty.
- When all hearts are gone, the bee starts again at the last checkpoint and loses a small amount of honey.
- **[P]** The bee restarts with 3 full hearts and loses 10% of the honey that it holds.
- **[P]** After a hit, the bee blinks and cannot be hurt for 1.5 seconds.
- **[P]** Each checkpoint fills the hearts the first time that the bee reaches it.
- **[P]** After a restart at a checkpoint, empty flowers, the flower count, beaten enemies, open doors, and solved puzzles stay as they were. Only the hearts, unsolved boxes, and the current boss fight start again. Beaten enemies therefore never count twice, and a lost life is not a way to get more honey.

### Movement

| Where | How the bee moves |
|---|---|
| Forest, Bear Moon | The bee walks, jumps, lands on flowers, and flies. A border in the sky stops it from flying higher. |
| Caves | The bee cannot fly. It walks and jumps. If the player holds the jump button, the bee flaps and floats for a short moment. |
| Beehive (first and last level) | **[P]** The bee flies, and the roof of the hive is the border. |

- **[P]** Flying: hold the Up button to rise, and release it to sink slowly. Flying has no time limit.
- **[P]** Floating in caves lasts 0.7 seconds for each jump.
- **[P]** The border is visible, for example as a line of soft clouds. The bee bumps into it gently, and it does no damage.

**[P]** The bee can be safe from normal bears high up, because bears are heavy. This is intended. Everything that the player needs is low down: flowers, buttons, levers, and bears to sting. The player rests high and takes a risk with each dive.

### Stinging

- The bee stings normal enemies up close. One sting beats any normal enemy.
- In a boss fight the bee takes off its stinger and shoots stings at the boss. Each hit takes 1 life from the boss.
- **[P]** The same button does both. When the boss fight starts, the button changes to shooting, and its picture changes too.
- **[P]** Shots and sticky honey fly forward and turn a little toward the nearest enemy in front of the bee, by 30 degrees at most. The player must still face the enemy and be at about the right height.
- **[P]** A shot also beats a helper that it hits.
- **[P]** If the bee has no honey in a boss fight, the button does a close sting. This works on helpers but not on the boss.

## 4. Honey

Bees make honey out of nectar in real life. In this game the bee collects honey directly from flowers, as the designer described it.

- Honey makes the stings that the bee shoots at bosses. More honey means more shots.
- The bee can throw honey at a bear. The bear sticks to the floor for 5 seconds, licks the honey off, and walks again.
- A bear that stomps on the bee takes some of its honey.
- The bee cannot use honey in the first beehive level, because the hive ran out of it.

The numbers below are all **[P]**:

| Rule | Value |
|---|---|
| Most honey that the bee can hold | 100 |
| One flower gives | 5 |
| One shot at a boss costs | 5 |
| One sticky honey throw costs | 10 |
| One bear stomp takes | 10 |
| Sticky honey holds a boss for | 2 seconds **[A]**, and then it does not work on that boss for 6 seconds |
| Sticky honey on the giant bear-bat | It falls to the floor for its 2 seconds, so this is the best moment to shoot it |
| Sticky honey on a grown-up bear-bat | It falls to the floor and sticks there for 5 seconds |

- **[P]** To collect honey, the bee touches or lands on a flower. The flower then looks empty. This also works when the bee already holds 100 honey, and the flower still counts for the exit.
- **[P]** Honey carries over from one level to the next.
- **[P]** Caves have glowing flowers, and Bear Moon has silver flowers. They work like forest flowers.
- **[A]** Every boss room has flowers, so the player can always make more stings. The last fight has more of them, because the Bear King has 10 lives. **[P]** These flowers fill again after 8 seconds.

### Leaving a level

**[A]** The bee must collect enough honey in a level before the exit opens. This rule stops a player from flying over a whole level.

**[P]** The game counts the flowers that the bee visited in this level, not the honey that it holds. Spent honey, stolen honey, or a full honey store therefore never blocks the exit. Start with 50% of the flowers in the level, and show the count on the screen, for example "12 of 20".

**[P]** Some levels have a different rule:

- Level 1 has no honey, so its exit is always open.
- In levels 4 and 7, the flower count opens the door of the boss room. The win over the boss ends the level. Flowers in the boss room do not count.
- On Bear Moon, the bee must beat every bear to open the door to the moon bear. In the story, all the bears there are beaten.
- In level 9, the Bear King is the only goal.

## 5. Enemies

The bears are grizzly bears.

| Enemy | Where | Stings to beat it | What it does |
|---|---|---|---|
| Baby bear-bat | First beehive level | 1 | It is really small. **[P]** It flies at the bee and bumps it for half a heart. It throws nothing. |
| Bear | Forest, Bear Moon, boss helper | 1 | It stomps on the bee, which costs 1 life and some honey. It is heavy, so it can jump only a tiny bit. |
| Grown-up bear-bat | Caves, boss helper | 1 | It is part bear and part bat, and it flies. It throws black things that stop the bee from seeing for a moment. It can also hurt the bee. |

Details:

- **[P]** A bear crouches for 0.5 seconds before each stomp, so the player can see it coming. Only the stomp hurts. A walking bear pushes the bee but does no damage.
- **[A]** On Bear Moon everything is lighter, so bears there can jump high enough to reach the border. This is an exception to the rule that bears jump only a tiny bit, and it is the only place where the sky is not safe from normal bears.
- **[A]** A black blob only blinds. The screen goes dark for 2 seconds, but a circle around the bee stays visible. The touch of a bear-bat costs 1 life.
- **[P]** A bear-bat screeches before it throws. The blob is slow enough to dodge.

## 6. Bosses

**[A]** The bee fights one boss at the end of each place. Bosses can call helpers, both bears and bear-bats. **[A]** The first boss calls only bears, and later bosses are harder than the ones before.

**[P]** No boss room has a safe place. Flying has no time limit, so without this rule a player with a lot of honey could stay at the border and shoot without risk. Each boss therefore has one attack that reaches the border, with a clear warning before it.

| Boss | Where | Lives | Helpers | Attacks |
|---|---|---|---|---|
| Giant bear | End of the forest | 5 | **[A]** Bears | **[P]** A bigger stomp, a run across the room, and logs that it throws up to the border |
| Giant bear-bat | End of the caves | 5 | **[P]** Bear-bats | **[P]** Three blobs at once, and a dive at the bee |
| **[P]** Moon bear | End of Bear Moon | 5 | **[P]** Bears and bear-bats | **[P]** Very high jumps that reach the border |
| Bear King | Last level | 10 | **[P]** Bear-bats only, because in the story he is the last bear | He jumps high and lands, and the earth quakes. The quake costs half a life. **[P]** His jump reaches the roof, and his touch costs 1 life. The bee must therefore be in the air and to the side of him when he lands. |

- **[A]** The Bear King wears a crown.
- **[A]** The quake hurts the bee only when it is on the ground. The player sees the jump and flies up in time.
- **[A]** A boss has only 2 or 3 helpers at one time. **[P]** The Bear King can have 3, and the other bosses 2.
- **[P]** A stomp or a touch from a boss costs 1 life.
- **[P]** A bar at the top of the screen shows the lives of the boss.
- **[P]** There is a checkpoint at the door of each boss room. If the bee loses all hearts, the boss starts again with full lives.

## 7. Levels

**[A]** The story has 9 levels. **[P]** Levels 1 to 8 take about 3 to 5 minutes each for a player who knows the controls. The columns "What is new" and "End" are **[P]**, except the parts that come from the story.

| No. | Level | What is new | End |
|---|---|---|---|
| 1 | Beehive | Move, fly, and sting. Baby bear-bats. No honey. | The way out of the hive |
| 2 | Forest 1 | The sleeping bear and the siren. Flowers, bears, and sticky honey. | Exit |
| 3 | Forest 2 | Buttons, honeycomb doors, and boxes. | Exit |
| 4 | Forest 3 | Moving platforms and spikes. | Giant bear |
| 5 | Cave 1 | No flying. Jump and float. Grown-up bear-bats. | Exit |
| 6 | Cave 2 | Levers, together with buttons and boxes in the dark. | Exit |
| 7 | Cave 3 | All cave ideas together. | Giant bear-bat |
| 8 | Bear Moon | Everything is lighter, and bears jump high. | Moon bear, and then the Bear King gets away |
| 9 | Beehive again | A walk of about 1 minute through the damaged hive, with no enemies. Then the Bear King kills the king, and the fight starts. | Bear King, and then the ending |

### The start of Forest 1

The designer described this scene himself. The forest is quiet, and a bear sleeps. The bee moves past quietly. The bear always wakes up, starts a siren, and the bears come. The player cannot avoid it.

**[P]** The scene has these steps:

1. No other bear is awake in the level. The player hears only snoring.
2. If the bee reaches a fixed point close to him or stings him, the bear wakes up. That first sting does not beat him, because he must always start the siren.
3. The siren sounds, and the way forward and back closes.
4. Five bears come, two at most at one time, from both sides. The sleeping bear also fights now.
5. After the bee beats all of them, the way opens. A checkpoint is directly behind it, so the scene plays only once in each run of the level.

### Mechanisms

The designer wants "different mechanisms" that are "a bit like" the ones in his Red Ball game. The list is **[P]**. It comes from general knowledge of such games, not from a study of the game that he plays:

- Buttons that open a door when the bee or a box is on them.
- Levers that start or stop something.
- Platforms that move up and down or from side to side.
- Boxes that the bee can push.
- Spikes that cost 1 life.

**[P]** They have a bee look, for example honeycomb doors and wooden beekeeper boxes. Each box puzzle has a bell beside it. If the bee touches the bell, the boxes go back to their start positions, so a puzzle can never break. Do not copy pictures, sounds, or levels from a Red Ball game.

### After the ending

- The player can play forever, in a platformer with bears and without the story.
- **[P]** The game builds this mode from prepared level pieces in a random order: forest, cave, and moon. It gets slowly harder, up to a limit.
- **[P]** Each piece has a gate at its end. After the bee beats the bears or bear-bats in the piece, the gate opens. One of the four bosses waits after every 10 pieces.
- **[P]** The checkpoint rule is the same as in the story, so this mode never ends by itself. The score is the number of enemies that the player beat since he last lost all hearts. The game saves the score each time it is a new record.
- **[P]** The bee wears its crown in this mode. The player can also play each finished story level again from the level map.

### Difficulty

The designer asked that the difficulty does not depend on his age, because games for his age often bore him.

- **[P]** The game has two modes: Normal and Hard. The player picks one at the start and can change it on the level map.
- **[P]** Normal is already a real challenge. Level 1 is gentle because it teaches the controls, and each later level is harder than the one before it.
- **[P]** Hard has more enemies, shorter warnings before attacks, faster bosses, and fewer checkpoints. Lives and stings stay the same, because the designer chose those numbers.
- Do not set the difficulty from an age label. Let the designer play each part, ask him if it is boring or unfair, and change the numbers.

## 8. Bees that talk

- Other bees fly in the background and carry honey.
- They sometimes talk to the player. The player hears a voice, not only text.
- The voice is a bee voice. It is not a plain computer voice, and the designer does not want to record it.
- **[P]** Background bees are part of the picture. The player cannot touch them, and bears do not attack them.
- **[A]** Make the voices while you build the game. Generate each line with a speech program, make the voice higher and faster, add a light buzz, and save it as a sound file. The voices then sound the same on every device. Do not use the speech function of the browser, because it gives the plain computer voice.
- **[P]** Use a speech program whose license allows this use.
- **[P]** The voices speak English, because the designer spoke English in the interview. A short caption shows the same words.
- **[P]** The first version has about 20 lines. Bees explain the controls, tell the story, warn about bears, and make jokes.

Sample lines **[P]**:

- "The honey is all gone! Can you find some more?"
- "Shhh. Do not wake the bear."
- "You can't fly in here. Jump!"
- "He is stuck! Go, go, go!"

## 9. Look and sound

The interview did not cover the look, so this whole section is **[P]**, except the blood.

- The player sees the world from the side. The camera follows the bee.
- The style is a bright cartoon with thick outlines and round shapes. Each place has its own colors: gold for the hive, green for the forest, dark blue and purple for the caves, and silver for Bear Moon.
- Bear-bats look funny and a little scary.
- A stuck bear visibly licks the honey off its feet.
- There is a bit of blood, but not too much. **[P]** A few small red cartoon drops appear and are gone after 1 second. There are no wounds, and nothing stays on the floor.
- **[P]** The death of the bee king is short and cartoon-like, and it uses the same rule for blood.
- Each place has its own music. There are sounds for the buzz, the sting, the stomp, the siren, the quake, and the honey.
- All pictures and sounds are original or have a license that allows this use. Keep a list of their sources in the project.

### Settings for grown-ups

**[P]** The settings page has these switches: blood on or off, music on or off, sounds and voices on or off, captions on or off. It also has a button that opens all levels, in case the saved progress is lost, and a button that deletes the progress. The delete button asks a second time before it deletes.

## 10. Playing on the iPad

This section is **[P]**, except that the game runs on an iPad from a shared link.

- The player holds the iPad sideways. If it is upright, the game pauses and shows a picture that asks to turn it.
- The left thumb uses a stick to move left and right.
- The right thumb uses three large buttons: Up (fly or jump), Sting, and Sticky honey. The Sticky honey button is hidden in level 1.
- The player can hold one control and tap another at the same time.
- Touches never zoom, scroll, or select the page.
- The game starts with a tap on a Play button, because Safari plays sound only after a touch. On this tap, set `navigator.audioSession.type` to `playback` where it exists. Without it, an iPad in silent mode plays no sound even after the tap.
- Movement and timers use elapsed time, not the number of frames, because an iPad in Low Power Mode can show only 30 frames each second.
- If the player leaves the page, the game pauses. There is also a pause button.
- On a computer, a keyboard does the same things. This is for testing.

### Saving

- The game saves progress on the iPad itself, in the storage of the browser: finished levels, honey, the settings, and the best endless run. It saves at the end of each level, and for each new endless record. If the player closes the page in the middle of a level, he starts that level again.
- Safari deletes the storage of a site after 7 days of Safari use without a visit to that site. A game that is opened from an icon on the Home Screen does not have this problem in practice.
- The Home Screen game and the Safari tab have separate saves. Add the game to the Home Screen before the first real play, and always start it from the icon.
- The game includes a web app manifest and an icon, and it asks the browser for persistent storage.
- The button that opens all levels is the fallback. It does not bring back honey or the endless record.

## 11. Hosting and privacy

- The result is a folder of static files. It works on Cloudflare Pages or on a similar free host, with no server code. Cloudflare now recommends Workers static assets for new sites. Both are free for a site like this one, and both accept files of up to 25 MiB.
- **[P]** All files come from the same site. The game loads nothing from other sites when it runs, so there are no trackers.
- **[P]** The whole game is smaller than 25 MB, and the first level is playable before all other files are loaded.
- Anyone who has the link can open the page. For this reason, do not put the name, age, or photo of the child in the game or in the address. **[P]** Tell search engines not to list the page.
- The game collects no data.

## 12. Approaches

The choice is approach A, Phaser. The table shows the three ways that were compared.

| Approach | Advantages | Costs |
|---|---|---|
| A. Phaser, a free JavaScript library for 2D games (chosen) | Physics, collisions, camera, touch input, and sound are ready. The work goes into levels and bosses. | One library of about 1.5 MB, or about 0.4 MB when it is compressed for the download. |
| B. Plain JavaScript on a canvas, no library | The smallest download, and full control. | The builder writes and debugs physics, camera, and sound. |
| C. A game editor such as Godot with web export | Visual tools for levels. | The standard engine file is about 40 MB before compression, which is more than the 25 MiB file limit of Cloudflare. There are some known problems in Safari, and the editor is necessary for each change. |

Approach A fits best because the game has moving platforms, boxes that the bee pushes, five kinds of fights, and nine levels. These are the parts where a self-written engine causes the most errors.

Rules for approach A:

- Use Phaser 4, and fix one exact version in the project. Version 4 differs from version 3, so do not follow old guides.
- Use Arcade Physics, which is the simpler of the two physics engines in Phaser. It fits only if boxes never tilt and never stack, so this is a rule for all level layouts. In Arcade Physics, a platform that moves up and down needs extra code to carry the bee.

## 13. Left to the builder

- The project structure and the build tool, if any.
- The layout of each level, inside the table in section 7.
- All numbers marked [P]. Keep them together in one configuration file, so that the parent and the child can change them.
- The final lines of the bees.
- The way to draw the pictures.

Build in this order, so that the child can play early and give feedback:

1. One forest test level with the bee, flowers, one bear, the touch controls, sticky honey, a box, a platform that moves up and down, one sound, and the dark screen of the bear-bat blob. Try it on the real iPad, also in silent mode.
2. Levels 1 to 4, with the siren scene and the giant bear.
3. The caves and the giant bear-bat.
4. Bear Moon, the last level, and the ending.
5. The endless mode, the voices, the music, and the polish.

## 14. How to know that it is done

- The child finishes the story on his iPad without help from a grown-up, and he says that it was not boring.
- The game runs smoothly on that iPad, with 60 frames each second as the target when Low Power Mode is off.
- Each enemy, boss, and honey rule in sections 3 to 6 works as written.
- The player can reach zero honey in each boss room and still win.
- A player who arrives with 100 honey cannot beat any boss from one safe place.
- No puzzle can reach a state that blocks the player.
- Progress is still there after the player closes the Home Screen game and opens it again.
- Sound plays in silent mode, and it plays again after the player leaves the game and comes back.
- The browser sends no request to another site.
- With the blood switch off, no blood appears anywhere.

## 15. Open questions

For the parent:

1. Is the small amount of blood acceptable, and is the switch on or off at the start?
2. Which iPad model and iPadOS version does the child use?
3. Do other children play on the same iPad? You spoke about your children, but the designer said that only he will play. If others play too, the game needs a separate save for each child.

For the designer:

1. Is one boss at the end of each place right, or do you want a boss at the end of every level?
2. How do you want the bee, the bears, and the bear-bats to look?
