// 空襲下の退避（v0.6.11 S5。jp_03）の HUD の画面写し（spec-v0611-r2 §13 の S5 の追加の門）: W 1280・1560 × ノーマル・ハードで、模擬の台本（POLICY 既定 seq）を世界へ写して進め、
// もう一度来る編隊の予告し直し（S3b の U7）の始まりから AFTER 秒（既定 1・予告の行と中央の帯）と、さらに BOMB 秒（既定 14・2 回目の爆撃）の 2 つの所で止め、見張りを始めから押したまま（ズーム 0.5）撮る。
// 検査（v0.13.20 の画面）: 予告・落下・狙われた隊が「命令の板」か上の 1 行に出ている・板と上の 1 行と端の印が押す物・札・互いに掛からない・字は画面の内で 16 px 以上（hud-page.mjs の hudAudit）・
// 地図の上の隊の番号と札は画面上 24 px・20 px 以上（論理 px）・輪の半径。写しは SHOTDIR（既定は scratchpad の外に置かない＝必ず渡す）。
// 実行: SITE=<site> SHOTDIR=<dir> [SEED=1] [POLICY=seq] [AFTER=1] [BOMB=14] [W=1280,1560] [MODES=normal,hard] node scripts/headless/evac-hud.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { FRAME_MS, chromium, envNum, openGame, serve } from './lib.mjs';
import { HUD_KEEP, hudAudit } from './hud-page.mjs';
import { bundleEntry } from './world-vs-sim.mjs';

const site = process.env.SITE;
const dir = process.env.SHOTDIR;
if (!site || !dir) throw new Error('SITE=<site> SHOTDIR=<dir> が要る');
mkdirSync(dir, { recursive: true });
const code = await bundleEntry('wvs-evac-entry.mjs');
const sv = await serve(site);
const browser = await chromium.launch();
const widths = (process.env.W ?? '1280,1560').split(',').map(Number);
const modes = (process.env.MODES ?? 'normal,hard').split(',');
let bad = 0;
const all = [];
for (const width of widths)
  for (const mode of modes)
    for (const [tag, afterS] of [['announce', envNum('AFTER', 1)], ['bomb', envNum('AFTER', 1) + envNum('BOMB', 14)]]) {
      const hard = mode === 'hard';
      const seed = envNum('SEED', 1);
      const { page, ctx, errors } = await openGame(browser, sv.base, `mission=jp_03&seed=${seed}${hard ? '&hard' : ''}`, { width, dpr: 2 });
      try {
        await page.addScriptTag({ content: code });
        const r = await page.evaluate((o) => window.__wvsEvac.hudProbe(o), { seed, hard, policy: process.env.POLICY ?? 'seq', afterS, lookS: 999, frameMs: FRAME_MS, maxSteps: 240 * 60 });
        const shot = `${dir}/evac-${tag}-${mode}-w${width}.png`;
        await page.screenshot({ path: shot });
        const W = width;
        const v = [];
        const hud = await page.evaluate(`(${hudAudit.toString()})(${JSON.stringify(HUD_KEEP)})`);
        v.push(...hud.bad);
        const says = hud.texts.map((t) => t.text.replace(/\n/g, ' ')).filter((t) => !/@|FPS|->/.test(t)).join(' ｜ '); // 予告の帯・命令の板・上の 1 行・［任務］の行
        if (!/空襲|編隊|爆撃|落下|投下|転舵|隊/.test(says)) v.push(`予告も落下も出ていない「${says}」`);
        const nums = r.marks.filter((m) => !m.ring && /^[1-6×]$/.test(m.text));
        const labels = r.marks.filter((m) => !m.ring && m.text.includes('空き'));
        // 画面上の字の大きさ（字の px × 倍率 × 論理ズーム）: 隊の番号は ≥ 24 px（spec §10.4 の L4）、札は 20 px（ズームによらない）
        const minPx = Math.min(...nums.map((m) => m.px));
        const labelPx = Math.min(...labels.map((m) => m.px));
        if (!(minPx >= 24 - 0.01) || nums.length === 0) v.push(`番号の字 ${minPx.toFixed(1)} px（${nums.length} 個）`);
        if (!(labelPx >= 20 - 0.01) || labels.length === 0) v.push(`札の字 ${labelPx.toFixed(1)} px（${labels.length} 個）`);
        if (errors.length) v.push(`page errors ${errors.length}: ${errors[0]}`);
        if (v.length) bad++;
        const rings = r.marks.filter((m) => m.ring).map((m) => m.r.toFixed(0));
        console.log(`W ${W} ${mode.padEnd(6)} ${tag.padEnd(8)} t ${r.t.toFixed(1)}（予告し直し ${r.repassAtS.toFixed(1)} 秒）ズーム ${r.zoom.toFixed(3)} | 「${says}」| 輪 ${rings.join('・')}${v.length ? ` | NG ${v.join(' / ')}` : ' | OK'}`);
        console.log(`    2 行目の元の文「${r.says}」・番号 ${nums.map((m) => m.text).join('')}（字 ${minPx.toFixed(1)} px 以上・高さ ${Math.min(...nums.map((m) => m.h)).toFixed(1)} px）・札（${labelPx.toFixed(1)} px） ${labels.map((m) => m.text).join('／')}`);
        console.log(`    隊の段階 [${r.phases.join(',')}] 狙われている [${r.targeted.join(',')}] 操作中 ${r.control + 1} ・ 番号の色 ${nums.map((m) => `${m.text}${m.color}${m.bold ? '太' : ''}`).join(' ')}`);
        all.push({ W, mode, tag, ...r, shot, v });
      } finally {
        await ctx.close();
      }
    }
await browser.close();
await sv.close();
writeFileSync(`${dir}/evac-hud.json`, JSON.stringify(all, null, 1));
console.log(`shots ${all.length} bad ${bad}`);
process.exitCode = bad === 0 ? 0 : 1;
