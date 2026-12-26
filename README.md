<img width="800" height="450" alt="Project Title Card-v1" src="https://github.com/user-attachments/assets/eb5d3c40-9e6e-42de-8348-02ac685f03ac" />

# Skyline Scramble: The Channel, 1940 (web version)

A WWII vertical-scrolling arcade shooter for the browser, and the inspiration for Skyguard Squadron, the
full game in development in Unity 6. Its code folder still has the old name, `G:\Projects\Skyline Scramble`.

You fly a **Spitfire Mk I** over the Channel.
- Shoot down **He 111** bombers before they cross into **London**, the skyline with Big Ben and the Houses of
  Parliament along the bottom of the screen. Each bomber that crosses the dashed line drops its bombs, which
  damage London.
- **Bf 109s** escort the bombers and attack you.
- **Ju 87s** show a red **DIVE!** warning, then dive straight down at you.

The game is endless: hold out for as long as you can. Each wave brings more aircraft that fly faster, take more
hits and shoot more often, and every fifth wave is a main raid. The Dover cliffs fall behind at the start and the battle stays over open water. Clearing a wave repairs some
of London. If nothing got through, it repairs more and earns a Scramble. Beating a main raid or reaching a score
milestone (25,000, 75,000, 150,000, 250,000, then every 150,000) earns an extra aircraft. The run ends when London
falls or you lose your last aircraft. The setting is fictional and historically inspired.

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
| Fire | Automatic while enemies are on screen | Automatic |
| Scramble: limited special, a friendly flight sweeps the screen | K | X |
| Pause | Esc / P | Start |
| Fly again (game over) | Enter / Space / R | A / Y |
| Quit to title (game over) | Esc / Q | B / Back |
| Menus: select / choose / back | Arrows or mouse / Enter, Space or click / Esc | D-pad or stick / A / B |
| Sound on/off · Fullscreen | M · F | none |

## Features

- **Flow:** title screen (Start Mission, Options, Controls), then a Mission Objective briefing with a situation
  map, then endless waves.
- **Pause menu:** Resume, Restart mission, Options, Controls, Quit to title.
- **Options:** music volume, effects volume, sound on/off, screen shake, fullscreen. They're saved between visits.
- **High scores:** a top-ten table, saved in the browser and seeded with starter scores. It also shows the wave reached. A run that makes the
  table asks for three initials: type them, or use up/down, then Enter or A to confirm.
- **Attract mode:** leave the title screen idle for 20 seconds and a demo plays silently under the high-score
  table. Any key returns to the title. The timing is in `ATTRACT` in `tuning.js`.
- **Controller:** detected automatically. HUD prompts switch to controller buttons and the mouse cursor hides
  while you use it. The keyboard always works.
- **Sound:** only starts after your first key press or click. A controller button alone may not unlock audio,
  because browsers don't count it as a user gesture.
- **HUD:**
  - Score, hi-score, aircraft left, Scramble charges, wave number, messages and pilot callouts sit in the left
    cabinet panel. The right panel is an aircraft recognition chart. London health is at the bottom centre.
  - On windows too narrow for side panels, a compact HUD appears instead.
  - You start with 3 Scrambles and earn one every 25,000 points and one for each wave where nothing gets
    through. You can hold up to 5 Scrambles and 5 aircraft.

## Tuning

All the main settings are in [`src/channel/tuning.js`](src/channel/tuning.js):
- player speed and fire rate, special-attack charges
- enemy HP, speed and fire rate
- London damage per bomber, scroll speeds, music volume (`MUSIC`)
- how waves grow, main raids and wave rewards (`WAVES`)
- global `DIFFICULTY` multipliers

The wave generator and formations are in [`src/channel/waves.js`](src/channel/waves.js).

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
src/channel/waves.js           endless wave generator and formations
src/channel/game.js            states, menus, player, enemies, collisions, HUD, callouts, high scores, end screens
src/channel/screens.js         title, pause, options, controls and Mission Objective briefing screens
src/channel/title-backdrop.js  night-time London scene behind the title (searchlights, flak, skyline)
src/channel/ui.js              shared canvas text / panel helpers
src/channel/world.js           sea, Dover cliffs, ships, cloud layers, London damage
src/channel/art.js             sprite lookup, bullets, bombs, London skyline
src/channel/spitfire-art.js    detailed Spitfire Mk I (1940 markings)
src/channel/enemy-art.js       detailed Bf 109 E, He 111 H, Ju 87 B (1940 splinter schemes)
src/channel/pilot-portrait.js  pilot portrait for the callouts
src/channel/bezel.js           arcade-cabinet side panels: HUD, callouts, recognition chart
src/channel/input.js           keyboard + gamepad mapping
src/channel/audio.js           gun, engine drone, dive siren, air-raid siren
src/dev/export-assets.js       dev-only exporter for the Unity project
src/dev/site-art.js            dev-only: draws the icons and website pictures
scripts/build.mjs              packages the game into dist/ for hosting
web/                           web-only extras copied into dist/ (icons, manifest, leaderboard overlay)
website/                       the welcome page and leaderboard API behind skylinescramble.totgu.com
src/dev/classic-mission.js     the old two-minute mission, used only by the exporter
```

## Exporting assets for the Unity version

The Unity project uses art, sound and data exported from this build:

1. Run `node serve.mjs 8083 --export`. The export endpoint only exists with this flag and only writes inside `./export/`.
2. Open `http://localhost:8083/channel1940.html`.
3. In the console, run `(await import('/src/dev/export-assets.js')).exportAll()`.
4. Copy `export/{art,audio,data}` into the Unity project's `Assets/Resources/{Art,Audio,Data}`.

## Publishing on totgu.com

The game goes in the `/play/` folder of https://skylinescramble.totgu.com. The welcome page and online leaderboard
for that site live in `G:\Projects\skyline-scramble-website`, and its README has the deploy steps.

```powershell
npm.cmd run build
```

That writes `dist/` (about 4 MB): the game without its dev tools, plus the extras in `web/` (icons, share image,
manifest and the online leaderboard overlay). Copy the contents of `dist/` into the site's `site/play/`. It uses
relative paths, so the same folder also works zipped for itch.io or on any static host. The leaderboard overlay
only switches on at totgu.com or when the game is served from `/play/`.

To redraw the icons and website pictures from the game's art, run the export server as above, then run
`await (await import('/src/dev/site-art.js')).renderSiteArt()` in the console. They land in `export/site/`: the
icons and `og-image.jpg` go in `web/`, the rest in the website's `site/img/`.
