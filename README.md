# Jet Aces: Vertical Strike

A widescreen (1920×1080) vertical-scrolling pursuit shooter flown with real-world jets: the F-14 Tomcat,
F/A-18E Super Hornet, F-15E Strike Eagle and F-16C Fighting Falcon. You chase down Tu-95 bombers and An-12
troop transports before they reach their target, fighting MiG-21s, F-5 aggressors, MiG-29s, Su-27s, Su-57s,
Mi-24 helicopters, ships, ground defences and four bosses along the way.

Zero dependencies. All art is procedural vector drawing and all audio is synthesized at runtime, so there
are no asset files to license.

## New prototype: Skyline Scramble: The Channel, 1940

`channel1940.html` is a separate, single-level WWII prototype built on the same engine layer (display
scaling, synth audio, particles). It doesn't touch Jet Aces.

You fly a **Spitfire Mk I** over the Channel. Shoot down **He 111** bombers before they cross into
**London**, the skyline with Big Ben and the Houses of Parliament along the bottom of the screen. Each bomber
that crosses the dashed line drops its bombs, and a moment later they hit the skyline and damage London. **Bf 109s** escort the bombers and attack you. **Ju 87s** show
a red **DIVE!** warning, then dive straight down at you. The mission lasts about 2 minutes: Dover cliffs,
open Channel with convoys, then the main raid over the French coast. It is a fictional, historically
inspired mission. All art is drawn with Canvas and all sound effects are synthesized. The music is
`assets/audio/defend-the-square.mp3` ("Defend the Square"); it loops and restarts with each mission.

**Run:** `node serve.mjs`, then open http://localhost:8080/channel1940.html (or `node serve.mjs 8081` for
another port).

| Action | Keyboard | Controller (standard mapping) |
|---|---|---|
| Steer | WASD / arrow keys | Left stick / D-pad |
| Fire (hold) | Space | A or RT |
| Scramble: limited special, a friendly flight sweeps the screen | X | X |
| Pause | Esc / P | Start |
| Restart (paused or game over) | R | Y |
| Quit to title (paused or game over) | Q | Back / Select |
| Menus: select / choose / back | Arrows or mouse / Enter, Space or click / Esc | D-pad or stick / A / B |
| Sound on/off · Fullscreen | M · F | none |

- Flow: title screen (Start mission, Options, Controls), then a Mission Objective briefing with a
  situation map, then the mission. The pause menu has Resume, Restart mission, Options, Controls and Quit to
  title. Options: music volume, effects volume, sound on/off, screen shake, fullscreen; saved between visits.
- High scores: a top-ten table, saved in the browser and seeded with starter scores. A run that makes the
  table asks for three initials (type them, or use up/down; Enter or A to confirm). Leave the title screen
  idle for 20 seconds and an attract demo plays silently under the high-score table; any key returns to
  the title. Timing is in `ATTRACT` in `tuning.js`.
- A controller is detected automatically: the title screen shows whether one is connected, and HUD
  prompts switch to controller buttons when you use it. The keyboard always works.
- Sound only starts after your first key press or click. A controller button alone may not unlock audio,
  because browsers don't count it as a user gesture.
- HUD: the top of the play area is kept clear. Score, hi-score, aircraft left, Scramble charges and
  mission messages sit in the left cabinet panel; London health is at the bottom centre. On windows too
  narrow for side panels, a compact HUD appears bottom-left instead. You start with 3 Scrambles and earn
  one every 25,000 points, up to 5.
- A Ju 87 announces itself with a klaxon and a red DIVE! marker before it dives.

**Tuning:** all the main knobs are in [`src/channel/tuning.js`](src/channel/tuning.js): player speed,
fire rate, special-attack charges, enemy HP, speed and fire rate, London damage
per bomber, scroll speeds, music volume (`MUSIC`), and global `DIFFICULTY` multipliers (`enemySpeed`, `spawnRate`, `enemyFire`,
`enemyBulletSpeed`). The wave script is a plain timed list in
[`src/channel/waves.js`](src/channel/waves.js).

```
channel1940.html          page shell
src/channel/main.js       bootstrap + loop (reuses src/engine/display.js at a 1440x1080 4:3 field)
src/channel/tuning.js     every gameplay number worth adjusting
src/channel/waves.js      mission timeline and formations
src/channel/game.js       states, menus, player, enemies, collisions, HUD, end screens
src/channel/screens.js    title, pause, options, controls and Mission Objective briefing screens
src/channel/title-backdrop.js  night-time London scene behind the title (searchlights, flak, skyline)
src/channel/ui.js         shared canvas text / panel helpers
assets/images/skyline-scramble-logo.png   title logo (transparent PNG)
src/channel/world.js      sea, coastlines, ships, cloud layers, London damage
src/channel/art.js        sprite lookup, bullets, bombs, London skyline
src/channel/spitfire-art.js  detailed true-proportion Spitfire Mk I (1940 markings)
src/channel/enemy-art.js  detailed Bf 109 E, He 111 H, Ju 87 B (1940 splinter schemes)
src/channel/bezel.js      arcade-cabinet side art: HUD panel + aircraft recognition chart
src/channel/input.js      keyboard + gamepad mapping
src/channel/audio.js      gun, engine drone, dive siren, air-raid siren (extends src/engine/audio.js)
```

## Run it

```
node serve.mjs
```

Then open http://localhost:8080 (set `PORT` to change it). Any static file server works. Opening
`index.html` straight from disk won't work, because browsers block ES modules on `file://`. On phones, play
in landscape.

## Controls

| Scheme | Move | Fire | Afterburner | Air brake | Strike (bomb) | Pause |
|---|---|---|---|---|---|---|
| **Mouse** (default on desktop) | Jet follows the cursor (speed-capped) | Automatic | Hold left | Hold right | Middle click / Space | Esc / P / ⏸ |
| **Keyboard** | Arrows / WASD | Z / J (or auto) | Shift / E | Q / C | X / K / B / Space | Esc / P |
| **Touch** (default on phones) | Drag anywhere: the jet moves by your finger's delta | Automatic | Hold BOOST | Hold BRAKE | STRIKE button | ⏸ |
| **Gamepad** | Stick / D-pad | A (or auto) | RT / RB | LT / LB | B / X | Start |

The active scheme switches to whatever you touched last. `M` mutes, `F` toggles fullscreen.

## Gameplay

- **The chase.** Each stage has priority targets (boxed in yellow) fleeing toward a destination, and an
  ETA countdown. They fly faster than your cruise speed, so you have to use the afterburner to catch them.
  Edge markers show how far ahead or behind each one is. Destroy every target and the boss before the ETA
  runs out. If the strike gets through, the mission fails, costs a jet, and the stage restarts.
- **Throttle.** Afterburner (175%) overtakes everything in the air: enemies slide down toward you, the ground
  rushes past, and you reach the boss sooner. It runs on a fuel gauge that refills when you're off it, and
  overheats if you drain it. Air brake (50%) lets faster pursuers from behind pass you, and lets a target
  you overshot get back in front.
- **Threats from every side.** Head-on, from the left and right edges (with flanking turns), and from
  underneath (red warning arrows at the bottom first).
- **Canyon stages.** The walls are deadly. The canyon winds and narrows, gun emplacements ride the rims, and
  boosting brings the walls at you faster.
- **4 stages:**
  1. Ocean intercept: catapult launch off a carrier, then the Kirov-class battlecruiser.
  2. Desert canyon run: Tu-160 bomber.
  3. Arctic air superiority: Su-57 ace.
  4. Fjord canyon run: coastal missile fortress.

  After stage 4 the game loops, harder.
- **Pickups:** **P** gun power (5 levels), **M** missiles (3 levels), **B** extra strike, ★ medals.
  Clear bonuses include leftover ETA time.

## Project layout

```
index.html, styles.css, manifest.webmanifest   page shell + installable PWA manifest
serve.mjs                                       zero-dependency dev server
src/main.js                                     bootstrap + game loop
src/config.js                                   title, 1920x1080 view, throttle/fuel tuning, defaults
src/platform/platform.js                        storage, haptics, fullscreen, app lifecycle  ← swap per platform
src/engine/display.js                           letterboxed scaling + DPR
src/engine/input.js                             mouse / touch / keyboard / gamepad → one "intent" per frame
src/engine/audio.js                             synthesized SFX + step-sequenced music
src/engine/util.js                              math helpers
src/game/aircraft-data.js                       real-aircraft planforms + player jet stats
src/game/sprites.js                             procedural sprite factory (cached canvases)
src/game/background.js                          seamless scrolling terrain, props, clouds, canyon walls
src/game/enemies.js                             enemy types, flight behaviours, boss scripts
src/game/stages.js                              wave timelines by distance, targets, ETA, canyon sections
src/game/fx.js                                  particles, shake, flash
src/game/ui.js                                  menus + text helpers
src/game/game.js                                state machine, simulation, collisions, rendering, HUD
```

## Balance testing (automated playtester)

`src/dev/playtest.js` is a dev-only bot that the game never loads. It flies with the mouse scheme,
re-plans every 0.12 s (about human reaction time) and dodges predicted bullet paths. It returns a balance
report: deaths with their cause, kill rates, and boss kill times. Run it from the browser console:

```js
const { playtest } = await import('/src/dev/playtest.js');
playtest({ aircraft: 0, seconds: 560 })   // 0 F-14, 1 F/A-18, 2 F-15E, 3 F-16; god: true for invincibility
```

Tuning targets used so far: about 1 bot death per stage, boss kills of about 20–40 s, 20–40 s of ETA
spare, and full-power single-target damage within about ±15% across jets.

## Porting to other formats

The game renders at a fixed logical 1920×1080 and talks to the host only through `src/platform/platform.js`,
so each port is mostly a wrapper:

- **iOS / Android:** wrap with [Capacitor](https://capacitorjs.com). Copy the folder into `www/`, then swap
  `platform.storage` for `@capacitor/preferences` and `platform.haptic` for `@capacitor/haptics`. Lock the
  orientation to landscape in the native project.
- **Windows / macOS / Linux (Steam etc.):** wrap with Electron or Tauri. Gamepad support is already built in.
- **Installable web app:** the manifest is already there. Add a service worker for offline play.
- **Real art / audio later:** `sprites.js` and `audio.js` are the only places to change. Return image-backed
  sprites `{canvas, ox, oy}` or play decoded audio buffers instead.

### Unity version

Skyline Scramble is being developed for release in Unity 6 at `C:\Unity Projects\skyline-scramble` (see its
README). This web build stays as the playable demo and teaser. To refresh the Unity project's art, sound and data
from this build:

1. Run `node serve.mjs 8083 --export`. The export endpoint only exists with this flag and only writes inside `./export/`.
2. Open `http://localhost:8083/channel1940.html`.
3. In the console, run `(await import('/src/dev/export-assets.js')).exportAll()`.
4. Copy `export/{art,audio,data}` into the Unity project's `Assets/Resources/{Art,Audio,Data}`.

## IP note

The aircraft are real-world types, which anyone can depict. The game deliberately avoids film and game
trademarks, characters, logos, music and level designs. The title lives in one constant in
`src/config.js` if you want to rename it.
