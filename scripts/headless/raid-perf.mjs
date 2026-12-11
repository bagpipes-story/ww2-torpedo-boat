// 殴り込みの 16 隻の艦隊の重さ（v0.10.4 S3。11 面からの艦隊を艦の数と種類で伸ばす＝18 面は 16 隻）。column-perf.mjs の作法（偽の時計・固定ステップ・1 件ずつ新しいブラウザ）。
// 件: 10 面（11 隻）・15 面（16 隻）・18 面（16 隻・戦艦 6）を 8 隊＋駆逐艦 3・自動・seed 1 で開き、艦の探照灯が点くか 60 秒で窓を始め、WIN 秒の間 毎フレーム進めて描く。
// 記録: 進める（updateFrame＝headlessStep）と描く（render）の 1 フレームの ms の p95、Raid の画面の物の数の 30 秒ごとの最小（増えない＝漏れなし）・ページのエラー。
// 門: 18 面 / 10 面 の p95 の比（進める・進める＋描く）が LIMIT（既定 1.35）以下・画面の物が増えない・エラー 0。数はヘッドレスの相対値（iPhone の FPS は実機の確かめ）。
// 実行: SITE=<VITE_BASE=/ww2-torpedo-boat/ でビルドした site> [ROUNDS=3] [WIN=60] [LIMIT=1.35] [ONLY=10,18] node scripts/headless/raid-perf.mjs（終了コード 1 は門の ✗）
import { FRAME_MS, chromium, envNum, openGame, serve } from './lib.mjs';

const site = process.env.SITE;
if (!site) throw new Error('SITE=<site> が要る');
const ROUNDS = envNum('ROUNDS', 3);
const WIN = envNum('WIN', 60);
const LIMIT = envNum('LIMIT', 1.35);
const STAGES = (process.env.ONLY ?? '10,15,18').split(',').map(Number);

const q = (xs, p) => { if (xs.length === 0) return NaN; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const med = (xs) => q(xs, 0.5);
const f3 = (x) => (Number.isFinite(x) ? x.toFixed(3) : '—');

/** ページの中: 探照灯が点くか warmMaxS まで描かずに進め、窓の間は毎フレーム進めて描く */
function perfRun(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  const sc = hl.game().scene.getScene('Raid');
  for (let i = 0; i < o.warmMaxS * 60 && w.end === 0; i++) {
    hl.frame(o.frameMs);
    if (w.ships.some((s) => s.gunnery.light.on)) break;
  }
  const upd = [];
  const all = [];
  const mins = [];
  let cur = Infinity;
  let slotStart = w.nowS;
  const t0 = w.nowS;
  let lights = 0;
  let frames = 0;
  while (w.nowS - t0 < o.win && w.end === 0) {
    const a = performance.now();
    hl.frame(o.frameMs);
    const d1 = performance.now() - a;
    hl.render();
    const d2 = performance.now() - a;
    upd.push(d1);
    all.push(d2);
    frames++;
    for (const s of w.ships) if (s.gunnery.light.on) lights++;
    const n = sc.children.list.length;
    if (n < cur) cur = n;
    if (w.nowS - slotStart >= 30) {
      mins.push(cur);
      cur = Infinity;
      slotStart = w.nowS;
    }
  }
  if (Number.isFinite(cur)) mins.push(cur);
  return { ships: w.ships.length, frames, winS: w.nowS - t0, end: w.end, updP95: 0, allP95: 0, upd, all, mins, lightsPerFrame: lights / Math.max(1, frames) };
}

const srv = await serve(site);
let failed = 0;
const byStage = new Map(STAGES.map((s) => [s, { upd: [], all: [], errors: 0, grew: false, ships: 0, lights: [] }]));
try {
  for (let r = 0; r < ROUNDS; r++) {
    for (const stage of STAGES) {
      const browser = await chromium.launch();
      try {
        const { page, errors } = await openGame(browser, srv.base, `raid=${stage}&raidforce=8,3&doctrine=auto&seed=1`, { raid: true });
        const out = await page.evaluate(perfRun, { frameMs: FRAME_MS, warmMaxS: 60, win: WIN });
        const acc = byStage.get(stage);
        acc.upd.push(q(out.upd, 0.95));
        acc.all.push(q(out.all, 0.95));
        acc.errors += errors.length;
        acc.ships = out.ships;
        acc.lights.push(out.lightsPerFrame);
        for (let i = 1; i < out.mins.length; i++) if (out.mins[i] > out.mins[0]) acc.grew = true;
        console.log(`round ${r + 1} ${stage} 面: 艦 ${out.ships}・窓 ${out.winS.toFixed(1)} 秒（${out.frames} フレーム・決着 ${out.end}）・進める p95 ${f3(q(out.upd, 0.95))} ms・進める＋描く p95 ${f3(q(out.all, 0.95))} ms・探照灯/フレーム ${out.lightsPerFrame.toFixed(1)}・画面の物の最小 ${out.mins.join(' → ')}・エラー ${errors.length}${errors.length ? ` ${errors.slice(0, 2).join(' | ')}` : ''}`);
      } finally {
        await browser.close();
      }
    }
  }
} finally {
  await srv.close();
}
const base = byStage.get(STAGES[0]);
for (const stage of STAGES) {
  const a = byStage.get(stage);
  const ru = med(a.upd) / med(base.upd);
  const ra = med(a.all) / med(base.all);
  const gate = stage !== STAGES[0];
  const ok = (!gate || (ru <= LIMIT && ra <= LIMIT)) && !a.grew && a.errors === 0;
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${stage} 面（艦 ${a.ships}）: 進める p95 の中央 ${f3(med(a.upd))} ms（${STAGES[0]} 面の ${ru.toFixed(2)} 倍）・進める＋描く ${f3(med(a.all))} ms（${ra.toFixed(2)} 倍${gate ? `・門 ≤ ${LIMIT}` : ''}）・探照灯/フレーム ${med(a.lights).toFixed(1)}・画面の物 ${a.grew ? '増えた' : '増えない'}・エラー ${a.errors}`);
}
process.exitCode = failed > 0 ? 1 : 0;
