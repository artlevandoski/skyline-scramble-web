// Skyline Scramble: serves the static site and a small leaderboard API.
//   GET  /api/scores?range=all|week&limit=10  -> { scores: [{ initials, score, wave, created_at }] }
//   POST /api/scores { initials, score, wave } -> { ok, rank }
const MAX_WAVE = 100;
// Rejects obvious junk: every score in the game is a multiple of 50, and this is comfortably above
// the most points that can be earned by a given wave (each wave adds roughly 3,000 x its number).
const maxScore = (wave) => 2500 * wave * (wave + 5);
const COOLDOWN_MS = 5000; // one submission per player every few seconds
const BLOCKED = new Set([]); // initials to refuse, in capitals; the live list is kept out of this repository

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  });

async function hashIp(ip) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("skylinescramble:" + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function listScores(env, url) {
  const range = url.searchParams.get("range") === "week" ? "week" : "all";
  const limit = Math.min(50, Math.max(1, parseInt(url.searchParams.get("limit") || "10", 10) || 10));
  const since = range === "week" ? Date.now() - 7 * 24 * 3600 * 1000 : 0;
  const { results } = await env.DB.prepare(
    "SELECT initials, score, wave, created_at FROM scores WHERE created_at >= ? ORDER BY score DESC, created_at ASC LIMIT ?"
  ).bind(since, limit).all();
  // Readable from other sites (e.g. totgu.com/arcade.html shows the high score). Posting stays same-site.
  return json({ range, scores: results }, 200, { "cache-control": "public, max-age=15", "access-control-allow-origin": "*" });
}

async function addScore(env, request) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "Bad request" }, 400); }

  const initials = String(body.initials || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  const score = Number(body.score);
  const wave = Number(body.wave);
  if (initials.length < 1) return json({ error: "Enter your initials" }, 400);
  if (BLOCKED.has(initials)) return json({ error: "Try different initials" }, 400);
  if (!Number.isInteger(wave) || wave < 1 || wave > MAX_WAVE) return json({ error: "Invalid score" }, 400);
  if (!Number.isInteger(score) || score < 1 || score % 50 || score > maxScore(wave)) return json({ error: "Invalid score" }, 400);

  const now = Date.now();
  const ip = await hashIp(request.headers.get("cf-connecting-ip") || "unknown");
  const recent = await env.DB.prepare("SELECT 1 FROM scores WHERE ip_hash = ? AND created_at > ? LIMIT 1")
    .bind(ip, now - COOLDOWN_MS).first();
  if (recent) return json({ error: "Slow down a moment and try again" }, 429);

  await env.DB.prepare("INSERT INTO scores (initials, score, wave, created_at, ip_hash) VALUES (?, ?, ?, ?, ?)")
    .bind(initials, score, wave, now, ip).run();
  const { higher } = await env.DB.prepare("SELECT COUNT(*) AS higher FROM scores WHERE score > ?").bind(score).first();
  return json({ ok: true, rank: higher + 1 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/scores") {
      try {
        if (request.method === "GET") return await listScores(env, url);
        if (request.method === "POST") return await addScore(env, request);
        return json({ error: "Method not allowed" }, 405, { allow: "GET, POST" });
      } catch (err) {
        console.error(err);
        return json({ error: "Leaderboard is unavailable right now" }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};
