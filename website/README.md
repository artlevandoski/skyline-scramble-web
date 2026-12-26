# Skyline Scramble website

The welcome page and leaderboard behind [skylinescramble.totgu.com](https://skylinescramble.totgu.com): a Cloudflare Worker with a D1 database.

| Path | What it is |
|---|---|
| `site/index.html` | Welcome page: how to play, the enemy aircraft, rewards and the leaderboard |
| `site/img/` | Pictures for the welcome page, drawn from the game's own art |
| `src/worker.js` | Serves the site and the leaderboard API at `/api/scores` |
| `schema.sql` | The leaderboard table |
| `wrangler.jsonc` | Worker settings, with a placeholder instead of the live database ID |

This is a copy for reference and backup. It leaves out the live database ID and the list of blocked initials, so don't publish the live site from here.

## Set up your own

1. In the main folder, run `npm run build`.
2. Copy the contents of `dist/` into `website/site/play/`.
3. Copy `apple-touch-icon.png`, `favicon-32.png` and `og-image.jpg` from `web/` into `website/site/`.
4. In this folder, run `npx wrangler d1 create skylinescramble-leaderboard`. Put the ID it prints into `wrangler.jsonc`, and change the route to your own domain.
5. Run `npx wrangler d1 execute skylinescramble-leaderboard --remote --file schema.sql`.
6. Run `npx wrangler deploy`.

The leaderboard overlay (`web/leaderboard.js`) only runs on totgu.com or when the game is served from `/play/`.

## API

- `GET /api/scores?range=all|week&limit=10` returns the top scores.
- `POST /api/scores` with `{ initials, score, wave }` posts a score. Initials are 1 to 3 letters or numbers, and each player can post once every 5 seconds.

Scores come from the browser, so they can be faked.
