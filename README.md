# The Great Wild Race

Fifteen racers cross the island of Valdoria to reach the Golden Lighthouse. They run, drive, climb, swim, trade, help each other and quarrel over motorcycles. Nobody is eliminated, and everybody finishes in the end.

You can race alone against 14 AI racers, race with up to 14 friends, or watch.

## Install and run

You need Node.js 22.12 or newer and a current desktop browser.

```bash
npm install
npm run build
npm start          # open http://localhost:3001
```

`npm start` serves the game and the multiplayer server together on one port. To work on the code with live reload:

```bash
npm run dev        # open http://localhost:5173
```

Single player and AI races run entirely in the browser. Only online rooms need the server.

## Play with friends

1. One person runs `npm run build` and `npm start`.
2. Everybody opens that computer's address, for example `http://192.168.1.20:3001`. Port 3001 must be allowed through its firewall.
3. The host chooses **Race with friends**, then **Create a room**, and shares the five-letter code.
4. The others enter the code, pick a racer and press **I am ready**. The host starts the race. AI racers fill the empty places.

To play over the internet, run the same two commands on a server and put it behind a reverse proxy that supports WebSockets and HTTPS.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3001` | Port for the game and its server |
| `HOST` | `0.0.0.0` | Address to listen on. Use `127.0.0.1` to keep it on this computer |
| `GWR_SERVER` | `http://localhost:3001` | Where `npm run dev` looks for the race server |

If you lose your connection, the AI drives for you. Reopen or refresh the same tab and you get your racer back. Rooms live in the server's memory, so restarting the server ends its races. An empty room closes after five minutes.

Observers join from **Watch a race**, take no racer's place and cannot affect the race.

## Controls

These are the usual keys. Click one under **Settings, Keys** to change it. **Help** (H) always lists the current ones.

| Key | Action |
| --- | --- |
| W A S D or arrows | Move forward, left, back and right. Two together go diagonally. In a vehicle: accelerate, steer, brake and then reverse |
| Shift | Sprint while you hold it |
| Space | Jump. Together with left or right it is a dodge. On a wall it reaches for the next hold, in a vehicle it is the handbrake |
| X | Stand still, and end every automatic movement. In a vehicle: brake |
| U | Automatic movement: your racer follows the road while you steer, collect, dodge and decide |
| E | Interact with what is next to you: stop and talk, open a chest, help, accept, enter. In a vehicle: get out |
| F | Challenge a rival, or attack during a fight |
| Q, T | Your personal ability, your team ability |
| R | Repair or refill your vehicle |
| 1 to 9 | Choose a route or an answer. With nothing to decide, use a pack slot |
| B | Work with racers near you: alliances, trades, gifts, rides, vehicle swaps, sharing what you know, help |
| Y, N | Answer an offer. In a challenge, Y fights and N gives up the stake. While you drive, Y stops for somebody at the roadside |
| Z | Rest |
| K | Get into a vehicle beside you, or leave yours |
| G | Hand your racer to the AI. Any direction gives you back control |
| C, I, J, M | Character, pack, journal, full map |
| Tab | Fold or unfold the leaderboard |
| V | Return the camera to your racer |
| Esc | Close a window, leave a conversation, or open the menu |
| ` (backquote) | Developer mode |

In a fight, F attacks, S blocks, Space dodges and E counters. A move made in the gold part of the timing bar counts more.

A race begins when the island is painted. Hold Shift from the countdown on: everybody sprints at the start. Before your first race a screen shows the three things that matter most, and later short hints appear when they help.

You can also click routes, answers, signs, racers, map markers and every button. Double-click a map marker to keep the map on that racer. While you watch, the left and right arrows change racer and O turns the automatic director on or off.

### The movement panel

Everything also works with the mouse or with fingers, on the panel in the lower right corner.

- **Directions.** Hold an arrow to move, and slide to the next one without letting go. The button in the middle stops. Mouse, keys and several fingers add up, so you can sprint with one finger and steer with another.
- **Manual, Assisted, Auto.** In Manual your racer moves only while you hold a direction. Assisted follows the road and leaves the steering and the decisions to you. In Auto the AI does both, until you touch a direction.
- **Choosing a road.** Hold the direction of the road as you reach a junction. At the first one, A, W+A, W, W+D and D are the five roads from left to right. The route cards show the direction of each, and you can still click them or press their number.
- **Actions.** A button lights up when it is useful right now. One that needs time to recover shows a ring and the seconds left. The words change with the situation: on a wall the panel speaks of climbing, in the water of swimming, and in a fight of attack, dodge and counter.
- **In a vehicle** you also see its speed, fuel or charge, condition and faults.
- **Observers** have the same panel for the camera: move, zoom, change racer, automatic director, full map.

Skill challenges ask for quick keys. **Settings, Skill challenges** has a relaxed version with more time, and one without any timing, where your attributes decide.

## On the road

- **Finds** glow in the colour of their rarity, from white (common) to red (mythical). Run over them to pick them up. The better ones often lie beside the road, behind something or in a box.
- **Chests, wrecks, hollow trees and grottos** open with E. Some are hidden until a sharp-eyed racer notices them.
- **Logs, mud and potholes** cost speed unless you jump or steer around them.
- **People and curious things** wait at the roadside. Stop with E, or simply run on: nobody has to stop, and the race never pauses. An answer shows its time, its chance and what is known about gain and risk.
- **They remember you.** What you do changes what people think of you, and the word spreads. Some turn up again much later, and not always with a smile. The journal (J) keeps the stories, the people and your reputation.
- **The road answers to how you travel.** Long drives, a full purse, old rivals, good deeds, bad luck or a place far behind all bring their own offers, and the card says why. Nothing is given away: a shortcut for the last racer is a real risk, and nobody helps you across the line.
- **Every race ends with its story:** heroes, friendships, rivalries, comebacks, finds and mistakes, told below the results.

## Tips

- Below 60 energy you slow down, and below 15 you can barely walk. Eat, drink and rest before that.
- A vehicle is only as good as its driver and the road under it. Every route also has climbs and rivers that no vehicle can cross.
- Obstacle cards show your real chance of success. Helpers, items and abilities raise it.
- Most vehicles have storage. What you stow there weighs nothing on your back, but it stays with the vehicle when you leave it.
- Racers remember what you do, and word gets around. A good reputation brings help.
- Losing a fight costs you the stake and some time, never the race.

## Sound

The island can be heard: the ground under your feet, the breath of a tired racer, engines, weather, animals, 20 kinds of buildings and the golden bell at the top of the lighthouse. When somebody wins, a rope is pulled, the great bell is struck, and the crowd breaks loose while fireworks burst along the coast. Browsers allow sound only after the first click or key.

- Sounds come from their direction and fade with distance. In a race you hear what is around the camera, so headphones tell you who is catching up on the left.
- **Settings, Sound** has a master volume, seven volumes for ambience, characters, vehicles, combat, interface, notifications and weather, and one button that brings the defaults back.
- Other switches: mute, no directions, fewer repeated sounds, no heartbeat, softer impacts, and sound in a background tab.
- Important warnings also appear as text with an arrow that shows where they come from.

All sounds were made for this game by a program in `scripts/audio`. There are no samples from elsewhere, and there is no music.

## Alex in 3D

The folder `media/alex` holds a detailed, animated 3D model of Alex for trailers, posters or another engine. The race itself draws all racers in its own smaller style.

| File | Content |
| --- | --- |
| `alex.glb` | Full model: 279,000 triangles, 60 bones with every finger, 7 expressions, 5 movements, 30 MB |
| `alex-light.glb` | The same with 114,000 triangles and smaller textures, 10 MB |
| `alex-reference-sheet.png` | Six views of the whole body and six expressions |
| `alex-movements.png` | Standing, running, sprinting, cheering, out of breath |

GLB files open in Blender, Unity, Unreal, Godot and three.js.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Game and server with live reload |
| `npm run build` | Type check and production build |
| `npm start` | Serve the production build and the race server |
| `npm test` | Simulation, movement, map, combat, journey, feature, sound, model and multiplayer tests |
| `npm run test:e2e` | Browser tests. Needs a build and Google Chrome. `npm run test:e2e -- controls` runs one part |
| `npm run balance -- 200` | Simulate 200 AI races and print a balance report |
| `npm run audio` | Make all sound files again. `npm run audio -- bell mud` makes only those with these words in their name, and `--wav=folder` also saves them uncompressed |
| `npm run hero` | Make the detailed 3D model of Alex again, in about a minute |

## Directory structure

```
src/shared/     Rules used by the browser, the server and the tests
  data/         Characters, attributes, items, vehicles, buildings, obstacles, terrain, challenges, people, stories
    encounters/ Everything that can happen at the roadside
  map/          Map generator and validator
  sim/          Race engine, movement, actions, combat, alliances, AI, world events
    journey/    Finds, hurdles, skill challenges, encounters, relationships, adventure director
  net/          Messages between browser and server
src/server/     HTTP and Socket.IO server, rooms
src/client/
  audio/        Audio manager, browser output, sounds of races, menus and buttons, captions
  game/         Phaser scene, terrain and road painting, printed map, wildlife, weather and light, camera director
  art/          Characters, portraits, vehicles, animals, plants, buildings, obstacles and icons, all drawn in code
  session/      Game state, local races, online races
  ui/           React panels, maps, menus, developer mode
    journey/    Conversations, challenges, journal, key settings
public/assets/audio/  Sound files in twelve folders, and manifest.json with every volume and trigger
media/          Results for use outside the game. The game itself does not load them
  alex/         3D model of Alex in two sizes, reference sheet, picture of the movements
tests/          Automated tests
scripts/        Balance report and browser tests
  audio/        The program that makes the sound files
  hero/         The program that makes the 3D model of Alex
```

[DEVELOPMENT.md](DEVELOPMENT.md) covers the design decisions, test results and known limits.
