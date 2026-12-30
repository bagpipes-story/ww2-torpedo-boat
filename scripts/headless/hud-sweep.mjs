// 戦闘の画面（v0.13.20）の置き方の網: 13 任務（と DAWN で夜明けの後）と殴り込みの面を、向きを変えながら通しで回し、0.25 秒ごとに hud-page.mjs の hudAudit で「画面の外の字・16 px より小さい字・
// 命令の板や端の印が押す物・札・互いに掛かる」を探す。3 回（0.75 秒）続いた物だけを数える（移っている間の一瞬は数えない）。物ごとの前の版との比べ（hud-ab）は画面を作り直すと使えないので、これが代わり。
// W=real は iPhone 15 のホーム画面のアプリそのまま（852 × 393 と左右の切り欠きの余白。海は余白まで広がり、論理幅は 1304）。
// 実行: SITE=<site> [W=1304,1280,1344,real] [LANGS=ja,en] [ONLY=us_02,raid14] [SECS=120] [SHOTDIR=<dir>] [JOBS=1] node scripts/headless/hud-sweep.mjs（外れた物があれば 1 で終わる）
import { mkdirSync } from 'node:fs';
import { FRAME_MS, chromium, envNum, openGame, pool, serve } from './lib.mjs';
import { HUD_KEEP, hudAudit } from './hud-page.mjs';

const VIEW = { 1304: { width: 712, height: 393 }, 1280: { width: 667, height: 375 }, 1344: { width: 734, height: 393 }, real: { width: 852, height: 393 } };
/** 頁に切り欠きの余白を付ける（読み込みの前に） */
const notched = (br) => ({ newContext: async (o) => { const ctx = await br.newContext(o); const open = ctx.newPage.bind(ctx); ctx.newPage = async () => { const p = await open(); await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 70, right: 70, top: 0, bottom: 21 } }); return p; }; return ctx; } });
const IDS = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05', 'jp_06'];
const RAIDS = [['raid1', 'raid=1&raidforce=1,0'], ['raid5', 'raid=5&raidforce=4,2'], ['raid10', 'raid=10&raidforce=8,4&airnow'], ['raid14', 'raid=14&raidforce=8,4&tiers=cl,ca,bb,av']];
const CASES = [...IDS.map((id) => ({ name: id, q: `mission=${id}&seed=2`, raid: false, turn: id === 'us_03' ? 100 : 20 })), ...['us_01', 'us_03', 'us_07'].map((id) => ({ name: `${id}dawn`, q: `mission=${id}&seed=1&dawn=15`, raid: false, turn: 100 })), ...RAIDS.map(([name, q]) => ({ name, q: `${q}&seed=1`, raid: true }))];

/** 頁の中: sec 秒ぶん進めながら見る。カメラの追従は描く時だけ進むので、描かないコマも preRender だけ呼ぶ */
function drive(o) {
  const hl = window.__hl;
  const ws = window.__game.scene.getScene(o.raid ? 'Raid' : 'Mission');
  const inp = ws.registry.get('inputState');
  const run = new Map();
  const found = new Map();
  const tm = ws.registry.get('boatTelemetry');
  let k = 0;
  let looks = 0;
  let turn = o.turn;
  let backS = 0;
  for (; k < o.secs * 60 && ws.sys.isActive(); k++) {
    const t = k / 60;
    inp.stickActive = !o.raid || t > 6;
    // 浅瀬が近ければ引き返す（座礁で任務が終わらない）
    if (backS > 0) backS -= 1 / 60;
    else if (tm && tm.shallowState) { turn += 170; backS = 7; }
    inp.headingDeg = (turn + (backS > 0 ? 0 : Math.floor(t / 14) * 100 + (t % 14) * 3)) % 360;
    inp.speed01 = backS > 0 ? 0.3 : Math.floor(t / 20) % 3 === 2 ? 0.25 : 0.95;
    inp.gunHeld = t % 12 > 8;
    if (k % 900 === 300) inp.fireTap = true;
    if (k % 2400 === 900) inp.smokeTap = true;
    if (k % 1500 === 1200) inp.switchTap = true;
    hl.frame(o.fm);
    if (!ws.sys.isActive()) break;
    if (k % 10 === 0) hl.render();
    else ws.cameras.main.preRender();
    if (k % 15 !== 14) continue;
    const r = window.__hudAudit(o.keep);
    if (!r) break;
    looks++;
    const now = new Set(r.bad.map((s) => s.replace(/[\d.]+/g, '#')));
    for (const key of [...run.keys()]) if (!now.has(key)) run.delete(key);
    for (const key of now) {
      const n = (run.get(key) ?? 0) + 1;
      run.set(key, n);
      if (n === 3) found.set(key, [...(found.get(key) ?? []), `${t.toFixed(1)} 秒 ${r.bad.find((s) => s.replace(/[\d.]+/g, '#') === key)}`]);
    }
  }
  return { secs: k / 60, looks, found: [...found.values()].map((v) => ({ n: v.length, first: v[0] })) };
}

const site = process.env.SITE;
if (!site) throw new Error('SITE=<site> が要る');
if (process.env.SHOTDIR) mkdirSync(process.env.SHOTDIR, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const jobs = (process.env.W ?? '1304').split(',').flatMap((w) => (process.env.LANGS ?? 'ja').split(',').flatMap((lang) => CASES.filter((c) => !only || only.includes(c.name)).map((c) => ({ ...c, w, lang }))));
const sv = await serve(site);
const browser = await chromium.launch();
let bad = 0;
await pool(jobs, envNum('JOBS', 1), async (c) => {
  const { page, ctx, errors } = await openGame(c.w === 'real' ? notched(browser) : browser, sv.base, `${c.q}${c.lang === 'en' ? '&lang=en' : ''}`, { viewport: VIEW[c.w], dpr: 1, raid: c.raid });
  page.setDefaultTimeout(0);
  try {
    await page.evaluate(`window.__hudAudit = ${hudAudit.toString()}`);
    const r = await page.evaluate(drive, { raid: c.raid, secs: envNum('SECS', 120), turn: envNum('TURN', c.turn ?? 20), fm: FRAME_MS, keep: HUD_KEEP });
    const ok = r.found.length === 0 && errors.length === 0;
    if (!ok) bad++;
    if (process.env.SHOTDIR) await page.screenshot({ path: `${process.env.SHOTDIR}/${c.name}-${c.w}-${c.lang}.png` });
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.name} W ${c.w} ${c.lang} ${r.secs.toFixed(0)} 秒・${r.looks} 回${errors.length ? ` 頁のエラー ${errors.length}: ${errors[0]}` : ''}${r.found.map((f) => `\n     ${f.n} 回 ${f.first}`).join('')}`);
  } finally {
    await ctx.close();
  }
});
await browser.close();
await sv.close();
console.log(`cases ${jobs.length} bad ${bad}`);
process.exitCode = bad === 0 ? 0 : 1;
