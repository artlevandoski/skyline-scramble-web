// The original scripted two-minute mission, "The Channel, 1940". The web game is now endless
// (see src/channel/waves.js); this is kept only so the asset exporter can still write
// mission_channel_1940.json for the Unity project. The game never loads this module.
// Each entry fires once when the mission clock reaches `t` seconds.
import { pair, schwarm, cross, vic, stuka, all } from '../channel/waves.js';

const banner = (title, sub, sound) => (g) => g.banner(title, sub, sound);

export const TIMELINE = [
  { t: 0.5, do: banner('THE CHANNEL, 1940', 'Raid plotted over the Channel. Intercept it before it reaches London.') },
  { t: 3, do: pair(0.3) },
  { t: 5.5, do: pair(0.65) },
  { t: 8.5, do: vic(0.5, 3) },
  { t: 12, do: cross('left') },
  { t: 14.5, do: cross('right') },
  { t: 17, do: all(vic(0.28, 2), vic(0.74, 2)) },
  { t: 20.5, do: stuka() },
  { t: 23, do: schwarm(0.45) },
  { t: 26, do: all(vic(0.5, 5), pair(0.15, 'headon'), pair(0.8, 'headon')) },
  { t: 31, do: all(stuka(0.3), stuka(0.7, 0.6)) },
  { t: 34, do: all(cross('left'), cross('right')) },
  { t: 37, do: vic(0.32, 3) },
  { t: 39.5, do: vic(0.7, 3) },
  { t: 42, do: all(pair(0.2), pair(0.75)) },
  { t: 46, do: all(stuka(), stuka('player', 0.8), stuka('player', 1.6)) },

  { t: 50, do: banner('SECOND WAVE', 'More Heinkels inbound, with a heavier fighter escort.') },
  { t: 52, do: all(schwarm(0.3), schwarm(0.7)) },
  { t: 56, do: all(vic(0.5, 5), cross('left')) },
  { t: 60, do: all(stuka(0.2), stuka(0.8, 0.4), pair(0.5, 'headon')) },
  { t: 64, do: all(vic(0.25, 3), vic(0.75, 3)) },
  { t: 68, do: cross('right') },
  { t: 70, do: all(schwarm(0.5, 'headon'), stuka()) },
  { t: 74, do: all(vic(0.4, 3), pair(0.85)) },
  { t: 77, do: all(vic(0.65, 3), pair(0.1)) },
  { t: 81, do: all(stuka(0.35), stuka(0.65, 0.3), stuka('player', 1.2)) },

  { t: 86, do: banner('MAIN RAID INBOUND', 'Every bomber counts. Hold them over the Channel!', 'raid') },
  // the French coast rolls in from the top; the last waves are met over France
  { t: 97, do: (g) => { g.world.franceCoastAt = g.world.dist; } }, // caption shown on screen as it arrives
  { t: 89, do: all(vic(0.5, 5), schwarm(0.15), schwarm(0.85)) },
  { t: 95, do: all(vic(0.25, 3), vic(0.75, 3), stuka()) },
  { t: 100, do: all(cross('left'), cross('right'), stuka(0.5, 0.5)) },
  { t: 104, do: all(vic(0.35, 5), pair(0.8, 'headon')) },
  { t: 108, do: all(vic(0.7, 5), pair(0.2, 'headon'), stuka('player', 1)) },
  { t: 113, do: all(schwarm(0.3), schwarm(0.7), stuka(0.2), stuka(0.8, 0.5)) },
  { t: 117, do: all(vic(0.5, 5), pair(0.1), pair(0.85)) },
];
