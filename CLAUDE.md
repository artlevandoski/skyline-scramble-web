# Skyline Scramble (web version), project brief

This repo holds the **browser version of Skyline Scramble: The Channel, 1940**, a WWII vertical-scrolling
arcade shooter. The player flies a Spitfire Mk I and defends London from He 111 bombers, Bf 109 fighters
and Ju 87 Stuka dive bombers over the English Channel.

It is the **playable web demo and teaser**. The full release version is being developed separately in Unity 6
(`C:\Unity Projects\skyline-scramble`, which may be renamed `Skyline Scramble`). That project is a port of
this one, so this web build is also the reference for how the game behaves.

The folder was renamed from `afterburners` to `skyline-scramble-web`. It used to also hold an earlier jet game,
"Jet Aces", which was removed. It's still in git history (last present in commit `abe786f`) if it's ever needed.
Shared helpers it had (sprites, fx) now live in `src/engine/`.

## Run

Zero dependencies: vanilla JS ES modules, Canvas 2D and WebAudio. No build step.

```
node serve.mjs 8081
```

Then open http://localhost:8081/channel1940.html.

`.claude/launch.json` has preview configs:
- `channel-1940`: port 8081
- `channel-1940-export`: port 8083, with the export endpoint

`index.html` just redirects to `channel1940.html`.

Opening the HTML directly from disk won't work, because browsers block ES modules on `file://`.

## Skyline Scramble layout

```
channel1940.html               page shell
src/channel/main.js            bootstrap + loop (1440x1080 4:3 field via src/engine/display.js, side panels)
src/channel/tuning.js          every gameplay number worth adjusting (DIFFICULTY, MUSIC, ATTRACT, ...)
src/channel/waves.js           mission timeline (timed spawns, banners, French coast arrival) and formations
src/channel/game.js            states, menus, player, enemies, collisions, HUD, callouts, high scores, end screens
src/channel/screens.js         title, pause, options, controls, Mission Objective briefing with situation map
src/channel/title-backdrop.js  night London title scene (searchlights, flak, skyline)
src/channel/ui.js              canvas text / panel helpers
src/channel/world.js           sea, coastlines (England cliffs → Channel → French coast), ships, clouds, London damage
src/channel/art.js             sprite lookup, bullets, bombs, London skyline
src/channel/spitfire-art.js    detailed Spitfire Mk I
src/channel/enemy-art.js       detailed Bf 109 E, He 111 H, Ju 87 B
src/channel/pilot-portrait.js  pilot portrait for the callouts
src/channel/bezel.js           side panels: HUD panel, pilot callouts, aircraft recognition chart
src/channel/input.js           keyboard + gamepad mapping
src/channel/audio.js           gun, engine drone, dive siren, air-raid siren (extends src/engine/audio.js)
src/dev/export-assets.js       dev-only exporter of art, sound and data for the Unity project
src/engine/                    display scaling, synth audio base, fx particles, sprite helpers, util
src/config.js                  fonts, STORAGE_PREFIX ('jetaces:', kept so saved scores survive), default volumes
src/platform/platform.js       storage, fullscreen, lifecycle
assets/images/skyline-scramble-logo.png   title logo (transparent PNG)
assets/audio/defend-the-square.mp3        music, "Defend the Square"
```

All aircraft and world art is drawn procedurally with Canvas and cached as sprites. All sound effects are
synthesized. The only asset files are the logo and the music.

## Features (all working)

- **Title screen:** its own night-London backdrop (not the level), the logo, a menu (Start Mission, Options,
  Controls) and empty side panels. Music starts on the first input. A controller alone may not unlock audio,
  because browsers don't count it as a user gesture.
- **Attract mode:** after 20 s idle on the title, a silent demo plays under the top-10 high-score table. Any key
  returns to the title.
- **High scores:** a top-10 table saved in localStorage. Only runs that make the top 10 are asked for initials,
  and initials entry always starts blank.
- **Briefing:** a Mission Objective screen with a situation map. B Flight is on the London side, with a short
  intercept arrow.
- **Mission:** about 2 minutes along the route Dover cliffs → Channel → French coast.
  - Area captions show the heading only: THE CHANNEL, THE FRENCH COAST, OVER FRANCE.
  - Bombers that cross the dashed line bomb London; the London meter is at the bottom centre.
  - Ju 87s show a klaxon and a red DIVE! warning before diving.
  - Scramble (X) is a limited special in which a friendly flight sweeps the screen.
- **Pilot callouts:** a pilot portrait appears in the left side panel 2.5 s before each line, shows the line long
  enough to read, lingers 2.5 s after, then fades. "Job well done!" on victory, in the same place and at the
  same size as the in-mission callouts.
- **Pause menu:** Resume, Restart, Options, Controls, Quit to title. Options are saved:
  - music volume, effects volume, sound on/off
  - screen shake
  - fullscreen
- **Controls:** keyboard and controller. The mouse cursor hides while a controller is in use. On windows too
  narrow for side panels, a compact HUD appears instead.

## Controls

| Action | Keyboard | Controller |
|---|---|---|
| Steer | WASD / arrows | Left stick / D-pad |
| Fire (hold) | Space | A / RT |
| Scramble | X | X |
| Pause | Esc / P | Start |
| Restart (paused / game over) | R | Y |
| Quit to title | Q | Back |
| Mute · Fullscreen | M · F | |

## Exporting assets for the Unity project

The `--export` mode of `serve.mjs` is dev-only and off by default. When on, it accepts `POST /__export/<path>`
and writes only inside `./export/`, which git ignores.

1. Run `node serve.mjs 8083 --export`.
2. Open `http://localhost:8083/channel1940.html`.
3. In the console, run `(await import('/src/dev/export-assets.js')).exportAll()`.

That writes 54 files:
- `export/art`: aircraft PNGs at 2× plus white hit-flash versions, fx, clouds and shadows, sea and land tiles,
  the London band, the title backdrop, the pilot portrait and the logo
- `export/audio`: 19 sound effects as WAV, a seamless engine loop and the music
- `export/data`: `tuning.json` and `mission_channel_1940.json`

Copy those into the Unity project's `Assets/Resources/{Art,Audio,Data}`.

If you change tuning, waves or art here and want the Unity version to match, re-export.

## Working preferences

- Keep changes focused. When the user asks for a small change, don't make major ones.
- Clouds scroll **downward**; the user found the reversed scroll dizzying.
- Bombers have engine trails so they don't look like they're flying backwards.
- Verify visual changes in the browser preview with a screenshot before reporting them as done.
- Git repo on `main`. End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Ideas for this version

- Publish as a demo: itch.io, or static hosting such as GitHub Pages or Netlify.
- Add a "wishlist on Steam" link to the title and end screens once the Steam page exists.
