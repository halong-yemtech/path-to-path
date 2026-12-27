# Development notes

For developers working on The Great Wild Race. Installation, controls and commands are in the [README](README.md).

## Status

All six phases of the brief are built and playable: core race, character systems, vehicles and conflict, advanced AI, multiplayer and observing, balance and polish. A later pass compared the finished game with the brief line by line, filled the gaps and connected what existed only on paper. See [What the completion pass changed](#what-the-completion-pass-changed).

### Completed features

- **Modes:** single player with 14 AI racers, online rooms for up to 15 players with AI in the empty places, and observing of local or online races.
- **Map:** a new island from every seed, with 122 locations, about 220 roads, 23 checkpoints, 10 or 11 hidden shortcuts, a five-way first junction and a final climb of 999 steps. Every route crosses two mountains and two rivers on foot.
- **Racers:** 15 characters with 15 attributes, a personal and a team ability, a personality, and their own look and portrait.
- **Systems:** energy, stamina, hunger, hydration, fatigue, morale, balance, experience, 110 items in six rarities, 12 vehicles with wear, faults and their own storage, 36 obstacles with several solutions each plus 15 sudden encounters, 20 building types, 15 world events, weather, day and night.
- **The journey:** 172 roadside encounters with 42 kinds of people, 14 branching stories, 16 skill challenges, hurdles to jump, ten kinds of hiding places, relationships and reputation. See [The journey](#the-journey).
- **Movement:** eight directions with keys, mouse or several fingers, three modes from manual to automatic, choosing a road by its direction, driving with a dashboard, climbing, swimming and footwork in fights, and a prediction that shows the own racer without delay. See [Movement and the panel](#movement-and-the-panel).
- **Adventure director:** reads the situation of every racer and offers what suits it, from a rival's showdown to a risky way back into the race. It never touches the result. See [The adventure director](#the-adventure-director).
- **Social play:** fights over a stake, bandits, alliances, trades, gifts, rides, vehicle swaps, sharing what you know about the road ahead, first aid, shared work on obstacles, memory of who helped or attacked whom, and a reputation that strangers react to.
- **AI:** 12 personalities that use the same commands as a player. They estimate time, energy, risk and reward, and change plans during the race: steady, chasing, protecting a lead or saving strength. The reasons are visible in developer mode.
- **Interface:** leaderboard with energy in percent and a minimap that always show all 15 racers, a map that can follow anybody, full map, live status screens, comparison of up to four racers, race history, results with awards, settings, camera director.
- **Sound:** 426 effects in 974 files for ground, breath, vehicles, weather, places, items, fights and the finish, with distance, direction, eight volumes and captions. See [Sound](#sound).
- **Alex in 3D:** a detailed, animated model with skeleton and expressions, made by a program, for use outside the game. See [Alex in 3D](#alex-in-3d).
- **Developer mode:** simulation speed, pause, step, skip, forced events, map seeds, AI decisions, road graph, collision boundaries, and batches of AI races in the browser.

### Remaining and possible next steps

- Rooms are kept in memory. A server restart ends its races, and several server processes would need a shared store.
- No accounts, saved careers or replays.
- All sounds are synthesized and there is no music. [Sounds that would gain from recordings](#sounds-that-would-gain-from-recordings) lists where real recordings would help most.
- The layout works down to about 900 × 600. Everything can be steered by touch, but phones are not supported: the panels cover most of the island there.
- Gamepads are not supported. `Input` in `src/client/input.ts` adds up whatever is held, so a stick would be one more source.
- The detailed model of Alex exists only as a file. The race draws all 15 racers in its own small style, and the other 14 have no such model.
- All text is English and lives in the data files. There is no translation layer.
- AI racers still travel in loose packs. About three quarters of them pick the same of two or three equal roads later in the race, because the shortest line between the summit and the city is the same for everybody. It keeps rivals and helpers within reach, but the outer roads see less traffic.
- AI racers rarely visit the combat school, because training for fights hardly ever pays off in time.

### What the completion pass changed

| Found | Now |
| --- | --- |
| The **Fight** button and the Y key handed over the stake, and **Refuse** started the fight | Y and **Fight** fight, N and **Give it up** hand over the stake. People get 10 seconds to answer instead of 6 |
| 14 of 15 AI racers took Route C, because it was simply the shortest way | The road network is balanced (see below). All five routes are used, and their average finishing times lie within about a minute of each other |
| Nothing guaranteed the shortcuts the brief promises for the forest and the canyon | Both hide one on every island, and it is easier to spot than others |
| Vehicle storage was a number without a function | A boot that can be loaded and unloaded, takes what the pack cannot hold, and stays with an abandoned vehicle |
| No fishing or gathering on the river route | A fishing jetty before every river |
| Failing an obstacle never forced a recovery and never damaged worn equipment | Both can happen |
| Vehicles could not be exchanged, and knowledge could not be shared | **Swap vehicles** and **Share findings** in the cooperation menu |
| Several building services were never worth their time | Times and gains reworked, and the AI values them by what they save |
| AI racers switched their sprint on and off about 300 times per race | About 40 times, with a clear start and stop |
| Items that were never upgraded showed "+1", and repair kits, fuel and vehicle parts had no button in the pack | Correct levels, and **Fit** or **Use** when you are in a vehicle |
| Observers and players on autopilot could not see what a fight was about | The fight card is shown to them without buttons |
| Hand-made network messages could turn money into `NaN` | Every number and index in a command is checked |
| A skateboard won in a fight on sand held an AI racer there for the rest of the race (1 of 1,000 races) | Nobody can win, swap for or get into a vehicle that cannot move on that road, and anyone who still ends up in one gets out |
| A player's racer always followed the road by itself | Still the default. **Settings** can switch it off |
| No lock file, so an install could pick untested versions | `package-lock.json` with the tested versions |

### What the visual pass changed

The rules were not touched. Everything is still painted in code, without image files.

| Weakness | Now |
| --- | --- |
| Round discs as junctions, roads cut with a ruler, hard seams between surfaces | Roads grow into each other with worn joints and painted compass markers. Verges, ruts, cracks, patches and kerbs vary along the way |
| Flat, blurred ground without height | Painted ground materials per region, hill shading, layered rock faces, snowdrifts, dunes and banks |
| One tree, one grey rock, floating buildings | Several species per region, boulders with moss or snow, yards and paths around every building, a city with real blocks |
| Racers without a skeleton or face | Jointed racers in 16 directions with their own gait for walking, running, sprinting, climbing, swimming, riding, fighting, resting and cheering |
| Boxy vehicles, clip-art effects | Modelled vehicles with wheels, glass and shading, smoke when something is broken. Dust, spray, wakes, tyre tracks, sparks and confetti |
| No common light | One sun in the upper left, long cast shadows, golden hour, night with lamps and headlights, haze per region |
| Leaderboard that cut its text and repeated one number | Place with a change arrow, activity, vehicle, energy, and the gap to the leader |
| Blurred minimap with a knot of dots | Printed map with symbols, scale and compass. Racers close together form a readable pack with a counter |
| Identical dark boxes as panels | One board material with enamel buttons and paper cards, live full-body figures, landscape pictures on the route cards |
| Stiff camera | Smooth follow with a look ahead, zoom by speed, and short cuts between racers |

### What the pass over the start changed

The first minute of a race, from the menu to the road after Five Ways, was recorded as a new player and as a returning one, and measured.

| Found | Now |
| --- | --- |
| The help opened over a race that was already running. Whoever read it was 15th when they closed it | A start screen with three tips. The countdown begins when the player is ready. Online it never asks, because others are waiting |
| The countdown and the first two seconds ran at 2 to 16 frames per second, while the island was still being painted | Offline the clock stands still until the island is painted. Online the server waits for every racer, for 8 seconds at most. See [Performance](#performance) |
| A player who only ran, as the default does, was last from the first second. Nothing said that everybody else sprints | Hints at the moment they help (`Coach` in `ui/Start.tsx`). Each disappears for good once the player has done what it says. The rules are the same as before: somebody who sprints, takes the road marked as fastest and answers obstacles runs between 2nd and 7th place |
| Sprint could not be pressed on the screen during the countdown | It can, like the key |
| All 15 stood in one heap at the line, and the camera looked at an empty road | Numbered places over the whole width, drawn in three rows. Everybody still races from the line itself. The camera shows the whole field first, then the player, who is never covered by a message |
| Signs at Five Ways were half covered by the leaderboard and the route cards | They keep to the free part of the screen (`freeScreen()` in `WorldScene.ts`) and shrink when there is little room |
| Between 861 and 1240 pixels the five route cards took two rows and hid the racer, because a later rule in the style sheet won | One row |
| On tablets the Jump button lay on the fifth route card | It moves up while a card is open |
| 19 of 20 players met a danger within the first minute, often while choosing their first road | Dangers begin 40 to 72 seconds after the start, for AI racers too. About half of the players still meet one within the first minute |
| Three racers passing at once made three messages with the same place | One message per direction |
| A message named up to 14 helpers | Two names and the number of the others |

## The journey

Everything that happens between two junctions: things to find, things to jump over, people to meet and what comes of it. The rules are in `src/shared/sim/journey`, the content is in `src/shared/data`.

| Part | Rules | Content |
| --- | --- | --- |
| Finds, hiding places, hurdles | `spawn.ts`, `move.ts` | `items.ts`, `roadside.ts` |
| Item effects, limits | `items.ts`, `enhance.ts` | `items.ts` |
| Skill challenges, sudden dangers | `challenge.ts` | `challenges.ts` |
| Conversations and their results | `encounters.ts`, `rewards.ts` | `encounters/*.ts`, `npcs.ts` |
| Relationships, reputation, stories | `relations.ts`, `stories.ts` | `stories.ts` |
| Who is offered what, and when | `situation.ts`, `director.ts` | `moments.ts`, `encounters/moments.ts`, `circumstances.ts`, `friends.ts` |
| The story told at the end | `chronicle.ts` | |
| Decisions of the AI | `decide.ts` | `tags` in every choice |
| What the interface sees | `view.ts` | |

**Pacing.** Every racer has their own timers in `director.ts`: somebody new about every 45 to 90 seconds, sooner when a clear situation has been waiting, a stop with a big story every three to five minutes, a sudden danger every 48 to 95 seconds, and a quiet spell of 16 to 28 seconds after each conversation. During a quiet spell nobody calls out, but a player can still stop for somebody with E. Island-wide events keep two to four minutes apart.

**Nothing blocks.** A conversation takes race time and everybody else keeps running. People can be ignored, except in the few sudden dangers. Those count down, and when the time is up the way out marked `pass` happens by itself. The AI, and players who chose **Decisions only**, get a challenge result that follows from their attributes.

**Boosts do not pile up.** Items carry a `boost` group, and only one of each group works at a time. All speed effects together stop at 2.2 times the normal speed (`MAX_BOOST`), ability power and length have their own limits in `enhance.ts`, and permanent items work once per racer, or twice in the case of the pack extension.

**Shared world, personal stories.** Finds, chests, obstacles and the state of an encounter belong to the world, and the server decides who was first. Relationships, reputation, stories and delayed consequences belong to one racer. Only changes of the world travel over the network (`sim/worldsync.ts`).

### The adventure director

The director watches all 15 racers for the whole race and puts things on their way that suit their situation. `situation.ts` only looks, `director.ts` decides, and the content is in `data/moments.ts` and three files in `data/encounters`: `moments.ts` for situations, `circumstances.ts` for the weather, the pack and a reputation, and `friends.ts` for people who come back.

**What it reads.** `read()` returns a racer's situation: place, distance to the middle of the field, lead, speed, time at the wheel, who is close by and for how long, the lowest of energy, food, water, rest, spirits and vehicle, money, what is in the pack, the three best and three weakest attributes, kindness, people who owe them something, the rival they keep meeting, excitement and bad luck of the last minutes, and the time since the last decision that mattered. `learn()` remembers which kinds of answers somebody likes to give, and how many people in a row they left standing.

**Moments.** Thirteen situations have encounters of their own. How strongly a situation calls for one is a number from 0 to 1 (`CALL` in `situation.ts`). The strongest call has by far the best chance, but it is never certain. A situation also raises the chance of ordinary encounters that suit it (`lift` and `also`).

| Moment | When | What can happen |
| --- | --- | --- |
| `wheels` | At the wheel for 60 to 140 s or longer | A ramp, a driving course, a rattle under the hood, a delivery |
| `rich` | 230 to 560 coins or more | A collector, an auction, an investment, a dealer in rare things |
| `friends` | Helped people along the way | The very person who was helped comes back with the same face, their own words and the one thing only they can do, or a whole village says thank you |
| `rivals` | Two racers keep meeting or fighting | A showdown, a last word, a scoreboard kept by the island, a common road, or a crate both can reach |
| `together` | Three or more within 50 m for a while | A gate that needs many hands, a stuck bus, a long table, a tug-of-war against eleven bakers, or a contested parachute crate |
| `luck` | Several things went wrong in a row | A suitcase for bad days, a witness, a field of clovers, the lost property office |
| `behind` | Place 9 or lower and well behind the middle | On foot: a goat path, a mine cart, rapids, the roofs of the old town, a hard lesson. In a vehicle: a dry riverbed or a moving goods train |
| `front` | Alone in the lead | First to come through, a record to beat, a prize halfway |
| `worn` | One of the body values or the vehicle is low | A cold spring, a hammock, a painful massage, a ride in a goat cart |
| `sky` | Rain, storm, fog, snow, heat, sand, wind or night | A barn, a mast in a thunderstorm, a voice in the fog, a republic of snow, a night market, a fallen star |
| `gear` | Carries or wears the very thing somebody needs | A rope for a doctor in a well, fuel for a record attempt, a plank for a photographer. There is always a way without it |
| `habit` | Has answered in the same way again and again, or never stops for anybody | Dares for the daring, an unfinished game of chess for the clever, a way to make amends for the rude |
| `calm` | Nothing exciting for a while | A view, stars, or simply nothing |

**Patience.** From 0.5 on a situation counts as clear, and the director remembers since when. The longer it waits, the louder it calls. After 40 seconds the usual pause no longer counts: the next road that has room for a fitting offer will do, as long as the last offer is 40 seconds ago, or longer for somebody who keeps running past people. `sky`, `gear` and `habit` are possible most of the time, so they stay below 0.5 and never push aside somebody who is in trouble.

**Who is remembered.** People come back from 28 points of affection on. For racers who help everybody the mark drops to 14 (`remembered()`), so that every role on the island can return.

**Fair by design.** The director makes offers and nothing else. It never changes speed, energy, chances, prices or places, and it knows nothing about who should win. Somebody far behind is offered a harder way, and a failed attempt costs them more time. The same odds apply to everybody, players and AI alike. `director.test.ts` checks that placing an offer changes nothing about a racer, that the first and the last have exactly the same odds, and that every big prize can also go wrong.

**How well it answers.** In 60 AI races on 60 islands a clear situation got an answer in 46% of cases for `behind`, 71% for `rich`, 81% for `friends`, and between 21 and 44% for the rest. Most of the others pass by themselves within a minute, or come up on climbs, in the water or at an obstacle, where nobody can stand at the roadside. Racers take part in about 14 encounters per race, and the same character in two races shares 15% of them.

**Pace and mixture.** Every encounter belongs to one of six flavours: excitement, exploration, humour, people, competition and peace. What has been missing becomes likelier, and the same flavour hardly ever comes three times in a row. People stand everywhere on the island while dares and dangers are rarer, which `SHARE` evens out. After a wild stretch the director waits. After 125 seconds without a decision it brings the next idea forward. Every race also has its own favourites (`tint()`), between a half and twice the usual chance, so that two races on the same island differ.

**The story of the race.** `chronicle.ts` collects what is worth telling while it happens and puts up to seven stories on the results page: unexpected hero, friendship, rivalry, comeback, discovery, mistake and talk of the island. They are all taken from what really happened.

**Look over its shoulder.** Developer mode shows the calls, the mixture and the latest ideas for the selected racer. Players see one line on the card that says why something happens to them. Online, the director runs on the server only, and its thoughts are not sent to anybody.

To add a moment, add a line to the list in `data/moments.ts`, a function to `CALL`, and one or more encounters with `moment: 'yours'`. For weather, items and habits the condition of the encounter is enough (`when: { weather: ['fog'] }`, `{ tag: 'rope' }`, `{ like: ['risky', 5] }`). The compiler and `director.test.ts` point out what is missing.

### Add an item

1. Add a line to the list in `data/items.ts`: rarity, kind, weight, price, `desc`, and what it does (`effects`, `restore`, `passive`, `tags`). Rarity decides how often it is found.
2. Give it an icon in `art/icons.tsx`. `features.test.ts` fails without one.
3. Only for something that no existing field can express: a new `hook` with its rule in `sim/journey/items.ts`, and a line in `thinkItems()` in `decide.ts`, so that the AI uses it.

### Add an encounter

Add an entry to one of the files in `data/encounters`. Nothing else has to change: players, AI, observers and online races pick it up.

```ts
{ id: 'kite', name: 'The runaway kite', group: 'friendly', npc: 'child', sound: 'talk', regions: ['coast', 'plains'],
  desc: 'A kite hangs in a tree. Its owner looks at you.', say: ['Can you reach that? I cannot reach that.'],
  choices: [
    { id: 'climb', label: 'Climb up', time: [9, 5], check: { attr: 'climbing', diff: 45 }, gain: 'A friend', risk: 'A thin branch', tags: ['kind', 'sport'],
      out: [{ say: 'Up, down, done.', fx: { rel: 30, trait: { kindness: 8 }, xp: 12, later: { in: [200, 420], enc: 'kite_thanks' } } }],
      bad: [{ say: 'The branch was thinner.', fx: { stumble: 3, rel: 8 } }] },
    { id: 'go', label: 'Run on', pass: true, risk: 'A long face', out: [{ say: 'The kite waves.', fx: { rel: -5 } }] }] },
```

- `time` in pairs is for the slowest and the most able racer. `check` tests an attribute, `test` starts a skill challenge, `need` hides nothing but greys the choice out.
- `fx` lists everything a result can do. All fields are explained in `data/journey.ts`.
- `later` brings back a second encounter marked `follow: true`, or lets something happen by itself.
- `tags` tell the AI which personalities like the choice. At least one choice needs `pass: true`, unless the encounter is `sudden`.
- `journey.test.ts` checks every entry: known ids, a way out, 2 to 5 choices, and that every result runs without an error.

## Movement and the panel

One set of rules moves everybody: `src/shared/sim/motion.ts`. The race uses it for players and AI, and the page of a player uses it to show their own racer early. It answers in the next step, and its result does not depend on how long a step is.

| File | What it does |
| --- | --- |
| `src/shared/sim/motion.ts` | On foot, in the water, on a wall, on wheels: speed, turning, braking, drifting, the edge of the road |
| `src/shared/map/crossroads.ts` | Gives every road at a junction one of five directions, and finds the road a held direction means |
| `src/client/input.ts` | Adds up keys, mouse and fingers to one direction |
| `src/client/ui/controls.ts` | What every key and button means in the present situation, the three modes, the stop button |
| `src/client/ui/MovePad.tsx`, `src/client/pad.css` | The panel, the dashboard, and the same panel for the camera of an observer |
| `src/client/session/forecast.ts` | Shows the own racer where the race will have them |

- **The race decides.** A page sends what is held (`{ t: 'move', x, y }`), never a place or a speed. Values that are too large are cut, so a changed page is not faster.
- **Prediction.** Every direction gets a number, and the race reports the last number it has seen. `Forecast` starts from the last report and plays everything held since then through the same rules. When the race comes to another result, the picture glides over to it. Differences of more than 6 metres are cuts.
- **It says nothing when only the race knows.** At closed obstacles, in fights and in conversations the page waits for the race.
- **Numbers.** Legs run at full speed after 0.11 to 0.17 seconds and stand after 0.09 to 0.14, depending on the ground. Sideways gives 72% of the speed, backwards 55%, and a diagonal is never faster than straight on. Beside the road it is 78%.
- **Roads by direction.** With five roads these are A, W+A, W, W+D and D. If a direction could mean two roads equally well, the racer waits. **Settings, Keys** can switch from "Along the road" to "By the screen". The cards then show the keys for that.
- **Nobody runs on by accident.** Leaving the page, another tab, a turned tablet or a window over the panel lets go of everything.

To add an action, add it to `KEY_LIST` in `keys.ts`, give it a case in `useKeys`, and a `Knob` or `Small` in `MovePad.tsx`. Settings and help list it by themselves.

## Sound

The rules of the game know nothing about sound. The client listens to the same `GameStore` that draws the race, so a local race, an online race and a watched race sound alike, and the server sends nothing extra.

| File in `src/client/audio` | What it does |
| --- | --- |
| `index.ts` | The one `sound` object: reads the manifest, waits for the first click, switches between menu and race, sleeps in hidden tabs |
| `engine.ts` | `AudioManager`: volumes, distance, direction, takes, cooldowns, limits, priorities, and room for warnings |
| `output.ts` | `WebOutput`: loads files, reuses audio nodes, echo, underwater, limiter |
| `race.ts` | `RaceSound`: turns the state of a race into sounds |
| `finale.ts` | Times of the winner's scene: when the bell is struck, and when and where each firework bursts |
| `menu.ts`, `interface.ts`, `captions.ts` | The morning behind the menus, all buttons at once, warnings as text |

- **Loops are held, not started.** Whoever wants to hear a loop calls `hold()` in every frame. A loop that nobody mentions fades out, so none can be forgotten.
- **The manifest decides.** `public/assets/audio/manifest.json` contains the mix, every sound and every trigger: which ground makes which step, what each building, obstacle, vehicle, fault and weather sounds like, and which line of the race log plays what. Volumes and most connections change without touching code. After a build, the copy in `dist` counts.
- **Lines of the log are triggers.** `triggers.rules` matches texts such as `Reached level`. Whoever rewords a log line in `src/shared` must look there too: `audio.test.ts` fails when a piece of such a text is no longer found in the rules.

### Fields of a sound

| Field | Meaning |
| --- | --- |
| name, for example `footsteps/grass-run` | Folder and id. TypeScript only accepts names that exist |
| `file`, `takes` | Path, with `{n}` for the number of the take. The same take never plays twice in a row |
| `channel` | One of 12. The table `mix.sliders` says which volume in the settings rules it |
| `event` | What happens in the game when it is heard, for people |
| `volume`, `pitch` | Loudness from 0 to 1, and random difference in pitch |
| `loop` | `false`, `true`, or the length of the repeated part in seconds |
| `max`, `cooldown` | How many at once, and seconds until it may start again |
| `priority` | 1 to 4. When too much happens, low numbers give way. 4 is for warnings and the bell |
| `distance` | Metres until it is silent. 0 is always the same everywhere |
| `impact`, `often`, `caption`, `duck` | Softened by "Reduce loud impacts", thinned out by "Reduce repetitive sounds", text on the screen, seconds in which the surroundings step back |

### Add or replace a sound

1. Write a recipe in the matching file of `scripts/audio`, and run `npm run audio -- name`. It brings the sound to the common loudness.
2. Add it to `sounds` in the manifest, and to a trigger there or a `sound.play('folder/id')` in the code. `audio.test.ts` fails for a sound without a file, a file without a sound, and a sound that nothing plays.
3. Buttons need nothing: they tick and click by themselves. `data-snd="folder/id"` gives one its own sound, `data-snd="none"` keeps it silent, and `data-no="folder/id"` is the answer of a button that cannot be used.

To use a recording, save it as MP3 under the name of the old file and add the sound to `RECORDED` in `scripts/audio/recipes.ts`, so that `npm run audio` does not overwrite it. Bring it to about the same loudness as its neighbours. For a loop, the file needs 0.15 seconds more of itself at both ends, and `loop` is the length without them. Keep the licence of every recording in the repository.

### The winner's scene

`victory/triumph` is one recording of 19.5 seconds in stereo, made by `scripts/audio/triumph.ts`: a rope is pulled, iron takes hold, the bronze bell is struck at 1.6 seconds, and the crowd breaks loose under it. It has no music and no words. The crowd makes room for the bell in pitch and in loudness, which is why this is one file and not twenty sounds. The picture takes its fireworks from the same list of times. Whoever moves a burst in `finale.ts` must run `npm run audio -- triumph` again.

An uncompressed copy for editing is in `media/victory-triumph.wav`. `npm run audio -- triumph --wav=folder` writes a new one.

### Sounds that would gain from recordings

Synthesis is good at impacts, signals, wind, rain and machines. It is weakest where people know the real thing by heart. In order of benefit:

| Sounds | Why |
| --- | --- |
| `characters/*`: breath, effort, laugh, hum, cheer, sad, cramp, snore | Voices are the hardest to imitate. The two voices here are stylised on purpose. Two or three voice actors would change the most |
| `victory/crowd-*`, `victory/applause`, `events/crowd-wait`, `interactions/market-hall`, `interactions/restaurant` | A crowd of synthetic voices stays a murmur without words |
| `environment/`: bird, parrot, monkey, dog, cow, sheep, rooster, owl, gull, eagle, `interactions/geese` | Animals are recognizable, but simple |
| `vehicles/`: the run and idle loops of motorcycle, sports car, car, off-road vehicle and truck | One loop per engine changes its pitch. Recordings at three or four engine speeds would sound richer |
| `environment/`: river, waterfall, coast, `interactions/`: swim-stroke, dive, water-enter | Water in motion has more detail than filtered noise |
| `weather/thunder`, `weather/lightning`, `interactions/rockslide`, `tree-fall`, `bridge-collapse` | Long, irregular events with a lot of depth |
| `footsteps/`: gravel, snow, mud, vegetation | Heard all the time, so more real takes would pay off |
| `victory/triumph`, `victory/golden-bell` | They work as the signature of the game. A real bronze bell and a real stadium could be layered under them |

## Alex in 3D

`npm run hero` sculpts Alex in code and writes `media/alex/alex.glb` and `alex-light.glb`, in about a minute. It needs no extra package. The game does not load these files.

| File in `scripts/hero` | What it does |
| --- | --- |
| `core.ts` | Soft shapes that melt into each other, meshes laid over them in rings, baked shading, the lighter version |
| `head.ts`, `hair.ts`, `body.ts` | Face with movable lids and lips, hair and headband, body and clothes. Paint, weights and shapes stand together |
| `rig.ts`, `moves.ts` | 60 bones with all fingers, and the five movements |
| `glb.ts`, `build.ts` | Textures, the GLB file, the order of the steps |

- **Contents:** 279,000 triangles with 2048 pixel textures, or 114,000 with 1024. Seven expressions as morph targets (happy, determined, exhausted, angry, surprised, confident, blink). Movements in closed loops: standing, running, sprinting, cheering, out of breath. The bones have the usual names of a human skeleton.
- **To change something:** a new expression is a line in `MOODS` in `head.ts`, a new movement a function in `moves.ts`. `hero.test.ts` checks the skeleton, closed loops, feet on the ground and a readable file.
- **Pictures:** the reference sheet and the picture of the movements were rendered from `alex.glb` with three.js. That tool is not part of the project, so they do not follow a change of the model by themselves.
- **Limits:** the mesh is dense and regular, made of rings, and not retopologized by hand. For a game engine the light version is the better start. In extreme close-ups a faint seam can be seen beside the nose. Skeleton and movements were made for this body and have not been tried with a retargeting tool.

## Architecture decisions

**One simulation for everything.** `RaceSim` in `src/shared/sim` has no knowledge of the screen or the network. Single player, the server, the tests and the balance script all run it. It uses a seeded random generator and fixed steps, so a map seed plus a race seed always gives the same AI race.

**Commands in, frames out.** Players, AI and network clients can only call `sim.command(racer, command)`, and every command is checked there. Displays receive plain `Frame` data. `LocalSession` and `Online` both feed the same `GameStore`, so the interface does not know which mode it is in.

**The server decides.** Online clients send commands and never positions. The server steps the race 20 times a second and sends positions often and details less often. The page shows its own racer ahead of that, by the same rules, and gives way when the server disagrees. Observers have no racer, so their commands are dropped.

**Progress instead of distance.** Rank is normalized progress through the layers of the map. A detour never improves a place just because it is longer.

**The short way is the rough way.** On a layered map the middle road is always the shortest, which makes every choice a false one. `map/winding.ts` works back from the finish and gives the locations of each layer about the same remaining travel time: quick roads get the harder surface of their region, long ways round the faster one, and what is still too quick gets more bends. At half of all junctions the options now lie within 11 seconds of each other, so risk, rewards, vehicles and skills decide.

**No dead ends.** The generator builds the map in layers that always lead forward. `validate.ts` checks reachability, crossings and closures, and every obstacle offers a slower option that always works after two failed attempts.

**Accepting a challenge means giving in.** In the engine, `offer` with `accept: true` always completes the deal on the table. For a challenge that deal is handing over the stake. The interface never sends it directly: `respond()` in `ui/controls.ts` translates "yes, let's fight".

**Phaser for the world, React for panels.** The scene draws the island and racers. React draws everything that contains text. High-frequency data (positions) and low-frequency data (details) use separate channels in the store, so React does not redraw on every frame.

**Art in code.** Characters, vehicles, buildings and icons are painted onto canvases, most of them when they are first needed. The game has no image files. Terrain is painted in chunks as the camera moves. `game/tex.ts` uploads canvases directly because Phaser's own path reads the pixels back, which cost about 35 ms per frame.

**One sun, two kinds of outline.** The light always comes from the upper left, and every shadow falls to the right. Nature is outlined in its own dark colour. Only racers and things made by people get black ink, so they stand out. `art/paint.ts` holds the helpers (`prop`, `lit`, `inkOf`, `rock`, `foliage`) that keep new artwork consistent.

**Painting in slices.** The ground is painted by a generator that stops when its time for the frame is used up. The budget grows only while the picture on screen is still incomplete. Racer strips are baked when a racer first needs that pose and direction, about 15 ms each. Ground textures are 1020 pixels wide on purpose: WebGL repeats textures with a power-of-two size, and the opposite edge then shines through as a thin line.

**Weather and night on their own canvas.** `overlay.ts` draws them at half resolution above the world. That allows lights to be cut out of the darkness without shaders.

## Balance

Measured with `npm run balance -- 1000 30000`: 1,000 AI races on 1,000 different islands. All 15 racers finished every time. An equal share of wins would be 6.7%.

| Racer | Wins | Podium | Average place |
| --- | --- | --- | --- |
| Isabella | 11.2% | 32% | 6.1 |
| Leo | 10.8% | 32% | 6.3 |
| Olivia | 10.0% | 29% | 6.2 |
| Daniel | 9.8% | 24% | 7.5 |
| Jack | 9.3% | 23% | 8.1 |
| Lucas | 9.1% | 21% | 8.3 |
| Chloe | 8.8% | 29% | 5.7 |
| Alex | 7.7% | 28% | 6.2 |
| Emma | 4.6% | 18% | 7.4 |
| Amelia | 3.9% | 11% | 9.9 |
| Ethan | 3.7% | 12% | 9.3 |
| Sophia | 3.6% | 13% | 9.0 |
| Marcus | 2.8% | 10% | 9.3 |
| Mia | 2.4% | 9% | 10.0 |
| Noah | 2.3% | 8% | 10.6 |

The winner takes 22 to 33 minutes (29 on average) and the last racer 32 to 44 (38 on average). The lead changes about 19 times. Per race, each racer clears 11.6 obstacles, uses 3.8 vehicles, visits 4.6 buildings, takes part in 9.7 team actions, takes 0.8 shortcuts and fights 1.1 times. A vehicle breaks down about 12 times per race.

**What the adventure director does to the result.** This comparison was made before the new movement rules and has not been repeated. The same 1,000 races without its situations gave the same picture: 18.3 lead changes without it and 19.4 with it, 10.4 and 9.9 minutes between the average first and last racer, and average places that move by at most 0.6. It does not pull the field together: of the racers on places 9 to 15 at half distance, 7.1% finish among the first five without it and 6.3% with it (66 races each, the difference is within chance). What it does offer has to be earned: a racer far behind who masters a harder way gains 1.9 points of the course on the middle of the field within two minutes, and one who fails gains nothing.

**Weak spots.** Sociable and patient AI racers spend the most time with people at the roadside. That costs Mia, Noah, Amelia and Sophia wins: they had 3.5 to 5.3% before the journey was added and have 2.3 to 3.9% now. It concerns the AI only, because a player decides alone how long to stay. Ethan won 6.8% in the last measurement, before the new movement rules, and wins 3.7% now. The reason has not been looked into.

All characters share an attribute budget within 5% of each other (checked by a test). Vehicles are fast on asphalt but cannot climb or swim, they wear out, and they save time only for a driver with the skill. A lost fight costs a stake and some seconds.

## Test results

Last run on Linux, Node 22.22, Google Chrome.

| Suite | Result |
| --- | --- |
| `npm test` | 250 of 250 passed, 43 seconds with six workers |
| `npm run test:e2e` | 143 of 143 checks passed: `start` 10, `observe` 5, `follow` 9, `single` 15, `company` 14, `journey` 18, `controls` 14, `places` 8, `touch` 7, `online` 12, `audio` 14, `raceaudio` 13, `watchaudio` 4. `follow` and `company` failed in the first run because of mistakes in the tests. Corrected, each passed three times in a row. Each part can run on its own, for example `-- journey` |
| `npm run balance -- 1000 30000` | 1,000 of 1,000 races finished by all 15 racers |
| `npm run build` | No type errors. 2.6 MB of JavaScript, 795 kB compressed, 0.6 MB more for the batches in developer mode, and 18 MB of sound files that load while you play |

What the tests cover from the brief:

| Requirement | Where |
| --- | --- |
| All 15 start together, first junction after about 30 s, five routes | `simulation.test.ts`, `map.test.ts`, browser test |
| The line-up, sprinting from the countdown on, no early dangers, waiting for the island offline and online | `start.test.ts`, browser test, part `start` |
| Routes split and rejoin, maps are valid, closures cannot trap anyone | `map.test.ts` |
| Eight directions, quick start and stop, the same at 30, 60 and 120 pictures per second, blocked roads, driving, climbing, swimming, footwork, roads by direction | `controls.test.ts` |
| Prediction, corrections by the server, adding up keys, mouse and fingers | `forecast.test.ts` |
| The panel with mouse and keys, dragging, stop, leaving the window, sprint and ability while steering, the three modes | browser test, part `controls` |
| Five roads, car, wall, water, camera of an observer | browser test, part `places` |
| Several fingers, sliding, interrupted touches, turning the tablet | browser test, part `touch` |
| Attributes, vehicles, breakdowns, dismounting | `simulation.test.ts` |
| Fights never eliminate, cooperation helps | `combat.test.ts` |
| 15 leaderboard rows, 15 markers, each opens the right racer | browser test |
| Status screens keep updating | browser test |
| Storage, swaps, shared knowledge, reputation, fishing, forced recovery, spread over the five routes | `features.test.ts` |
| Fight and give up, storage, swap, gifts, following somebody on the map | browser test, part `company` |
| Finds, rarity, item limits, hurdles, challenges, encounters, relationships, delayed consequences, stories, AI at the roadside, shared world | `journey.test.ts` |
| Every situation of the adventure director, patience, weather, gear and reputation, old friends, fairness, parachute crates, mixture, the story of the race | `director.test.ts`, browser test |
| Steering to finds, jumping, conversations, challenges, journal, key settings, watching a conversation | browser test, part `journey` |
| One find for two online players goes to one of them and disappears for all | browser test, part `online` |
| Following a racer, status, full map, developer mode as an observer | browser test, part `follow` |
| Observers cannot change a race | `multiplayer.test.ts`, browser test |
| Clients stay in step, AI takeover, return to the same racer | `multiplayer.test.ts`, browser test |
| Every sound has a file, a place in the manifest and an event, limits, distance, settings | `audio.test.ts` |
| Start, steps on every ground, breath, all vehicles and faults, camera, map, joining late, the bell | `audio.race.test.ts` |
| Two whole races: never silent, never crowded, no doubled surroundings, limits kept, nothing left behind | `audio.whole.test.ts`, `audio.camera.test.ts` |
| Volumes, reload, reset, mute, loudness, clipping, all files, hidden tab, captions, leaks | browser test, parts `audio`, `raceaudio`, `watchaudio` |
| Skeleton, expressions, closed loops, feet on the ground and file of the 3D model | `hero.test.ts` |
| All 15 finish | `race.test.ts`, browser test, balance runs |

The browser test plays against the production build with real clicks and keys. It writes screenshots to `test-output/`. `E2E_DIST=folder` tests a build in another folder, and `E2E_ARGS="--enable-gpu --use-angle=gl-egl"` draws on the graphics card, which is much faster. One page needs about 2 GB of memory, so run one part at a time on a small machine.

### Bugs worth remembering

- A taller action bar once covered the lower half of a challenge, so nobody could click **Fight**. The browser test noticed because it clicks like a person. After changing the layout, run the part `company` at 1440 × 860.
- Browser tests that stage a scene must switch the journey off for the racers in it (`meetAt`, `hazardAt`, `talk`), or a ringing phone keeps one of them busy.
- An AI racer could swap between two equal vehicles for ever, because it valued a parked one more than its own. It showed up in about 1 of 200 races. `simulation.test.ts` now covers it. Run a large balance batch after every AI change: the first line says whether everybody finished.
- The final standings could keep an outdated order, because the last frame fell into the refresh limit of the store.
- Never draw from a canvas of several megapixels on every frame, and never draw thousands of strokes through a detailed clip. Both look harmless in a JavaScript profile, because the time is spent on the graphics card.
- The browser carries out drawings later than they are called, but it writes raw pixels at once. A canvas that was filled with `putImageData`, drawn into another one and then reused showed up with its new content: about one visit in five had a ground tile without its base colour. Use `pixels()` in `art/baker.ts` for such pictures. The fault never appears twice in the same place, so compare each tile with a second painting of itself to find it.
- The online browser test compares the clocks of three pages. When a race start blocks a page for two seconds, that check fails first.
- Cards stay on the screen for a moment after their offer has ended. A browser test that stages two offers in a row must wait until the first card is gone, or its click answers the old one. It failed about once in four runs.
- An AI racer answers an offer by itself after 0.6 seconds. A test that wants to answer in its place must set `ai` to false for that racer first, or it finds the offer gone on a slow run.
- The panel of a racer who stands still does not change. Compare it with the race instead of waiting for a different text.
- A test that looks for a sound every 15 ms misses short ones while the page draws. The check of the volume sliders failed in about every second run, until each sound got several chances.
- Two browser tests at the same time slow each other down so much that checks with a time limit fail: a jump over a log, a danger, a sound. Alone they pass.
- A rule inside `@media` does not win over a later rule with the same selector. Rules for small windows belong at the end of `styles.css`.
- Markers at the edge of the minimap could end up under its buttons.
- Chrome does not work on an audio node while nothing sounds through it, not even on its volume. A slider moved in silence changed nothing until the next sound, which began too loud. `ramp()` in `audio/output.ts` therefore ends every change with a fixed value.
- MP3 adds silence at both ends. `lead()` skips it, or every step would come late, and loops repeat a part from the middle.
- A new building type needs a look in `art/props.ts` and an icon in `art/icons.tsx`. The compiler insists on the first and `features.test.ts` on the second.
- The own racer and the camera of an observer advance by the time that really passed. With the usual limit of 0.1 seconds per picture, a computer that manages only a few pictures a second did not just look choppy, everything also moved too slowly.
- Sprint is held in two places, the key and the button. Changing the tab while Shift was down left the racer sprinting for ever, because the page never saw the key go up. `useKeys` now lets go of everything when the page loses the keyboard.
- In a browser test with several fingers, `touchEnd` names the finger that is lifted, not those that stay. An empty list lifts all of them.
- `npm start` reads the list of built files once. Restart it after a build.
- A racer whose speed is zero waits for ever unless something else ends the wait. Whatever hands over a vehicle must ask `canDrive()` first. The batch prints the seeds of unfinished races. Replay them with the same time step (0.25 s), because another step gives another race.

## Performance

The development machine is a virtual machine with a virtual graphics card, which is slow at filling pixels. The game has not been measured on a computer with a real graphics card. Watching the same race at 1600 × 900 on this machine:

| | Before the visual pass | Now |
| --- | --- | --- |
| Frames per second | 12 to 14 | 24 to 32 |
| JavaScript per frame, median | 3.6 to 3.8 ms | 3.5 to 4.1 ms |
| Longest pause while a race starts | 0.8 to 1.0 s | 0.6 to 0.7 s |
| Title screen reacts to a click after | 2.6 to 2.8 s | 0.7 to 1.4 s (2.9 s on the first visit after the server starts) |

What made the difference: the minimap used to scale the painted island down on every update, and now keeps the part around the view ready at screen size. Buildings and parked vehicles are painted when the view comes near them. The printed map is painted in steps while a sketch of the land stands in for it, for less than two seconds. Trees and plants are painted into their shared texture when a kind is first needed, because all of them together held up the first picture for more than a second. The title screen shows the menu first and builds the island behind it afterwards. **Settings** has a reduced effects option for slower machines.

**The start of a race.** The graphics card needs a few seconds for a new island, its racers and its map. The start screen covers that time: behind it the ground is painted almost without a break, the poses of the first seconds are drawn in advance, and the clock waits for five quick pictures in a row (`StartScreen`). Frames per second at 1440 × 860 on this machine:

| Race time | Before | Now, two runs |
| --- | --- | --- |
| Countdown, first second | 2 | 10 and 12 |
| Countdown, the rest | 3 to 5 | 23 to 39 |
| First second of racing | 7 | 19 |
| Second second | 16 | 24 |
| After that | 23 to 27 | 20 to 28 |

The price is a longer wait after the click on **To the starting line**: 4 to 5 seconds until the countdown begins, instead of 1.6. It should be shorter on a computer with a real graphics card.

Sound costs about 0.3 ms per frame. The files take 18 MB on disk and are fetched four at a time, the important ones first. Unpacked sounds are limited to 90 MB.

A 40-minute AI race simulates in about 1.8 seconds on one core.
