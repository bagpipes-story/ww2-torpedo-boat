// Briefing の本当の字の収まりと Result の本文の下端（v0.6.10 S7。spec-v0610 part 2 の S7「real headless wrap within its lines at W 1280/1560」「body bottom ≤ 592」）。
// - Briefing（v0.13.5 の出撃準備の画面。読み口と検査は brief-read.mjs＝塊の名で読み、本当の字の幅で 重なり・画面の端・16 px・右の柱・ボタンの縁 を見る）: jp_04（ノーマル・ハード・&noally）と
//   ほかの 12 任務（ノーマル・ハード）を W 1560・1280 で開く。A=<site>（v0.13.5 からのビルド）を渡せば同じ夜の A の文と塊ごとに比べ、違った塊を出す。
// - Result: jp_04 を台本（wvs-entry の POLICIES）で終わるまで遊び、Result の字（v0.13.6 から表の面と戦闘記録の両方。result-page.mjs）の下端が 600（ボタンの上端 608 − 8）以下で、
//   字が重ならず・余白と板の内・16 px 以上・どの行も描かれているかを見る。さらにその夜の材料を写して行のいちばん多い形（帰投せず・輪まで 800 m・乗員 3 名死傷・夜明けの後）に書き換えて Result を作り直し、同じ検査をする。
//   卯月の行（「卯月:」）と雷撃の行を出す。台本の秒（SECS）で終わらない夜は帰投の台本（home）に替えて終わるまで回す。SHOTDIR を渡せば jp_04 の Briefing を撮る。
// v0.6.11 S6: EVAC=1 は jp_03（空襲下の退避）だけ: Briefing（ノーマル・ハード × W）の検査と「夜明け」「（西）」なし、
//   Result は POLS（既定 bot,stay＝達成の夜と未達の夜）× SEEDS（既定 1）× ノーマル・ハード × W を wvs-evac-entry の resultRun（模擬の台本を世界へ）で終わるまで遊び、字の下端 ≤ 600・
//   重なりなし・「夜明け」なし・「（西）」なし。多い形（外で追撃・乗員の死傷・沈没）に作り直しても同じ。SHOTDIR に Briefing と Result（と多い形）を撮る。A は使わない。
// v0.8.0 S5（lead の L63）: US04=1 は us_04（ブラケット海峡の夜）だけ（brief-result-us04.mjs。Briefing の検査、Result の字の下端 ≤ 600）。
// v0.8.1 S4（lead の L63・L64）: US06=1 は us_06（オルモック湾の決着）だけ（brief-result-us06.mjs。Briefing の検査、Result の won・rammed の 2 夜の下端と見出し）。
// v0.8.2 S4（lead の L46・L47）: US05=1 は us_05（スリガオ海峡・最初の接触）だけ（brief-result-us05.mjs。Briefing の検査、Result の sent・relayed・none の 3 夜の下端 ≤ 600）。
// 実行: SITE=<B の site> [A=<A の site>] [SEEDS=1-6] [POLS=lure,near,late,east,hide,home] [W=1560,1280] [SECS=200] [SHOTDIR=<dir>] [TEXTS=1] [JOBS=3] [EVAC=1] [US04=1] [US06=1] [US05=1] node scripts/headless/brief-result.mjs
import { mkdirSync } from 'node:fs';
import { FRAME_MS, chromium, envNum, openGame, pool, serve } from './lib.mjs';
import { briefLine, briefTexts, readBrief } from './brief-read.mjs';
import { bundleEntry, parseSeeds } from './world-vs-sim.mjs';
import { mainUs04 } from './brief-result-us04.mjs';
import { mainUs06 } from './brief-result-us06.mjs';
import { mainUs05 } from './brief-result-us05.mjs';

/** 結果の画面の字の下端の上限（v0.13.6: ボタンの上端 608 − 8） */
const BODY_MAX_Y = 600;
const OTHER = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_05', 'jp_06'];

/** ページの中（v0.13.6）: Result が言っている行（見出しが先頭）。先頭の行に、表の面と戦闘記録の字の下端と違反（重なり・余白の外・16 px 未満・描かれていない行。result-page.mjs の resultFaults）を付ける */
function bodyRows() {
  const hl = window.__hl;
  const faults = hl.resultFaults();
  const head = window.__game.scene.getScene('Result').view.doc.headLine;
  const small = faults.filter((x) => / px$/.test(x)).length;
  return [head, ...hl.resultLines().filter((t) => t !== head)].map((text, i) => ({ text, sy: i < small ? 0.9 : 1, ...(i === 0 ? { faults, bottom: hl.resultBottom } : {}) }));
}

/** ページの中: 今の Result の材料を行のいちばん多い形に書き換えて作り直す */
function worstResult() {
  const g = window.__game;
  const s = g.scene.getScene('Result');
  const r = structuredClone(s.result); // NaN・Infinity を残す（JSON の写しは null にして Result の toFixed が落ちる）
  r.returned = false;
  r.ringDistM = 800;
  r.crewAlive = Math.max(1, r.crewTotal - 3);
  r.hpLeft = Math.max(1, r.hpLeft);
  if (r.dawn) { r.dawn.reached = true; r.dawn.caughtOutside = true; r.dawn.daylightS = Math.max(30, r.dawn.daylightS || 0); }
  g.scene.start('Result', r);
  for (let i = 0; i < 5; i++) window.__hl.frame(0);
}

/** 行の数・字の下端・違反の数（違反があれば中身を出す） */
function checkRows(rows) {
  const { faults, bottom } = rows[0];
  for (const f of faults) console.log(`    違反 ${f}`);
  return { n: rows.length, lastBottom: bottom, overlap: faults.length, ok: faults.length === 0 && bottom <= BODY_MAX_Y + 0.01 };
}

async function briefingCase(browser, base, c) {
  const q = `mission=${c.mission}&seed=${c.seed}${c.hard ? '&hard' : ''}${c.noally ? '&noally' : ''}`;
  const { page, ctx, errors } = await openGame(browser, base, q, { width: c.width });
  try {
    const r = await readBrief(page, { mission: c.mission, seed: c.seed, hard: c.hard });
    if (c.shotDir) {
      await page.evaluate(() => window.__hl.render());
      await page.screenshot({ path: `${c.shotDir}/briefing-${c.mission}${c.hard ? '-hard' : ''}${c.noally ? '-noally' : ''}-w${c.width}${c.tagA ?? ''}.png` });
    }
    return { r, errors };
  } finally {
    await ctx.close();
  }
}

async function resultCase(browser, base, code, c) {
  const q = `mission=jp_04&seed=${c.seed}${c.hard ? '&hard' : ''}`;
  const { page, ctx, errors } = await openGame(browser, base, q, { width: c.width });
  try {
    await page.addScriptTag({ content: code });
    let r;
    do r = await page.evaluate((o) => window.__wvs.probeRun(o), { policy: c.policy, maxSteps: Math.round(c.secs * 60), frameMs: FRAME_MS, shots: [], forceSink: false });
    while (!r.done);
    // 台本の秒で終わらない夜（hide・east は輪へ帰らない）は帰投の台本に替えて終わるまで（probeRun の歩数は夜を通して数える）
    if (r.reason === 'maxSteps') {
      do r = await page.evaluate((o) => window.__wvs.probeRun(o), { policy: 'home', maxSteps: Math.round(2 * c.secs * 60), frameMs: FRAME_MS, shots: [], forceSink: false });
      while (!r.done);
    }
    // 自艇の沈む絵（tween）は Phaser の TweenManager が壁の時計（Date.now）で進めるので、偽の時計の歩数だけでは終わらない。壁の時計で最大 60 秒、フレームを回しながら待つ
    let ok = false;
    for (let k = 0; k < 600 && !ok; k++) {
      ok = await page.evaluate((ms) => {
        for (let i = 0; i < 30 && !window.__hl.active('Result'); i++) { if (window.__hl.active('Mission')) window.__hl.steer(NaN, 0); window.__hl.frame(ms); }
        if (!window.__hl.active('Result')) return false;
        for (let i = 0; i < 5; i++) window.__hl.frame(ms);
        return true;
      }, FRAME_MS);
      if (!ok) await page.waitForTimeout(100);
    }
    if (!ok) return { error: 'Result が出ない', errors };
    const real = await page.evaluate(bodyRows);
    await page.evaluate(worstResult);
    const worst = await page.evaluate(bodyRows);
    return { real, worst, errors };
  } finally {
    await ctx.close();
  }
}

/** ページの中: jp_03 の Result を行のいちばん多い形（外で追撃・乗員 3 名死傷・沈没）に書き換えて作り直す */
function worstEvac() {
  const g = window.__game;
  const s = g.scene.getScene('Result');
  const r = structuredClone(s.result);
  r.returned = false;
  r.reason = 'air_strike';
  r.objectiveDone = false;
  r.crewAlive = Math.max(1, r.crewTotal - 3);
  r.hpLeft = Math.max(1, r.hpLeft);
  r.dawn.reached = true;
  r.dawn.caughtOutside = true;
  r.dawn.daylightS = Math.max(30, r.dawn.daylightS || 0);
  if (!r.dawn.strike || r.dawn.strike.waves === 0) r.dawn.strike = { waves: 3, bombs: 24, bombsAtEscort: 0, hitsPlayer: 2, hitsEscort: 0, damagePlayer: 40, dodgeS: [0.6, NaN, 1.2, 0.8, NaN, 0.5, 0.9, 1.1], vip: false };
  r.evac.settlePlace = 4;
  if (!r.evac.settleGroupJa) r.evac.settleGroupJa = '第1隊';
  if (Number.isNaN(r.evac.settleSurvivors)) r.evac.settleSurvivors = r.evac.survivors;
  g.scene.start('Result', r);
  for (let i = 0; i < 5; i++) window.__hl.frame(0);
  window.__hl.render();
}

async function evacResultCase(browser, base, code, c) {
  const { page, ctx, errors } = await openGame(browser, base, `mission=jp_03&seed=${c.seed}${c.hard ? '&hard' : ''}`, { width: c.width });
  try {
    await page.addScriptTag({ content: code });
    const r = await page.evaluate((o) => window.__wvsEvac.resultRun(o), { seed: c.seed, hard: c.hard, policy: c.policy, maxSteps: 600 * 60, frameMs: FRAME_MS });
    // 模擬の後は中立のまま Result まで（jp_04 の resultCase と同じ: 30 フレームずつ・100 ms おき＝沈む絵の tween の壁時計に合わせる。最大 60 秒）
    let ok = false;
    for (let k = 0; k < 600 && !ok; k++) {
      ok = await page.evaluate((ms) => {
        for (let i = 0; i < 30 && !window.__hl.active('Result'); i++) { if (window.__hl.active('Mission')) window.__hl.steer(NaN, 0); window.__hl.frame(ms); }
        if (!window.__hl.active('Result')) return false;
        for (let i = 0; i < 5; i++) window.__hl.frame(ms);
        window.__hl.render();
        return true;
      }, FRAME_MS);
      if (!ok) await page.waitForTimeout(100);
    }
    if (!ok) return { error: `Result が出ない（${JSON.stringify(r)}）`, errors };
    const tag = `jp03-${c.hard ? 'hard' : 'normal'}-${c.policy}-s${c.seed}-w${c.width}`;
    const real = await page.evaluate(bodyRows);
    const texts = await page.evaluate(() => window.__hl.texts('Result'));
    if (c.shotDir) await page.screenshot({ path: `${c.shotDir}/result-${tag}.png` });
    await page.evaluate(worstEvac);
    const worst = await page.evaluate(bodyRows);
    const worstTexts = await page.evaluate(() => window.__hl.texts('Result'));
    if (c.shotDir) await page.screenshot({ path: `${c.shotDir}/result-${tag}-worst.png` });
    return { r, real, worst, texts, worstTexts, errors };
  } finally {
    await ctx.close();
  }
}

async function mainEvac(siteB) {
  const widths = (process.env.W ?? '1560,1280').split(',').map(Number);
  const seeds = parseSeeds(process.env.SEEDS ?? '1');
  const pols = (process.env.POLS ?? 'bot,stay').split(',');
  const shotDir = process.env.SHOTDIR ?? '';
  if (shotDir) mkdirSync(shotDir, { recursive: true });
  const sB = await serve(siteB);
  const browser = await chromium.launch();
  let bad = 0;
  let errs = 0;
  const bc = [];
  for (const width of widths) for (const hard of [false, true]) bc.push({ mission: 'jp_03', hard, seed: 1, width, noally: false, shotDir });
  const bres = await pool(bc, envNum('JOBS', 3), async (c) => ({ c, b: await briefingCase(browser, sB.base, c) }));
  for (const { c, b } of bres) {
    errs += b.errors.length;
    const v = [...b.r.bad];
    if (b.r.texts.some((t) => t.text.includes('夜明け') || t.text.includes('（西）'))) v.push('「夜明け」か「（西）」がある');
    if (v.length > 0) bad++;
    console.log(briefLine(`W ${c.width} jp_03${c.hard ? '&hard' : ''}`, b.r, v, b.errors.length));
    if (process.env.TEXTS === '1') console.log(briefTexts(b.r));
  }
  const code = await bundleEntry('wvs-evac-entry.mjs');
  const rc = [];
  for (const width of widths) for (const hard of [false, true]) for (const seed of seeds) for (const policy of pols) rc.push({ width, hard, seed, policy, shotDir });
  const rres = await pool(rc, envNum('JOBS', 3), async (c) => ({ c, r: await evacResultCase(browser, sB.base, code, c) }));
  let maxB = 0;
  let maxW = 0;
  for (const { c, r } of rres) {
    const tag = `Result W ${c.width} jp_03 ${c.hard ? 'hard  ' : 'normal'} seed ${c.seed} ${c.policy.padEnd(5)}`;
    errs += r.errors.length;
    if (r.error) { bad++; console.log(`${tag} ERROR ${r.error}`); continue; }
    const a = checkRows(r.real);
    const w = checkRows(r.worst);
    maxB = Math.max(maxB, a.lastBottom);
    maxW = Math.max(maxW, w.lastBottom);
    const word = [...r.texts, ...r.worstTexts].filter((t) => t.includes('夜明け') || t.includes('（西）'));
    const scaled = [...r.real, ...r.worst].filter((x) => Math.abs(x.sy - 1) > 1e-9).length;
    if (!a.ok || !w.ok || word.length > 0) bad++;
    console.log(`${tag} 模擬 ${r.r.simEnd} ${r.r.simT.toFixed(1)} 秒 残存 ${r.r.survivors} 達成 ${r.r.achieved} | 行 ${a.n} 下端 ${a.lastBottom.toFixed(1)} 重なり ${a.overlap} | 多い形 ${w.n} 行 下端 ${w.lastBottom.toFixed(1)} 重なり ${w.overlap} | 縮めた行 ${scaled} | 「夜明け」「（西）」 ${word.length} | page errors ${r.errors.length}`);
    for (const x of r.real) console.log(`    ${x.text}`);
  }
  await browser.close();
  await sB.close();
  console.log(`jp_03: Briefing ${bres.length} 件・Result ${rres.length} 夜（多い形も）: 本文の下端の最大 ${maxB.toFixed(1)}・多い形 ${maxW.toFixed(1)}（上限 ${BODY_MAX_Y}）・page errors ${errs}・違反 ${bad}`);
  process.exitCode = errs === 0 && bad === 0 ? 0 : 1;
}

async function main() {
  const siteB = process.env.SITE;
  if (siteB && process.env.EVAC === '1') return mainEvac(siteB);
  if (siteB && (process.env.US04 === '1' || process.env.US06 === '1' || process.env.US05 === '1')) return (process.env.US05 === '1' ? mainUs05 : process.env.US06 === '1' ? mainUs06 : mainUs04)(siteB, { bodyRows, worstResult, checkRows, BODY_MAX_Y, chromium, openGame, serve, FRAME_MS, mkdirSync });
  if (!siteB) throw new Error('SITE=<ビルドした site> が要る');
  const siteA = process.env.A ?? '';
  const widths = (process.env.W ?? '1560,1280').split(',').map(Number);
  const seeds = parseSeeds(process.env.SEEDS ?? '1-6');
  const pols = (process.env.POLS ?? 'lure,near,late,east,hide,home').split(',');
  const sB = await serve(siteB);
  const sA = siteA ? await serve(siteA) : null;
  const browser = await chromium.launch();
  let bad = 0;
  let errs = 0;
  // Briefing
  const bc = [];
  for (const width of widths) for (const hard of [false, true]) {
    bc.push({ mission: 'jp_04', hard, seed: 1, width, noally: false });
    bc.push({ mission: 'jp_04', hard, seed: 1, width, noally: true });
    for (const m of OTHER) bc.push({ mission: m, hard, seed: 1, width, noally: false });
  }
  const shotDir = process.env.SHOTDIR ?? '';
  if (shotDir) mkdirSync(shotDir, { recursive: true });
  const bres = await pool(bc, envNum('JOBS', 3), async (c) => ({ c, b: await briefingCase(browser, sB.base, { ...c, shotDir: c.mission === 'jp_04' ? shotDir : '' }), a: sA && !c.noally ? await briefingCase(browser, sA.base, c) : null }));
  for (const { c, b, a } of bres) {
    errs += b.errors.length + (a ? a.errors.length : 0);
    const tag = `W ${c.width} ${c.mission}${c.hard ? '&hard' : ''}${c.noally ? '&noally' : ''}`;
    const v = [...b.r.bad];
    // jp_04 の卯月の句は敵の識別表の下（いない夜は無い）・帰投の輪で待てる句は一言の行の 1 つ
    if (c.mission === 'jp_04' && b.r.blocks['brief-enemy']?.text.replace(/\s/g, '').includes('卯月') === c.noally) v.push('卯月の句');
    if (c.mission === 'jp_04' && !b.r.blocks['brief-notes']?.text.includes('帰投の輪で待てる')) v.push('帰投の輪の句');
    if (v.length > 0) bad++;
    const diff = a ? Object.keys({ ...a.r.blocks, ...b.r.blocks }).filter((n) => a.r.blocks[n]?.text !== b.r.blocks[n]?.text) : [];
    console.log(`${briefLine(tag, b.r, v, b.errors.length)}${a ? ` | A と違う塊 [${diff.join(',')}]` : ''}`);
    if (process.env.TEXTS === '1') console.log(briefTexts(b.r));
    else if (a && c.width === widths[0]) for (const n of diff) console.log(`    B「${(b.r.blocks[n]?.text ?? '(なし)').replace(/\n/g, '⏎')}」\n    A「${(a.r.blocks[n]?.text ?? '(なし)').replace(/\n/g, '⏎')}」`);
  }
  // Result
  const code = await bundleEntry();
  const rc = [];
  for (const width of widths) for (const hard of [false, true]) for (const seed of seeds) rc.push({ width, hard, seed, policy: pols[(seed - 1) % pols.length], secs: envNum('SECS', 200) });
  const rres = await pool(rc, envNum('JOBS', 3), async (c) => ({ c, r: await resultCase(browser, sB.base, code, c) }));
  let maxB = 0;
  let maxW = 0;
  for (const { c, r } of rres) {
    const tag = `Result W ${c.width} ${c.hard ? 'hard  ' : 'normal'} seed ${String(c.seed).padStart(2)} ${c.policy.padEnd(5)}`;
    errs += r.errors.length;
    if (r.error) { bad++; console.log(`${tag} ERROR ${r.error}`); continue; }
    const a = checkRows(r.real);
    const w = checkRows(r.worst);
    maxB = Math.max(maxB, a.lastBottom);
    maxW = Math.max(maxW, w.lastBottom);
    if (!a.ok || !w.ok) bad++;
    const ally = r.real.find((x) => x.text.startsWith('卯月:'));
    const log = r.real.find((x) => x.text.startsWith('雷撃:'));
    console.log(`${tag} 行 ${a.n} 下端 ${a.lastBottom.toFixed(1)} 重なり ${a.overlap} | 多い形 ${w.n} 行 下端 ${w.lastBottom.toFixed(1)} 重なり ${w.overlap} | page errors ${r.errors.length}`);
    console.log(`    ${log ? log.text : '(雷撃の行なし)'}\n    ${ally ? ally.text : '(卯月の行なし)'}`);
  }
  await browser.close();
  await sB.close();
  if (sA) await sA.close();
  console.log(`Briefing ${bres.length} 件・Result ${rres.length} 夜（多い形も）: 本文の下端の最大 ${maxB.toFixed(1)}・多い形 ${maxW.toFixed(1)}（上限 ${BODY_MAX_Y}）・page errors ${errs}・違反 ${bad}`);
  process.exitCode = errs === 0 && bad === 0 ? 0 : 1;
}

await main();
