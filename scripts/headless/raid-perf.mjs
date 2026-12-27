// 殴り込みの 16 隻の艦隊の重さ（v0.10.4 S3。11 面からの艦隊を艦の数と種類で伸ばす＝18 面は 16 隻）。column-perf.mjs の作法（偽の時計・固定ステップ・1 件ずつ新しいブラウザ）。
// 件: 10 面（11 隻）・15 面（16 隻）・18 面（16 隻・戦艦 6）を 8 隊＋駆逐艦 3・自動・seed 1 で開き、艦の探照灯が点くか 60 秒で窓を始め、WIN 秒の間 毎フレーム進めて描く。
// 記録: 進める（updateFrame＝headlessStep）と描く（render）の 1 フレームの ms の p95、Raid の画面の物の数の 30 秒ごとの最小（増えない＝漏れなし）・ページのエラー。
// 門: 18 面 / 10 面 の p95 の比（進める・進める＋描く）が LIMIT（既定 1.35）以下・画面の物が増えない・エラー 0。数はヘッドレスの相対値（iPhone の FPS は実機の確かめ）。
// 実行: SITE=<VITE_BASE=/ww2-torpedo-boat/ でビルドした site> [ROUNDS=3] [WIN=60] [LIMIT=1.35] [ONLY=10,18] node scripts/headless/raid-perf.mjs（終了コード 1 は門の ✗）
// FIT=1（v0.13.9。友軍艦の追加装備 15 品の重さ）: FITSTAGE（既定 18）面・8 隊＋友軍艦 FITTIERS（既定 bb,bb,bb,bb＝両用砲の別の組が 4 つ）の同じ seed の夜を、追加装備 15 品だけ持たない頁
//   （前の強化はみな持つ）と全部持つ頁の 2 つで開き、CHUNK（既定 30）フレームずつ交互に「進める＋描く（最後に 1 画素読んで描き終わりを待つ）」。同じ瞬間の組の比なので、機械の混みに強い。
//   門: 組の比の中央（と全部の和の比）が FITLIMIT（既定 1.05）以下・物が増えない・エラー 0。見えている途中の閃光と水柱の枠を使い直した数も出す（systems/raid-art の枠 RAID_BATTERY_*_ADD の根拠）。
//   夜の中身（沈む艦）は装備で変わるので、窓は撃ち合いの始まりから FITWIN（既定 30）秒だけ見る。FITNULL=1 は両方の頁を装備なしにした組＝測り方のぶれ。「JS だけの比」は GL の命令の列が詰まった時の待ちも混じる＝目安。
import { readFileSync } from 'node:fs';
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

/** FIT=1 のページの中: 使い直した枠（まだ見えている閃光・水柱）を数える口を付け、撃ち合いの始まり（open_fire_s）まで描かずに進める */
function fitInit(o) {
  const hl = window.__hl;
  const w = hl.battle().w;
  const art = hl.game().scene.getScene('Raid').art;
  const f = (window.__fit = { flashCut: 0, splashCut: 0 });
  // v0.13.16: 砲口の火は火の道具箱のコマ送りのプール（空きを探す＝みな使っている時だけ使い直す）、水柱は systems/water-spouts の枠（順に回す）
  const guns = art.sparks.kit.guns;
  const spawn = guns.spawn.bind(guns);
  guns.spawn = (...a) => { if (guns.live >= guns.imgs.length) f.flashCut++; spawn(...a); };
  const sp = art.splashes.spouts;
  const play = sp.play.bind(sp);
  sp.play = (...a) => { if (sp.age[sp.next] !== Infinity) f.splashCut++; play(...a); };
  while (w.nowS < w.setup.rules.enemy.openFireS) hl.frame(o.frameMs);
  hl.render();
}
/** 1 組ぶん: n フレーム進めて描き、描き終わり（1 画素の読み）まで。js は描画の命令を積むまでの ms・ms は描き終わりまで */
function fitChunk(o) {
  const hl = window.__hl;
  const g = hl.game();
  const w = hl.battle().w;
  const gl = g.renderer.gl;
  const px = new Uint8Array(4);
  if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const a = performance.now();
  for (let i = 0; i < o.n; i++) {
    hl.frame(o.frameMs);
    hl.render();
  }
  const js = performance.now() - a;
  if (gl) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const art = g.scene.getScene('Raid').art;
  return { ms: performance.now() - a, js, objs: g.scene.getScene('Raid').children.list.length, end: w.end, afloat: w.allies.filter((x) => x.afloat).length, flashes: art.sparks.kit.guns.imgs.length, splashes: art.splashes.spouts.slots, ...window.__fit };
}

const srv = await serve(site);
let failed = 0;
if (process.env.FIT === '1') {
  const NEW = /^ally_(sonar|cic|warhead|flashless|star_shell|gun_reach|ready_ammo|pump|ship_aa|torpedo_hits|second_battery|power|cat_radar|cat_call|cat_bomb)$/;
  const ups = JSON.parse(readFileSync(new URL('../../data/store.json', import.meta.url), 'utf8')).allies.filter((a) => a.effect);
  const CASES = [['追加装備なし', ups.filter((a) => !NEW.test(a.effect.kind)).map((a) => a.id)], ['全部', ups.map((a) => a.id)]];
  const st = envNum('FITSTAGE', 18);
  const tiers = process.env.FITTIERS ?? 'bb,bb,bb,bb';
  const seed = envNum('SEED', 1);
  if (process.env.FITNULL === '1') CASES[1] = ['装備なし（2 つ目）', CASES[0][1]];
  const n = envNum('CHUNK', 30);
  const chunks = Math.round((envNum('FITWIN', 30) * 60) / n);
  const ratios = [];
  const jsRatios = [];
  const sum = [0, 0];
  let bad = 0;
  try {
    for (let r = 0; r < ROUNDS; r++) {
      const browser = await chromium.launch();
      try {
        const pages = [];
        for (const c of CASES) {
          const g = await openGame(browser, srv.base, `raid=${st}&raidforce=8,${tiers.split(',').length}&tiers=${tiers}&doctrine=auto&seed=${seed + r}&custom=${c[1].join(',')}`, { raid: true });
          await g.page.evaluate(fitInit, { frameMs: FRAME_MS });
          pages.push(g);
        }
        const first = [];
        let last = [];
        for (let k = 0; k < chunks; k++) {
          const res = [];
          for (const i of k % 2 === 0 ? [0, 1] : [1, 0]) res[i] = await pages[i].page.evaluate(fitChunk, { n, frameMs: FRAME_MS });
          if (res.some((x) => x.end !== 0)) break;
          if (k === 0) first.push(res[0].objs, res[1].objs);
          last = res;
          if (k === 0) continue; // 初めの組は絵の読み込みが混じる
          ratios.push(res[1].ms / res[0].ms);
          jsRatios.push(res[1].js / res[0].js);
          sum[0] += res[0].ms;
          sum[1] += res[1].ms;
        }
        const errs = pages.map((g) => g.errors.length);
        const grew = last.some((x, i) => x.objs > first[i]);
        if (grew || errs.some((x) => x > 0)) bad++;
        console.log(`round ${r + 1}（seed ${seed + r}）: 浮いている友軍艦 ${last.map((x) => x.afloat).join(' / ')}・物 ${last.map((x) => x.objs).join(' / ')}${grew ? '（増えた）' : ''}・使い直した枠 閃光 ${last.map((x) => `${x.flashCut}/${x.flashes}`).join(' と ')} 水柱 ${last.map((x) => `${x.splashCut}/${x.splashes}`).join(' と ')}・エラー ${errs.join(' / ')}・ここまでの組の比の中央 ${f3(med(ratios))}`);
      } finally {
        await browser.close();
      }
    }
  } finally {
    await srv.close();
  }
  const lim = envNum('FITLIMIT', 1.05);
  const ok = med(ratios) <= lim && sum[1] / sum[0] <= lim && bad === 0;
  console.log(`${ok ? '✓' : '✗'} ${st} 面（${tiers}）${CASES[1][0]} / ${CASES[0][0]}: 進める＋描く の組の比 中央 ${f3(med(ratios))}（25%〜75% ${f3(q(ratios, 0.25))}〜${f3(q(ratios, 0.75))}・${ratios.length} 組）・和の比 ${f3(sum[1] / sum[0])}・JS だけの比 ${f3(med(jsRatios))}（門 ≤ ${lim}）`);
  process.exit(ok ? 0 : 1);
}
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
