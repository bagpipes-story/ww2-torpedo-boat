// 魚雷への射撃の効きの測り（v0.10.0 S0b Part B。史実モードだけ。門ではない・ゲームの束と g2 には入らない）: ヘッドレスで本当の世界（?debug&mission=…&historical&nostrike）を同じ seed・同じ台本で
// 射撃あり（素のまま）と射撃なし（&nodefense＝S0b の世界）の 2 回ずつ回し、魚雷 1 本ごとの決着（命中・不発・外れ・銃撃で爆発）と発射の距離を数える。
// 台本（素の JS・乱数なし。世界を読み、自艇を置き直してよい＝測りの道具。2 つの世界で同じ置き方）: 最寄りの浮いている艦（出ていない艦）の艦首から ±70°（seed の偶奇で左右。海域の縁 200 m・
//   浅瀬・帰投の輪の近くなら反対の舷か ±40°・±110°）の距離 R に自艇を止めて置き、見越しの針路（魚雷の速さと艦の今の速さ・針路）へ向けてすぐ撃つ。発射の前に艦に見つかっているかは
//   その夜の世界しだい（史実モードの見つかる距離）。撃ち終えたら艦に背を向けて全速。seed % 6 で 6 つ: 4 本の扇（間 4°）を 500・1,000・1,500 m、1 本ずつ（決着か 40 秒で次を置いて撃つ）を
//   500・1,000・1,800 m。魚雷を撃ち尽くしてみな決着したら（か自艇が沈み始めるか任務が終わるか 420 秒）その夜を終える。
// 出す物: 任務ごとの撃った本数・命中（不発を除く）のなし → あり・命中の差（1 − あり ÷ なし）・銃撃で爆発、「当たるはずの魚雷」（射撃なしの同じ夜の同じ枠で船体に当たった＝不発込み）のうち
//   射撃ありで同じ枠が銃撃で爆発した割合（夜の最初の爆発までは 2 つの世界は 1 ビットも同じ＝その 1 本は正確・2 本目からは近似）、発射の距離の帯と扇／1 本ずつごとの値。
// 実行: VITE_BASE=/ww2-torpedo-boat/ npx vite build --outDir <site> の後
//   SITE=<site> [MISSIONS=us_01,us_02,us_04,us_05,us_06,jp_06] [SEEDS=1-60] [HARD=1] [TARGET=battleship] [JOBS=4] node scripts/headless/tdef-probe.mjs
// TARGET は狙う艦の種類（列の艦ごとの記録のある us_05 だけ。kits の艦種 battleship・heavy_cruiser・destroyer）。既定は最寄りの艦（us_05 ではたいてい前衛の駆逐艦）。
import { FRAME_MS, chromium, envNum, openGame, pool, serve } from './lib.mjs';

const BANDS = [[0, 700, '〜700 m'], [700, 1200, '700〜1,200 m'], [1200, 1650, '1,200〜1,650 m'], [1650, Infinity, '1,650 m〜']];
const POLICIES = [{ fan: true, R: 500 }, { fan: true, R: 1000 }, { fan: true, R: 1500 }, { fan: false, R: 500 }, { fan: false, R: 1000 }, { fan: false, R: 1800 }];

/** ページの中: 1 夜を台本で回し、魚雷の枠ごとの決着と発射の距離を返す */
function night(o) {
  const hl = window.__hl, w = hl.world(), g = w.destroyers, td = g ? g.torpedoDefense : null;
  const st = w.torpedoes.states, n = st.length, out = Array(n).fill('none'), range = Array(n).fill(NaN);
  const ev = w.torpedoEvents, slot = (s) => st.indexOf(s);
  const onHit = ev.onHit, onLate = ev.onLateHit, onMiss = ev.onMiss;
  ev.onHit = (k, x, y, s) => { out[slot(s)] = s.dud ? 'dud' : 'hit'; onHit(k, x, y, s); };
  ev.onLateHit = (k, x, y, s) => { out[slot(s)] = s.dud ? 'dud' : 'hit'; onLate(k, x, y, s); };
  ev.onMiss = (s) => { if (out[slot(s)] === 'none') out[slot(s)] = 'miss'; onMiss(s); };
  const u = w.setup.torpedoParams.speedMps, m = w.setup.mission, rp = w.returnPoint, b = w.boat.state;
  const lead = (x, y, t) => {
    const rx = t.state.x - x, ry = t.state.y - y, h = (t.state.headingDeg * Math.PI) / 180, vx = Math.sin(h) * t.state.speedMps, vy = -Math.cos(h) * t.state.speedMps;
    const A = vx * vx + vy * vy - u * u, B = 2 * (rx * vx + ry * vy), C = rx * rx + ry * ry, D = B * B - 4 * A * C;
    const tt = Math.max(0, Math.abs(A) < 1e-9 ? -C / B : (-B - Math.sqrt(Math.max(0, D))) / (2 * A));
    return ((Math.atan2(rx + vx * tt, -(ry + vy * tt)) * 180) / Math.PI + 360) % 360;
  };
  const ok = (x, y) => x > 200 && y > 200 && x < m.bounds.width - 200 && y < m.bounds.height - 200 && (x - rp.x) ** 2 + (y - rp.y) ** 2 > (rp.radiusM + 300) ** 2
    && !m.shallows.some((r) => x > r.x - 150 && x < r.x + r.w + 150 && y > r.y - 150 && y < r.y + r.h + 150);
  const side = o.seed % 2 === 0 ? 1 : -1;
  let phase = 0, until = 0, waitFor = -1, shotAt = -1e9, tgt = null; // 0 置く・1 撃つ・2 離れる・3 待つ
  for (let k = 0; k < o.secs * 60; k++) {
    if (!hl.active('Mission') || w.boat.sinking) break;
    const t = w.stepTimeS, left = w.torpedoes.remaining;
    for (let i = 0; i < n; i++) if (st[i].active && Number.isNaN(range[i])) range[i] = st[i].rangeAtLaunchM;
    if (left === 0 && w.launcher.queued === 0 && !st.some((s) => s.active && !s.resolved)) break;
    w.input.silentOn = false;
    if (phase === 0 && t >= Math.max(3, until) && left > 0 && g) {
      let d2 = Infinity;
      tgt = null;
      g.ships.forEach((s, i) => { if (s.out || (o.target && !(g.kits.classes && g.kits.classes[i] === o.target))) return; const q = (s.state.x - b.x) ** 2 + (s.state.y - b.y) ** 2; if (q < d2) { d2 = q; tgt = s; } });
      for (const beta of tgt ? [70 * side, -70 * side, 40 * side, -40 * side, 110 * side, -110 * side] : []) {
        const a = ((tgt.state.headingDeg + beta) * Math.PI) / 180, x = tgt.state.x + Math.sin(a) * o.R, y = tgt.state.y - Math.cos(a) * o.R;
        if (!ok(x, y)) continue;
        b.x = x; b.y = y; b.speedMps = 0; b.headingDeg = lead(x, y, tgt);
        if (o.fan) { w.input.fireSalvoSpreadDeg = 4; w.input.fireSalvoCount = 4; } else { w.input.fireTap = true; waitFor = n - left; }
        shotAt = t; phase = 1;
        break;
      }
      if (phase === 0) until = t + 5;
    } else if (phase === 1 && t > shotAt + 0.2 && w.launcher.queued === 0) { phase = 2; until = t + 15; }
    else if (phase === 2 && t >= until) phase = 3;
    else if (phase === 3 && left > 0 && !o.fan && (st[waitFor].resolved || !st[waitFor].active || t - shotAt > 40)) { phase = 0; until = t; }
    if (phase === 2 && tgt) hl.steer(hl.bearing(tgt.state.x, tgt.state.y, b.x, b.y), 1);
    else hl.steer(phase === 1 ? b.headingDeg : NaN, 0);
    hl.frame(o.frameMs);
  }
  for (let i = 0; i < n; i++) if (td && td.killed[i] === 1) out[i] = 'shot';
  return { out, range, t: w.stepTimeS, destroyed: td ? td.destroyed : 0 };
}

function parseSeeds(s) {
  const [a, b] = s.split('-').map(Number);
  return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i);
}

async function main() {
  const missions = (process.env.MISSIONS ?? 'us_01,us_02,us_04,us_05,us_06,jp_06').split(',');
  const seeds = parseSeeds(process.env.SEEDS ?? '1-60');
  const hard = process.env.HARD === '1';
  const site = await serve(process.env.SITE);
  const browser = await chromium.launch();
  const cases = missions.flatMap((m) => seeds.flatMap((seed) => [false, true].map((off) => ({ m, seed, off }))));
  const res = await pool(cases, envNum('JOBS', 4), async (c) => {
    const q = `mission=${c.m}&seed=${c.seed}&historical&nostrike${hard ? '&hard' : ''}${c.off ? '&nodefense' : ''}`;
    const p = await openGame(browser, site.base, q);
    try {
      const r = await p.page.evaluate(night, { ...POLICIES[c.seed % POLICIES.length], seed: c.seed, secs: envNum('SECS', 420), frameMs: FRAME_MS, target: process.env.TARGET ?? '' });
      return { ...c, ...r, errors: p.errors.length };
    } finally { await p.ctx.close(); }
  });
  await browser.close(); await site.close();
  const pct = (a, b) => (b > 0 ? `${((100 * a) / b).toFixed(1)}%` : '—');
  const rows = [...BANDS.map(([lo, hi, label]) => ({ label, f: (r) => r >= lo && r < hi })), { label: '扇 4 本', p: true }, { label: '1 本ずつ', p: false }].map((x) => ({ ...x, fired: 0, shot: 0, phys: 0, lost: 0 }));
  const tot = { fired: 0, hitOff: 0, hitOn: 0, phys: 0, lost: 0, shot: 0 };
  console.log(`史実モード${hard ? '・ハード' : ''}${process.env.TARGET ? `・狙う艦 ${process.env.TARGET}` : ''}・seed ${seeds[0]}〜${seeds[seeds.length - 1]}（任務ごとに ${seeds.length} 夜 × 射撃なし／あり）`);
  console.log('| 任務 | 撃った本数（なし／あり） | 命中（不発を除く）なし → あり | 命中の差 | 銃撃で爆発（撃った本数の） | 当たるはずの魚雷 | うち銃撃で爆発 |');
  console.log('| --- | --- | --- | --- | --- | --- | --- |');
  for (const m of missions) {
    const off = res.filter((r) => r.m === m && r.off), on = res.filter((r) => r.m === m && !r.off);
    const cnt = (rs, k) => rs.reduce((a, r) => a + r.out.filter((x) => x === k).length, 0);
    const fired = (rs) => rs.reduce((a, r) => a + r.out.filter((x) => x !== 'none').length, 0);
    let phys = 0, lost = 0;
    for (const a of off) {
      const bo = on.find((r) => r.seed === a.seed);
      const fan = POLICIES[a.seed % POLICIES.length].fan;
      a.out.forEach((x, i) => {
        if (x !== 'hit' && x !== 'dud') return;
        const was = bo && bo.out[i] === 'shot';
        phys++; if (was) lost++;
        for (const row of rows) if (row.f ? row.f(a.range[i]) : row.p === fan) { row.phys++; if (was) row.lost++; }
      });
    }
    for (const r of on) {
      const fan = POLICIES[r.seed % POLICIES.length].fan;
      r.out.forEach((x, i) => { if (x === 'none') return; for (const row of rows) if (row.f ? row.f(r.range[i]) : row.p === fan) { row.fired++; if (x === 'shot') row.shot++; } });
    }
    const hOff = cnt(off, 'hit'), hOn = cnt(on, 'hit'), sh = cnt(on, 'shot');
    tot.fired += fired(on); tot.hitOff += hOff; tot.hitOn += hOn; tot.phys += phys; tot.lost += lost; tot.shot += sh;
    console.log(`| ${m}${hard ? '（ハード）' : ''} | ${fired(off)}／${fired(on)} | ${hOff} → ${hOn} | ${pct(hOff - hOn, hOff)} | ${sh}（${pct(sh, fired(on))}） | ${phys} | ${lost}（${pct(lost, phys)}） |`);
  }
  console.log(`| 計 | ${tot.fired} | ${tot.hitOff} → ${tot.hitOn} | ${pct(tot.hitOff - tot.hitOn, tot.hitOff)} | ${tot.shot}（${pct(tot.shot, tot.fired)}） | ${tot.phys} | ${tot.lost}（${pct(tot.lost, tot.phys)}） |`);
  console.log('| 発射の距離・撃ち方 | 撃った本数（あり） | 銃撃で爆発 | 当たるはずの魚雷 | うち銃撃で爆発 |');
  console.log('| --- | --- | --- | --- | --- |');
  for (const row of rows) console.log(`| ${row.label} | ${row.fired} | ${row.shot}（${pct(row.shot, row.fired)}） | ${row.phys} | ${row.lost}（${pct(row.lost, row.phys)}） |`);
  const errs = res.reduce((a, r) => a + r.errors, 0);
  console.log(`ページのエラー ${errs}`);
  process.exitCode = errs === 0 ? 0 : 1;
}

await main();
