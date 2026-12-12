/* Skyline Scramble online leaderboard overlay.
 * The game fires these on window (see emit() in src/channel/game.js):
 *   skyline:menu      the title screen is showing
 *   skyline:runstart  a run begins
 *   skyline:runend    { detail: { score, wave, initials } } once the game-over screen is finished with
 *                     initials is what the player just typed for the local top ten, or ''
 * After each run this offers to post the score to /api/scores. */
(function () {
  // Only where the /api/scores leaderboard exists: the live site, or its local preview (game in /play/).
  if (!/(^|\.)totgu\.com$/.test(location.hostname) && !location.pathname.startsWith("/play/")) return;
  const KEY = "skylinescramble:initials";
  const style = document.createElement("style");
  style.textContent = `
  .ss-ui[hidden]{display:none!important}
  .ss-ui{position:fixed;z-index:10;font:600 15px/1.3 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f3e6c0}
  .ss-home{top:max(10px,env(safe-area-inset-top));left:max(12px,env(safe-area-inset-left));padding:8px 14px;border-radius:8px;
    background:rgba(9,15,24,.88);border:2px solid #6d5a33;color:#f3e6c0;text-decoration:none;font-weight:700}
  .ss-home:hover{border-color:#c9a24f}
  .ss-panel{top:max(10px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;flex-wrap:wrap;
    justify-content:center;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:10px 14px;border-radius:12px;
    background:rgba(9,15,24,.96);border:2px solid #c9a24f;box-shadow:0 6px 30px rgba(0,0,0,.5)}
  .ss-panel b{color:#ffe680}
  .ss-panel input{width:4.2em;padding:7px 8px;border-radius:8px;border:2px solid #6d5a33;background:#16212e;color:#fff;
    font:800 19px/1 ui-monospace,Consolas,monospace;letter-spacing:.25em;text-align:center;text-transform:uppercase}
  .ss-panel button{padding:9px 14px;border-radius:8px;border:0;background:#c9a24f;color:#152029;font:800 15px system-ui,sans-serif;cursor:pointer}
  .ss-panel button:hover{background:#e0bb68}
  .ss-panel button[disabled]{opacity:.6;cursor:default}
  .ss-panel :focus-visible,.ss-home:focus-visible{outline:3px solid #9fd0ff;outline-offset:2px}
  .ss-panel .ss-x{background:none;padding:4px 6px;font-size:18px;color:#9fb4c4}
  .ss-panel .ss-x:hover{background:none;color:#fff}
  .ss-panel a{color:#9fd0ff}
  .ss-err{color:#ff8a6a}`;
  document.head.appendChild(style);

  const home = document.createElement("a");
  home.className = "ss-ui ss-home";
  home.href = "../";
  home.textContent = "◀ Home";
  document.body.appendChild(home);

  const panel = document.createElement("form");
  panel.className = "ss-ui ss-panel";
  panel.hidden = true;
  document.body.appendChild(panel);

  // Keys typed in the panel must not reach the game (Enter would start a new run). keyup still
  // passes through, so a key held while the panel opened can't get stuck down.
  panel.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") hide();
  });

  let run = null;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clean = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3);
  const remembered = () => { try { return localStorage.getItem(KEY) || ""; } catch { return ""; } };

  function hide() {
    panel.hidden = true;
    document.getElementById("game")?.focus();
  }

  function showForm() {
    panel.innerHTML = `
      <span>Post <b>${run.score.toLocaleString()}</b> to the online leaderboard?</span>
      <input maxlength="3" aria-label="Your initials" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(run.initials || clean(remembered()))}" required>
      <button type="submit">Post score</button>
      <button type="button" class="ss-x" aria-label="Close">✕</button>`;
    panel.hidden = false;
    panel.querySelector(".ss-x").onclick = hide;
    const input = panel.querySelector("input");
    input.oninput = () => { input.value = clean(input.value); };
    // Initials just typed in the game: Enter posts. Otherwise leave the keyboard with the game.
    if (run.initials) panel.querySelector("button[type=submit]").focus();
  }

  function showMessage(html) {
    panel.innerHTML = `<span>${html}</span><button type="button" class="ss-x" aria-label="Close">✕</button>`;
    panel.querySelector(".ss-x").onclick = hide;
    document.getElementById("game")?.focus();
  }

  panel.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = panel.querySelector("button[type=submit]"), initials = clean(panel.querySelector("input").value);
    if (!initials || !run || btn.disabled) return;
    const posting = run;
    btn.disabled = true;
    btn.textContent = "Posting…";
    try {
      const r = await fetch("/api/scores", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ initials, score: posting.score, wave: posting.wave }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || "Couldn't post your score");
      try { localStorage.setItem(KEY, initials); } catch { /* private mode */ }
      if (run !== posting) return; // a new run has started meanwhile
      run = null;
      showMessage(`Posted! You're <b>#${Number(data.rank)}</b> on the leaderboard. <a href="../#leaderboard">View leaderboard</a>`);
    } catch (err) {
      if (run !== posting) return;
      btn.disabled = false;
      btn.textContent = "Try again";
      let note = panel.querySelector(".ss-err");
      if (!note) { note = document.createElement("span"); note.className = "ss-err"; panel.appendChild(note); }
      note.textContent = err.message;
    }
  });

  window.addEventListener("skyline:menu", () => { run = null; panel.hidden = true; home.hidden = false; });
  window.addEventListener("skyline:runstart", () => { run = null; panel.hidden = true; home.hidden = true; });
  window.addEventListener("skyline:runend", (e) => {
    const { score = 0, wave = 1, initials = "" } = e.detail || {};
    if (score > 0) { run = { score, wave, initials: clean(initials) }; showForm(); }
  });
})();
