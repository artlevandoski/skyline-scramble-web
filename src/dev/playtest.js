// Dev-only automated playtester. Never loaded by the game itself.
// In the browser console:   const { playtest } = await import('/src/dev/playtest.js');
//                           playtest({ aircraft: 0, seconds: 330 })
// The bot flies with the mouse scheme, re-plans every ~0.12 s (roughly human reaction time),
// dodges by sampling candidate positions against predicted bullet paths, chases pickups,
// lines up under targets and bombs only when it judges a hit unavoidable. It keeps clear of
// canyon walls, boosts to run down chase targets ahead and brakes to let ones behind pass.
// It returns a balance report: deaths (with the cause), bombs, kill rates, boss kill times.
import { VIEW_W, VIEW_H, MOUSE_SPEED_MUL } from '../config.js';

export function playtest({ aircraft = 0, seconds = 330, startStage = 0, react = 0.12, skill = 1, god = false } = {}) {
  const g = window.__jetAces;
  const inp = g.input;
  g.startRun(aircraft);
  if (startStage) { g.stageIndex = startStage; g.startStage(); }

  const rep = {
    aircraft: g.ac.id, deaths: [], bombs: 0, stages: [], maxBullets: 0, errors: [],
  };
  let stageRec = null;
  const newStage = () => {
    stageRec = { stage: g.stageIndex + 1, loop: g.loop + 1, spawned: 0, killed: 0, escaped: 0, deaths: 0, bombs: 0, bossTime: null, bossStart: null, t0: g.stageTime, power: g.player.power, missile: g.player.missile, failed: false, etaLeft: null, wallDeaths: 0, boostTime: 0, brakeTime: 0 };
    rep.stages.push(stageRec);
  };
  newStage();

  // --- instrumentation (restored at the end)
  const orig = { failMission: g.failMission, startClear: g.startClear, enemyFire: g.enemyFire, updateBurst: g.updateBurst, killPlayer: g.killPlayer, spawnEnemy: g.spawnEnemy, killEnemy: g.killEnemy, useBomb: g.useBomb, startStage: g.startStage, spawnBoss: g.spawnBoss, finishBoss: g.finishBoss };
  const srcName = (e) => (e.def && e.def.name) || (e.id ? `boss:${e.id}` : e.key ? `boss:${e.key}` : '?');
  const tagNew = (n, src) => { for (let i = n; i < g.eShots.length; i++) if (!g.eShots[i].src) g.eShots[i].src = src; };
  g.enemyFire = function (e, f, ox, oy) { const n = this.eShots.length; orig.enemyFire.call(this, e, f, ox, oy); tagNew(n, `${srcName(e)}/${f.pattern}`); };
  g.updateBurst = function (e, dt, ox, oy) { const n = this.eShots.length; orig.updateBurst.call(this, e, dt, ox, oy); tagNew(n, `${srcName(e)}/burst`); };
  g.spawnEnemy = function (spec) { stageRec.spawned++; return orig.spawnEnemy.call(this, spec); };
  g.killEnemy = function (e) { if (!e.dead) stageRec.killed++; return orig.killEnemy.call(this, e); };
  g.useBomb = function () { const b = this.player.bombs; orig.useBomb.call(this); if (this.player.bombs < b) { rep.bombs++; stageRec.bombs++; } };
  g.spawnBoss = function (k) { orig.spawnBoss.call(this, k); stageRec.bossStart = this.stageTime; };
  g.finishBoss = function (b) { stageRec.bossTime = +(this.stageTime - stageRec.bossStart).toFixed(1); orig.finishBoss.call(this, b); };
  g.startStage = function () { orig.startStage.call(this); newStage(); };
  g.failMission = function () { stageRec.failed = true; stageRec.targetsLeft = this.targetsTotal - this.targetsDown; orig.failMission.call(this); };
  g.startClear = function () { stageRec.etaLeft = +this.eta.toFixed(1); orig.startClear.call(this); };
  g.killPlayer = function (why) {
    const p = this.player;
    let cause = 'unknown', bd = 1e9;
    if (why === 'wall') { cause = 'canyon wall'; bd = -1; stageRec.wallDeaths++; }
    for (const m of this.eShots) { const d = (m.x - p.x) ** 2 + (m.y - p.y) ** 2; if (bd >= 0 && d < bd) { bd = d; cause = (m.src || 'shot') + (m.missile ? ' (missile)' : ''); } }
    for (const e of this.enemies) { if (e.def.ground) continue; const d = ((e.x - p.x) ** 2 + (e.y - p.y) ** 2) * 0.5; if (bd >= 0 && d < bd) { bd = d; cause = `collision:${e.def.name}`; } }
    if (this.boss && this.boss.def.air) { const d = ((this.boss.x - p.x) ** 2 + (this.boss.y - p.y) ** 2) * 0.3; if (bd >= 0 && d < bd) cause = 'collision:boss'; }
    if (!rep.firstDeathTrace) rep.firstDeathTrace = trace.slice();
    rep.deaths.push({ stage: this.stageIndex + 1, loop: this.loop + 1, t: +this.stageTime.toFixed(1), phase: this.phase, cause, bullets: this.eShots.length });
    stageRec.deaths++;
    orig.killPlayer.call(this, why);
  };

  // --- bot
  let planT = 0, tx = VIEW_W / 2, ty = VIEW_H - 190, boostHold = false, brakeHold = false;
  const trace = [];
  rep.firstDeathTrace = null;
  // Danger of flying from the jet's position straight toward (x, y) at max mouse-follow speed:
  // the jet and every bullet are advanced together over the horizon, then held at the target.
  const danger = (x, y, horizon) => {
    const p = g.player;
    const vmax = g.ac.speed * MOUSE_SPEED_MUL;
    const half = g.ac.len * 0.3 + 14;
    const dx = x - p.x, dy = y - p.y, dist = Math.hypot(dx, dy) || 1;
    const N = 8;
    let d = 0;
    for (let k = 1; k <= N; k++) {
      const t = (horizon * k) / N;
      const s = Math.min(dist, vmax * t);
      const px = p.x + (dx / dist) * s, py = p.y + (dy / dist) * s;
      const w = 1 + (N - k) / N; // nearer-term collisions matter more
      if (g.bg.canyon) {
        const [l, r] = g.bg.wallsAt(py);
        if (px - half < l || px + half > r) d += 14 * w;
      }
      for (const m of g.eShots) {
        const bx = m.x + m.vx * t, by = m.y + m.vy * t;
        const r = m.r * 0.8 + p.hitR + 5;
        const dd = (bx - px) ** 2 + (by - py) ** 2;
        if (dd < r * r) d += 6 * w;
        else if (dd < (r + 12) ** 2) d += 0.3 * w;
      }
      for (const e of g.enemies) {
        if (e.def.ground || e.dead) continue;
        const ex = e.x + (e._vx || 0) * t, ey = e.y + (e._vy || 0) * t;
        const r = e.r * 0.7 + p.hitR + 14;
        if ((ex - px) ** 2 + (ey - py) ** 2 < r * r) d += 6 * w;
      }
      const b = g.boss;
      if (b && b.def.air && !b.dying) for (const z of b.def.zones) if ((b.x + z[0] - px) ** 2 + (b.y + z[1] - py) ** 2 < (z[2] + 16) ** 2) d += 6 * w;
    }
    return d;
  };
  const prevPos = new Map();
  const plan = () => {
    const p = g.player;
    for (const e of g.enemies) { const pp = prevPos.get(e); if (pp) { e._vx = (e.x - pp[0]) / react; e._vy = (e.y - pp[1]) / react; } prevPos.set(e, [e.x, e.y]); }
    let gx = g.canyonCenter(VIEW_H - 190), gy = VIEW_H - 190;
    const pk = g.pickups.filter((k) => k.y > 250 && k.y < VIEW_H - 40).sort((a, b) => b.y - a.y)[0];
    if (pk) { gx = pk.x; gy = Math.max(pk.y, 560); }
    else {
      let t = null;
      if (g.boss && g.boss.st === 'fight' && !g.boss.dying) { const [bx] = g.targetPos(g.boss); t = { x: bx }; }
      else {
        // like a person: prefer chase targets, then the most valuable enemy that is reasonably close
        const score = (e) => e.maxHp / (1 + Math.abs(e.x - p.x) / 300);
        t = g.enemies.filter((e) => e.def.priority && e.y > 0 && e.y < 700)[0] ||
          g.enemies.filter((e) => e.seen && e.y > 0 && e.y < 620).sort((a, b) => score(b) - score(a))[0];
      }
      if (t) gx = t.x;
    }
    const reach = g.ac.speed * MOUSE_SPEED_MUL * react * 2.2 * skill;
    let best = null, bestScore = 1e9, bestDanger = 0;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const x = Math.min(VIEW_W - 24, Math.max(24, p.x + (i / 3) * reach));
      const y = Math.min(VIEW_H - 40, Math.max(440, p.y + (j / 3) * reach));
      const dz = danger(x, y, 0.5);
      const s = dz * 100 + Math.abs(x - gx) * 0.4 + Math.abs(y - gy) * 0.25;
      if (s < bestScore) { bestScore = s; best = [x, y]; bestDanger = dz; }
    }
    tx = best[0]; ty = best[1];
    trace.push({ t: +g.stageTime.toFixed(2), p: [p.x | 0, p.y | 0], to: [tx | 0, ty | 0], goal: [gx | 0, gy | 0], dz: +bestDanger.toFixed(1), stay: +danger(p.x, p.y, 0.5).toFixed(1) });
    if (trace.length > 12) trace.shift();
    if (bestDanger >= 9 && p.bombs > 0 && p.invuln <= 0) g.useBomb();
    // throttle: chase targets that are ahead, let ones behind pass, otherwise cruise
    const pri = g.enemies.filter((e) => e.def.priority && !e.dead);
    const ahead = pri.some((e) => e.y < 260);
    const behind = pri.some((e) => e.y > p.y + 60);
    if (ahead && (p.fuel > 0.35 || (boostHold && p.fuel > 0.02)) && bestDanger < 3) { boostHold = true; brakeHold = false; }
    else if (!ahead && behind) { boostHold = false; brakeHold = true; }
    else { boostHold = false; brakeHold = false; }
  };

  const steps = Math.round(seconds * 60);
  let i = 0;
  for (; i < steps; i++) {
    try {
      if (g.state === 'gameover') break;
      if (god) g.player.invuln = 1;
      planT -= 1 / 60;
      if (planT <= 0 && g.player.alive) { plan(); planT = react; }
      inp.scheme = 'mouse'; inp.mouse.x = tx; inp.mouse.y = ty; inp.mouse.left = boostHold; inp.mouse.right = brakeHold;
      if (g.throttle > 1.2) stageRec.boostTime += 1 / 60; else if (g.throttle < 0.8) stageRec.brakeTime += 1 / 60;
      inp.update(); g.update(1 / 60);
      rep.maxBullets = Math.max(rep.maxBullets, g.eShots.length);
      inp.endFrame();
    } catch (e) { rep.errors.push(String(e.stack).slice(0, 300)); break; }
  }
  for (const s of rep.stages) s.escaped = s.spawned - s.killed;
  inp.mouse.left = inp.mouse.right = false;
  for (const k of Object.keys(orig)) delete g[k]; // restore prototype methods
  rep.result = { state: g.state, reached: `L${g.loop + 1}-S${g.stageIndex + 1}`, phase: g.phase, t: +(i / 60).toFixed(0), score: g.score, livesLeft: g.lives };
  return rep;
}
