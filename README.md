# Skyline Scramble: The Channel, 1940 (web version)

A WWII vertical-scrolling arcade shooter for the browser, and the playable demo of Skyline Scramble. The
full release version is in development in Unity 6 at `C:\Unity Projects\skyline-scramble`.

You fly a **Spitfire Mk I** over the Channel.
- Shoot down **He 111** bombers before they cross into **London**, the skyline with Big Ben and the Houses of
  Parliament along the bottom of the screen. Each bomber that crosses the dashed line drops its bombs, which
  damage London.
- **Bf 109s** escort the bombers and attack you.
- **Ju 87s** show a red **DIVE!** warning, then dive straight down at you.

The mission lasts about 2 minutes: Dover cliffs, the open Channel with convoys, then the main raid over the
French coast. It is a fictional, historically inspired mission.

Zero dependencies. All aircraft and world art is drawn with Canvas and all sound effects are synthesized. The
only asset files are the logo (`assets/images/skyline-scramble-logo.png`) and the music
(`assets/audio/defend-the-square.mp3`, "Defend the Square"), which loops and restarts with each mission.

## Run

```
node serve.mjs 8081
```

Then open http://localhost:8081/channel1940.html. The root URL redirects there too.

Any static file server works. Opening the page straight from disk won't work, because browsers block ES
modules on `file://`.

## Controls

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

## Features

- **Flow:** title screen (Start Mission, Options, Controls), then a Mission Objective briefing with a situation
  map, then the mission.
- **Pause menu:** Resume, Restart mission, Options, Controls, Quit to title.
- **Options:** music volume, effects volume, sound on/off, screen shake, fullscreen. They're saved between visits.
- **High scores:** a top-ten table, saved in the browser and seeded with starter scores. A run that makes the
  table asks for three initials: type them, or use up/down, then Enter or A to confirm.
- **Attract mode:** leave the title screen idle for 20 seconds and a demo plays silently under the high-score
  table. Any key returns to the title. The timing is in `ATTRACT` in `tuning.js`.
- **Controller:** detected automatically. HUD prompts switch to controller buttons and the mouse cursor hides
  while you use it. The keyboard always works.
- **Sound:** only starts after your first key press or click. A controller button alone may not unlock audio,
  because browsers don't count it as a user gesture.
- **HUD:**
  - Score, hi-score, aircraft left, Scramble charges, mission messages and pilot callouts sit in the left
    cabinet panel. The right panel is an aircraft recognition chart. London health is at the bottom centre.
  - On windows too narrow for side panels, a compact HUD appears instead.
  - You start with 3 Scrambles and earn one every 25,000 points, up to 5.

## Tuning

All the main settings are in [`src/channel/tuning.js`](src/channel/tuning.js):
- player speed and fire rate, special-attack charges
- enemy HP, speed and fire rate
- London damage per bomber, scroll speeds, music volume (`MUSIC`)
- global `DIFFICULTY` multipliers

The wave script is a plain timed list in [`src/channel/waves.js`](src/channel/waves.js).

## Project layout

```
channel1940.html               page shell (index.html redirects here)
serve.mjs                      zero-dependency dev server (--export enables the asset exporter)
styles.css, icon.svg           page styling and tab icon
src/config.js                  shared constants (fonts, storage prefix, default volumes)
src/platform/platform.js       storage, fullscreen, app lifecycle  ← swap per platform
src/engine/display.js          letterboxed scaling + DPR
src/engine/audio.js            synthesized sound effect base class
src/engine/fx.js               particles, shake, flash, popups
src/engine/sprites.js          canvas, glow and cloud sprite helpers
src/engine/util.js             math helpers
src/channel/main.js            bootstrap + loop (1440x1080 4:3 field, side panels)
src/channel/tuning.js          every gameplay number worth adjusting
src/channel/waves.js           mission timeline and formations
src/channel/game.js            states, menus, player, enemies, collisions, HUD, callouts, high scores, end screens
src/channel/screens.js         title, pause, options, controls and Mission Objective briefing screens
src/channel/title-backdrop.js  night-time London scene behind the title (searchlights, flak, skyline)
src/channel/ui.js              shared canvas text / panel helpers
src/channel/world.js           sea, coastlines, ships, cloud layers, London damage
src/channel/art.js             sprite lookup, bullets, bombs, London skyline
src/channel/spitfire-art.js    detailed Spitfire Mk I (1940 markings)
src/channel/enemy-art.js       detailed Bf 109 E, He 111 H, Ju 87 B (1940 splinter schemes)
src/channel/pilot-portrait.js  pilot portrait for the callouts
src/channel/bezel.js           arcade-cabinet side panels: HUD, callouts, recognition chart
src/channel/input.js           keyboard + gamepad mapping
src/channel/audio.js           gun, engine drone, dive siren, air-raid siren
src/dev/export-assets.js       dev-only exporter for the Unity project
```

## Exporting assets for the Unity version

The Unity project uses art, sound and data exported from this build:

1. Run `node serve.mjs 8083 --export`. The export endpoint only exists with this flag and only writes inside `./export/`.
2. Open `http://localhost:8083/channel1940.html`.
3. In the console, run `(await import('/src/dev/export-assets.js')).exportAll()`.
4. Copy `export/{art,audio,data}` into the Unity project's `Assets/Resources/{Art,Audio,Data}`.

## Publishing the demo

The folder is a static site and needs no build step. To publish it:
- Zip the folder (without `export/` and `.git/`) for itch.io as an HTML5 game, or put it on any static host.
- `index.html` redirects to the game.
