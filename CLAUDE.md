# Skyline Scramble (web version), project brief

This repo holds the **browser version of Skyline Scramble: The Channel, 1940**, a WWII vertical-scrolling
arcade shooter. The player flies a Spitfire Mk I and defends London from He 111 bombers, Bf 109 fighters
and Ju 87 Stuka dive bombers over the English Channel.

The game is an **endless wave shooter**: the player holds out for as long as they can, and every wave is bigger,
faster and tougher. It was originally a scripted two-minute mission.

It inspired **Skyguard Squadron**, the full game being developed separately in Unity 6. Its code folder still has the
old name, `G:\Projects\Skyline Scramble`. That project started as a port of this one, made from the two-minute mission
version, so it doesn't have the endless waves unless they've been ported since.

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
src/channel/tuning.js          every gameplay number worth adjusting (WAVES, DIFFICULTY, MUSIC, ATTRACT, ...)
src/channel/waves.js           endless wave generator (buildWave) and formations
src/channel/game.js            states, menus, player, enemies, collisions, HUD, callouts, high scores, end screens
src/channel/screens.js         title, pause, options, controls, Mission Objective briefing with situation map
src/channel/title-backdrop.js  night London title scene (searchlights, flak, skyline)
src/channel/ui.js              canvas text / panel helpers
src/channel/world.js           sea, the Dover cliffs at the start, ships, clouds, London damage
src/channel/art.js             sprite lookup, bullets, bombs, London skyline
src/channel/spitfire-art.js    detailed Spitfire Mk I
src/channel/enemy-art.js       detailed Bf 109 E, He 111 H, Ju 87 B
src/channel/pilot-portrait.js  pilot portrait for the callouts
src/channel/bezel.js           side panels: HUD panel, pilot callouts, aircraft recognition chart
src/channel/input.js           keyboard + gamepad mapping
src/channel/audio.js           gun, engine drone, dive siren, air-raid siren (extends src/engine/audio.js)
src/dev/export-assets.js       dev-only exporter of art, sound and data for the Unity project
src/dev/site-art.js            dev-only: draws the icons and website pictures from the game's art
scripts/build.mjs              `npm run build`: packages the game into dist/ (git-ignored)
web/                           web-only extras copied into dist/: icons, manifest, leaderboard.js overlay
website/                       public copy of the welcome page and leaderboard API (not the one that publishes)
src/dev/classic-mission.js     the old two-minute mission timeline, used only by the exporter
src/engine/                    display scaling, synth audio base, fx particles, sprite helpers, util
src/config.js                  fonts, STORAGE_PREFIX ('jetaces:', kept so saved scores survive), default volumes
src/platform/platform.js       storage, fullscreen, lifecycle
assets/images/skyline-scramble-logo.webp  title logo the game loads
assets/images/skyline-scramble-logo.png   full-quality original, used by the exporter (not shipped)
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
- **High scores:** a top-10 table with the wave reached, saved in localStorage (`endless-scores`, separate from
  the old mission's scores). Only runs that make the top 10 are asked for initials,
  and initials entry always starts blank.
- **Briefing:** a Mission Objective screen with a situation map. B Flight is on the London side, with a short
  intercept arrow.
- **Endless waves:** play goes on until London falls or the last aircraft is lost. There is no win screen.
  - `buildWave(n)` makes each wave from the numbers in `WAVES` (tuning.js), with some randomness. Aircraft count,
    speed, hit points, fire rate and bullet speed all ramp up. Hit points have no cap.
  - Stukas join on wave 3 and head-on fighter passes on wave 4. Every 5th wave is a main raid: 35% more aircraft
    and the siren.
  - Play starts over the Dover cliffs, then stays over open water for the whole run. There are no other areas.
  - Clearing a wave pays a bonus and repairs London by 5%. If nothing got through it repairs 10% and earns a
    Scramble. Clearing a raid earns an extra aircraft.
  - Score also earns a Scramble every 25,000 points, and an extra aircraft at 25k, 75k, 150k, 250k and then every
    150k (`EXTRA_LIVES`). You can hold at most 5 of each; awards above that are lost.
  - To jump to a wave while testing: `__channel.wave = 9; __channel.plan = null` in the console starts wave 10.
  - There are no area captions; the user doesn't want place labels during play.
  - Bombers that cross the dashed line bomb London; the London meter is at the bottom centre.
  - Ju 87s show a klaxon and a red DIVE! warning before diving.
  - Scramble (K, or X on a controller) is a limited special in which a friendly flight sweeps the screen.
- **Pilot callouts:** a pilot portrait appears in the left side panel 2.5 s before each line, shows the line long
  enough to read, lingers 2.5 s after, then fades. "Job well done!" after beating a main raid.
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
| Fire | Automatic while enemies are on screen | Automatic |
| Scramble | K | X |
| Pause | Esc / P | Start |
| Fly again (game over) | Enter / Space / R | A / Y |
| Quit to title (game over) | Esc / Q | B / Back |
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
- `export/data`: `tuning.json` and `mission_channel_1940.json` (still the old two-minute mission)

Copy those into the Unity project's `Assets/Resources/{Art,Audio,Data}`.

If you change tuning or art here and want the Unity version to match, re-export.

## Publishing on totgu.com

The game is packaged for https://skylinescramble.totgu.com, like the user's other arcade games (Space Racer, After
Hours Arcade). The website is a Cloudflare Worker in `G:\Projects\skyline-scramble-website`: a welcome page, the
game in `site/play/` (the contents of `dist/`) and a leaderboard API. Its README has the deploy steps. The game's card
is in `G:\Projects\totgu\site\arcade.html`.

- `game.js` fires `skyline:menu`, `skyline:runstart` and `skyline:runend` events on window; `web/leaderboard.js` uses
  them to offer posting the score.
- `website/` here is a copy of the site's source, without the live database ID and blocked-initials list, because this
  repo is public. The site publishes from `G:\Projects\skyline-scramble-website`. Make changes there, then copy them
  here, leaving those two things out.
- `window.__channel` only exists on localhost.
- If scoring, London damage or rewards change, update the welcome page and `maxScore` in the site's `src/worker.js`.

## Working preferences

- Keep changes focused. When the user asks for a small change, don't make major ones.
- Clouds scroll **downward**; the user found the reversed scroll dizzying.
- Bombers have engine trails so they don't look like they're flying backwards.
- Verify visual changes in the browser preview with a screenshot before reporting them as done.
- Git repo on `main`. End commit messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Ideas for this version

- Touch controls, so it can be played on phones and tablets.
- Publish on itch.io too (zip `dist/`).
- Add a "wishlist on Steam" link to the title and end screens once the Steam page exists.
