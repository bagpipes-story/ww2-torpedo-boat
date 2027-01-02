// 殴り込みモード（v0.10.1 S1a）の戦闘の煙の試し（ヘッドレス。lib.mjs の偽の時計・固定ステップ）: ?debug&raid=<面> で開き、件ごとに回してページのエラー・世界の記録・HUD の文を出す。
//   auto   全戦力（data の上限。v0.10.3 から 4 隊＋駆逐艦 3・v0.10.3 IP1 から 8 隊＋駆逐艦 3）・自動・seed 1 を決着まで（描かない）。update（headlessStep）の 1 フレームの ms・決着の記録・夜の終わりの板の文。もう一度（同じ値で同じ夜）とタイトルへも試す。
//   manual 2 隊・強襲・seed 2: スティックで第 1 隊を旗艦へ全速で寄せ（人の操縦になる）、1,800 m の内で扇 2 本を撃って背を向け、30 秒後にタップで 1 本ずつ（戦える艇ごとに 2＋1 本）。
//          その 5 秒後に機銃を 1.5 秒押す（閃光の艇と、見えている曳光弾 tex-gun-tracer の数）。第 2 隊は方針のまま。
//   switch ［切替］で第 2 隊へ（第 1 隊は方針に戻る）・Tab の代わりに switchTap。一時停止（Raid が止まり Pause の左下が「出撃をやめる」）→ 再開。
//   markers 全戦力（8 隊＋駆逐艦 3）の自動と包囲連携・seed 1 を決着まで回し、10 フレームおきに出ている端の印（旗艦・隊）の丸と距離の字の箱が互いに重ならないか（v0.10.3 IP2:
//          ui/marker-field の置き場。実機の画面写しで「第2隊」「第8隊」が重なった）。
//   fit    v0.13.9 の友軍艦の追加装備: 10 面・8 隊＋駆逐艦・軽巡・重巡・水上機母艦（&tiers）・&custom=all の夜を決着まで回し、知らせ 3 つ（転舵・星弾・旗艦を照らした）が出て、星弾の光・金色の光・
//          水中聴音の輪・VT 信管の炸裂が 1 度は見え、夜の終わりの板に「装備:」の行があって板の高さが 8 行の時と同じか。同じ夜を装備なしでも回し、新しい絵の物が 1 つも無く「装備:」の行が無いか。
//   shots  SHOTDIR がある時だけ: 全戦力・自動・seed 1 を毎フレーム描きながら（ズーム 0.32＝見張りの引き）、旗艦に一番近い隊へ乗り換えて見る。engaged（探照灯と砲弾）・hit（魚雷の命中
//          ＝HUD の 3 行目の出来事）・end（夜の終わりの板）の 3 枚（W × 720・dpr 1。名前は raid-<場面>-w<W>.png）と、描く 1 フレームの ms。EVERY=n は撮るまでの間を n フレームに 1 回だけ描く
//          （速い。カメラの追いかけは描く時だけ進むので、engaged は撮る前に 30 回描いて寄せ切る。hit の後の 14 フレームと決着の後は今のまま。既定 1＝毎フレーム）。
// 実行: SITE=<VITE_BASE=/ww2-torpedo-boat/ でビルドした site> [SHOTDIR=<dir>] [STAGE=1] [W=1560|1280] [EVERY=1] [CASES=auto,manual,switch,markers,fit,shots] node scripts/headless/raid-smoke.mjs（終了コード 1 は失敗あり）
import { mkdirSync, writeFileSync } from 'node:fs';
import { FRAME_MS, chromium, openGame, serve } from './lib.mjs';

const site = process.env.SITE;
if (!site) throw new Error('SITE=<site> が要る');
const shotDir = process.env.SHOTDIR ?? '';
const stage = Number(process.env.STAGE ?? 1);
const cases = (process.env.CASES ?? 'auto,manual,switch,markers,fit,shots').split(',');
/** 画面（CSS px・dpr 1）: W=1560（iPhone 15 の論理幅）か W=1280（iPhone SE・16:9）。高さ 720＝論理の 1 px が 1 CSS px */
const VIEW = { width: Number(process.env.W ?? 1560), height: 720 };
/** 撮るまでの間に描くフレームの間隔（shots） */
const EVERY = Math.max(1, Number(process.env.EVERY ?? 1));
let failed = 0;
const check = (ok, msg) => {
  console.log(`${ok ? '✓' : '✗'} ${msg}`);
  if (!ok) failed++;
};

/** 決着まで描かずに回す（update の ms も） */
function runToEnd(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  let k = 0;
  let sum = 0;
  let max = 0;
  for (; k < o.maxFrames && w.end === 0; k++) {
    const a = performance.now();
    hl.frame(o.frameMs);
    const d = performance.now() - a;
    sum += d;
    if (d > max) max = d;
  }
  for (let i = 0; i < o.tailFrames; i++) hl.frame(o.frameMs);
  const endPanel = hl.game().scene.getScene('RaidHud').endPanel;
  const hudTexts = [...hl.texts('RaidHud'), ...(endPanel ? endPanel.lines : [])]; // 夜の終わりの画面の字は入れ子（v0.13.20）
  return {
    frames: k, end: w.end, endS: Math.round(w.endS * 1000) / 1000, steps: w.steps, fired: w.torpedoesFired, hits: w.torpedoHits, flagHits: w.flagshipHits, shotDown: w.torpedoesShotDown,
    escortsSunk: w.escortsSunk, boatsSunk: w.boats.filter((x) => !x.afloat).length, alliesSunk: w.allies.filter((x) => !x.afloat).length, events: b.events.seq, boarded: b.boarded,
    updAvgMs: Math.round((sum / Math.max(1, k)) * 1000) / 1000, updMaxMs: Math.round(max * 100) / 100, hudTexts,
  };
}

/** 第 1 隊を旗艦へ寄せて扇・背を向けて 30 秒・タップ（人の操縦）。第 2 隊は方針のまま */
function manualRun(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  const input = hl.game().registry.get('inputState');
  const sq = w.squads[0];
  let firedAt = -1;
  let tapAt = -1;
  let beforeTap = -1;
  let gunAt = -1;
  let gunFlash = 0;
  let tracers = 0;
  const raid = hl.raid();
  const log = [];
  for (let k = 0; k < o.maxFrames && w.end === 0; k++) {
    const lead = sq.boats.find((x) => x.afloat && !x.gone);
    if (!lead) break;
    const f = w.ships[0].state;
    const d = Math.hypot(f.x - lead.state.x, f.y - lead.state.y);
    input.stickActive = true;
    input.speed01 = 1;
    if (firedAt < 0) input.headingDeg = hl.bearing(lead.state.x, lead.state.y, f.x, f.y);
    else input.headingDeg = hl.bearing(f.x, f.y, lead.state.x, lead.state.y);
    if (firedAt < 0 && d < o.fireM) {
      input.fireSalvoCount = 2;
      input.fireSalvoSpreadDeg = 4;
      firedAt = w.nowS;
      log.push(`扇 t ${w.nowS.toFixed(1)} 距離 ${Math.round(d)} m`);
    }
    if (firedAt >= 0 && tapAt < 0 && w.nowS > firedAt + 30) {
      input.fireTap = true;
      tapAt = w.nowS;
      beforeTap = sq.fired;
      log.push(`タップ t ${w.nowS.toFixed(1)}`);
    }
    if (tapAt >= 0 && gunAt < 0 && w.nowS > tapAt + 5) {
      input.gunHeld = true;
      gunAt = w.nowS;
      log.push(`機銃 t ${w.nowS.toFixed(1)}`);
    }
    hl.frame(o.frameMs);
    if (gunAt >= 0 && input.gunHeld) {
      gunFlash = Math.max(gunFlash, sq.boats.filter((x) => x.afloat && !x.gone && x.flashLeftS > 0).length);
      tracers = Math.max(tracers, raid.children.list.filter((x) => x.texture && x.texture.key === 'tex-gun-tracer' && x.visible).length);
      if (w.nowS > gunAt + 1.5) input.gunHeld = false;
    }
    if (tapAt >= 0 && w.nowS > tapAt + 20) break;
  }
  input.gunHeld = false;
  input.stickActive = false;
  input.headingDeg = NaN;
  input.speed01 = 0;
  return { manual0: sq.manual, manual1: w.squads[1].manual, fired0: sq.fired, beforeTap, hits0: sq.hits, fired1: w.squads[1].fired, left0: sq.boats.map((x) => x.torpedoesLeft), gunFlash, tracers, nowS: w.nowS, end: w.end, log, hud: hl.texts('RaidHud') };
}

/** ［切替］と一時停止 */
function switchRun(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  const input = hl.game().registry.get('inputState');
  const out = {};
  for (let i = 0; i < 120; i++) hl.frame(o.frameMs);
  input.fireTap = true; // 第 1 隊を人の操縦に
  hl.frame(o.frameMs);
  out.before = [b.boarded, w.squads[0].manual];
  input.switchTap = true;
  hl.frame(o.frameMs);
  hl.frame(o.frameMs);
  out.after = [b.boarded, w.squads[0].manual, w.squads[1].manual];
  out.squadNo = hl.game().registry.get('hudView').squadNo; // 札の隊の番号
  const hud = hl.game().scene.getScene('RaidHud');
  hud.pause.open();
  for (let i = 0; i < 5; i++) hl.frame(o.frameMs);
  out.paused = [hl.game().scene.isPaused('Raid'), hl.active('Pause')];
  out.pauseTexts = hl.texts('Pause');
  const steps = w.steps;
  for (let i = 0; i < 30; i++) hl.frame(o.frameMs);
  out.frozen = w.steps === steps;
  hl.game().scene.getScene('Pause').leave(false);
  for (let i = 0; i < 30; i++) hl.frame(o.frameMs);
  out.resumed = [hl.active('Raid'), hl.active('Pause'), w.steps > steps];
  return out;
}

/** 夜の終わりの板の「もう一度」（同じ値で同じ夜）と「タイトルへ」 */
function retryRun(o) {
  const hl = window.__hl;
  const first = hl.battle();
  first.request = 1;
  for (let i = 0; i < 5; i++) hl.frame(o.frameMs);
  const b = hl.battle();
  const fresh = b !== first && b.w.nowS < 1 && hl.active('RaidHud');
  for (let i = 0; i < o.frames && b.w.end === 0; i++) hl.frame(o.frameMs);
  const same = b.w.end === first.w.end && b.w.endS === first.w.endS && b.w.torpedoesFired === first.w.torpedoesFired;
  b.request = 2;
  for (let i = 0; i < 5; i++) hl.frame(o.frameMs);
  return { fresh, same, title: hl.active('Title'), raid: hl.active('Raid'), raidHud: hl.active('RaidHud') };
}

/** 端の印の重なり（v0.10.3 IP2）: 決着まで回し、10 フレームおきに出ている印の矢印とラベルの箱が互いに重なる組を数える */
function markersRun(o) {
  const hl = window.__hl;
  const w = hl.battle().w;
  const mk = hl.game().scene.getScene('RaidHud').markers;
  const ms = [mk.flag, ...mk.squads];
  /** 印の箱（丸・矢印・距離の字。ui/edge-marker の refresh が置き場に渡す物の内側）。場所を替えて薄い間は数えない */
  const boxOf = (m) => { const k = m.size; const up = m.over && m.showM ? 38 : 26; const down = !m.over && m.showM ? 38 : 25; const w = m.showM ? 25 : 23; return { x0: m.shownX - w * k, x1: m.shownX + w * k, y0: m.shownY - up * k, y1: m.shownY + down * k }; };
  const solid = (m) => m.isShown && m.moveA > 0.7; // 描かずに回すので濃さは見ない（置き場は毎フレーム決まった所）
  const hit = (p, q) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1;
  let samples = 0;
  let overlaps = 0;
  let shownMax = 0;
  const bad = [];
  for (let k = 0; k < o.maxFrames && w.end === 0; k++) {
    hl.frame(o.frameMs);
    if (k % 10 !== 0) continue;
    const shown = ms.filter(solid).length;
    if (shown < 2) continue;
    samples++;
    shownMax = Math.max(shownMax, shown);
    for (let i = 0; i < ms.length; i++) {
      for (let j = i + 1; j < ms.length; j++) {
        if (!solid(ms[i]) || !solid(ms[j])) continue;
        const A = boxOf(ms[i]);
        const B = boxOf(ms[j]);
        if (hit(A, B)) {
          overlaps++;
          if (bad.length < 6) bad.push(`t ${w.nowS.toFixed(1)} ${i === 0 ? '旗艦' : `第${i}隊`}-第${j}隊 (${Math.round(ms[i].shownX)},${Math.round(ms[i].shownY)})(${Math.round(ms[j].shownX)},${Math.round(ms[j].shownY)})`);
        }
      }
    }
  }
  return { samples, overlaps, shownMax, bad, end: w.end, squads: w.squads.length };
}

/** v0.13.9: 友軍艦の追加装備の夜。決着まで描かずに回し、新しい知らせの数・新しい絵が見えたフレームの数・夜の終わりの板の行と高さを返す（絵の持ち主は raid-scene の art・air） */
function fitRun(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  const sc = hl.raid();
  const stars = sc.art.stars;
  const sonar = sc.art.sonar;
  const vt = sc.air ? sc.air.vt : null;
  const on = (list) => list.some((g) => g.visible);
  const seen = { star: 0, call: 0, sonar: 0, vt: 0 };
  const events = {};
  let seq = b.events.seq;
  for (let k = 0; k < o.maxFrames && w.end === 0; k++) {
    hl.frame(o.frameMs);
    while (seq < b.events.seq) {
      const kind = b.events.kind[seq % b.events.kind.length];
      events[kind] = (events[kind] ?? 0) + 1;
      seq++;
    }
    if (stars) {
      const last = stars.call >= 0 ? stars.glows.length - 1 : stars.glows.length;
      if (on(stars.glows.slice(0, last))) seen.star++;
      if (stars.call >= 0 && stars.glows[last].visible) seen.call++;
    }
    if (sonar && on(sonar.rings)) seen.sonar++;
    if (vt && on(vt.puffs)) seen.vt++;
  }
  for (let i = 0; i < o.tailFrames; i++) hl.frame(o.frameMs);
  const p = hl.game().scene.getScene('RaidHud').endPanel;
  return { end: w.end, endS: w.endS, counts: [w.sonarTurns, w.starShells, w.shipAaDowned, w.flagWarheadExtra, w.cats ? w.cats.flagCalls : 0], seen, events, views: [!!stars, !!sonar, !!vt], lines: p ? p.lines : [] };
}

/** 描きながら回し、3 つの場面で止める（返すのは場面の名と、その時の HUD の文）。撮るのは呼ぶ側。乗る隊は旗艦に一番近い隊（乗るだけ＝方針のまま。世界は変わらない） */
function shotStep(o) {
  const hl = window.__hl;
  const b = hl.battle();
  const w = b.w;
  const cam = hl.raid().cameras.main;
  const input = hl.game().registry.get('inputState');
  input.zoomRequest = o.zoom;
  const leadOf = (sq) => sq.boats.find((x) => x.afloat && !x.gone) ?? null;
  const distF = (l) => (l ? Math.hypot(l.state.x - w.ships[0].state.x, l.state.y - w.ships[0].state.y) : Infinity);
  const inView = (x, y) => { const v = cam.worldView; return x > v.x + v.width * 0.08 && x < v.right - v.width * 0.08 && y > v.y + v.height * 0.12 && y < v.bottom - v.height * 0.08; };
  let renderSum = 0;
  let renders = 0;
  const render = () => { const a = performance.now(); hl.render(); renderSum += performance.now() - a; renders++; };
  for (let k = 0; k < o.maxFrames; k++) {
    if (w.end !== 0) {
      for (let i = 0; i < o.tailFrames; i++) {
        hl.frame(o.frameMs);
        if (i % 6 === 0) render();
      }
      for (let i = 0; i < 3; i++) render();
      return { at: 'end', t: w.nowS, renderAvgMs: renderSum / Math.max(1, renders), hud: hl.texts('RaidHud') };
    }
    if (k % 30 === 0) {
      let best = -1;
      let bd = Infinity;
      for (const sq of w.squads) {
        const d = distF(leadOf(sq));
        if (d < bd) { bd = d; best = sq.index; }
      }
      const cd = b.boarded >= 0 ? distF(leadOf(w.squads[b.boarded])) : Infinity;
      if (best >= 0 && best !== b.boarded && cd - bd > 200) input.switchTap = true;
    }
    const seq = b.events.seq;
    hl.frame(o.frameMs);
    if (k % o.every === 0) render();
    const cur = b.boarded >= 0 ? leadOf(w.squads[b.boarded]) : null;
    if (!o.done.includes('engaged') && w.nowS > 20 && distF(cur) < 3600) {
      let lights = 0;
      let shells = 0;
      let shipsInView = 0;
      for (const s of w.ships) {
        if (s.gunnery.light.on) lights++;
        for (const sh of s.gunnery.shells) if (sh.active) shells++;
        if (!s.sinking && inView(s.state.x, s.state.y)) shipsInView++;
      }
      if (lights >= 1 && shells >= 4 && shipsInView >= 2) {
        for (let i = 0; i < 3; i++) render();
        if (o.every > 1) for (let i = 0; i < 30; i++) render(); // 間引いた時はカメラを寄せ切る（世界は進めない）
        return { at: 'engaged', t: w.nowS, lights, shells, shipsInView, renderAvgMs: renderSum / Math.max(1, renders), hud: hl.texts('RaidHud') };
      }
    }
    if (!o.done.includes('hit') && b.events.seq !== seq) {
      const i = (b.events.seq - 1) % b.events.kind.length;
      const kind = b.events.kind[i];
      // 魚雷の命中（旗艦 1・護衛 3）が画面の内で
      const ship = kind === 1 ? 0 : kind === 3 ? b.events.a[i] : -1;
      if (ship >= 0 && inView(w.ships[ship].state.x, w.ships[ship].state.y)) {
        for (let j = 0; j < 14; j++) {
          hl.frame(o.frameMs);
          render();
        }
        return { at: 'hit', t: w.nowS, kind, renderAvgMs: renderSum / Math.max(1, renders), hud: hl.texts('RaidHud') };
      }
    }
  }
  return { at: 'timeout', t: w.nowS };
}

const sv = await serve(site);
const browser = await chromium.launch();
const out = {};
try {
  if (cases.includes('auto')) {
    const { page, ctx, errors } = await openGame(browser, sv.base, `raid=${stage}&seed=1`, { raid: true, viewport: VIEW });
    const r = await page.evaluate(runToEnd, { maxFrames: 60 * 60 * 10, frameMs: FRAME_MS, tailFrames: 240 });
    out.auto = { ...r, errors };
    console.log('auto', JSON.stringify({ ...r, hudTexts: undefined }));
    console.log('  HUD', JSON.stringify(r.hudTexts));
    check(errors.length === 0, `auto: ページのエラー 0（${errors.length}）`);
    check(r.end !== 0, `auto: 決着（end ${r.end}・${r.endS} 秒）`);
    check(r.hudTexts.some((t) => /^(勝利|夜明け|魚雷を撃ち尽くした|全滅)/.test(t)), 'auto: 夜の終わりの板の題');
    const rr = await page.evaluate(retryRun, { frameMs: FRAME_MS, frames: 60 * 60 * 10 });
    out.retry = rr;
    console.log('retry', JSON.stringify(rr));
    check(rr.fresh && rr.same, 'もう一度: 新しい戦闘・同じ値で同じ夜');
    check(rr.title && !rr.raid && !rr.raidHud, 'タイトルへ: Title・Raid と RaidHud は止まる');
    check(errors.length === 0, `auto: もう一度とタイトルへの後もページのエラー 0（${errors.length}）`);
    await ctx.close();
  }
  if (cases.includes('manual')) {
    const { page, ctx, errors } = await openGame(browser, sv.base, `raid=${stage}&raidforce=2,0&doctrine=assault&seed=2`, { raid: true, viewport: VIEW });
    const r = await page.evaluate(manualRun, { maxFrames: 60 * 60 * 5, frameMs: FRAME_MS, fireM: 1800 });
    out.manual = { ...r, errors };
    console.log('manual', JSON.stringify(r));
    check(errors.length === 0, `manual: ページのエラー 0（${errors.length}）`);
    check(r.manual0 && !r.manual1, 'manual: 第 1 隊は人の操縦・第 2 隊は方針のまま');
    check(r.beforeTap >= 2 && r.fired0 > r.beforeTap, `manual: 第 1 隊が扇（${r.beforeTap} 本）とタップ（${r.fired0 - r.beforeTap} 本）を撃った（残り ${r.left0.join('/')}）`);
    check(r.gunFlash >= 1 && r.tracers >= 1, `manual: 機銃を押している間は閃光（${r.gunFlash} 隻）と曳光弾（${r.tracers} 発）`);
    await ctx.close();
  }
  if (cases.includes('switch')) {
    const { page, ctx, errors } = await openGame(browser, sv.base, `raid=${stage}&raidforce=3,1&seed=3`, { raid: true, viewport: VIEW });
    const r = await page.evaluate(switchRun, { frameMs: FRAME_MS });
    out.switch = { ...r, errors };
    console.log('switch', JSON.stringify(r));
    check(errors.length === 0, `switch: ページのエラー 0（${errors.length}）`);
    check(r.before[0] === 0 && r.before[1] === true && r.after[0] === 1 && r.after[1] === false && r.after[2] === false, '［切替］: 第 2 隊へ・第 1 隊は方針に戻る・第 2 隊は方針のまま');
    check(r.paused[0] && r.paused[1] && r.pauseTexts.includes('出撃をやめる') && r.frozen, '一時停止: Raid が止まり Pause の左下は「出撃をやめる」・世界は進まない');
    check(r.resumed[0] && !r.resumed[1] && r.resumed[2], '再開: Raid が動き直す');
    await ctx.close();
  }
  if (cases.includes('markers')) {
    for (const doctrine of ['auto', 'envelop']) {
      const { page, ctx, errors } = await openGame(browser, sv.base, `raid=${stage}&doctrine=${doctrine}&seed=1`, { raid: true, viewport: VIEW });
      const r = await page.evaluate(markersRun, { maxFrames: 60 * 60 * 10, frameMs: FRAME_MS });
      out[`markers-${doctrine}`] = { ...r, errors };
      console.log(`markers ${doctrine}`, JSON.stringify(r));
      check(errors.length === 0, `markers ${doctrine}: ページのエラー 0（${errors.length}）`);
      check(r.squads === 8 && r.samples > 50 && r.shownMax >= 4, `markers ${doctrine}: 8 隊の夜で印が 2 つ以上出ている標本 ${r.samples}・一度に最大 ${r.shownMax} 本`);
      check(r.overlaps === 0, `markers ${doctrine}: 端の印が重ならない（重なった組 ${r.overlaps}${r.bad.length ? `・${r.bad.join('／')}` : ''}）`);
      await ctx.close();
    }
  }
  if (cases.includes('fit')) {
    const res = [];
    for (const extra of ['&custom=all', '']) {
      const { page, ctx, errors } = await openGame(browser, sv.base, `raid=10&raidforce=8,4&tiers=dd,cl,ca,av&seed=1${extra}`, { raid: true, viewport: VIEW });
      const r = await page.evaluate(fitRun, { maxFrames: 60 * 60 * 10, frameMs: FRAME_MS, tailFrames: 240 });
      res.push(r);
      console.log(`fit${extra === '' ? '（装備なし）' : ''}`, JSON.stringify(r));
      check(errors.length === 0, `fit${extra === '' ? '（装備なし）' : ''}: ページのエラー 0（${errors.length}）`);
      await ctx.close();
    }
    const [f, n] = res;
    const gear = (t) => t === '装備' || t.startsWith('装備: '); // v0.13.20 の夜の終わりは「頭」と「数」を別の字に分ける
    out.fit = res;
    check((f.events[29] ?? 0) > 0 && f.events[30] === 1 && (f.events[31] ?? 0) === f.counts[4] && f.counts[4] > 0, `fit: 知らせ 転舵 ${f.events[29] ?? 0}・星弾 ${f.events[30] ?? 0}（夜に 1 回）・旗艦を照らした ${f.events[31] ?? 0}`);
    check(f.seen.star > 0 && f.seen.call > 0 && f.seen.sonar > 0 && f.seen.vt > 0, `fit: 見えたフレーム 星弾 ${f.seen.star}・誘導の光 ${f.seen.call}・聴音の輪 ${f.seen.sonar}・VT の炸裂 ${f.seen.vt}`);
    check(f.lines.some(gear) && !n.lines.some(gear), 'fit: 結果に「装備:」の行（装備なしの夜には無い）');
    check(!n.views.some(Boolean) && !n.lines.some(gear) && !Object.keys(n.events).some((k) => Number(k) >= 29), 'fit（装備なし）: 新しい絵・知らせ・板の行は無い');
  }
  if (cases.includes('shots') && shotDir) {
    mkdirSync(shotDir, { recursive: true });
    const { page, ctx, errors } = await openGame(browser, sv.base, `raid=${stage}&seed=1`, { raid: true, viewport: VIEW, dpr: 1 });
    const done = [];
    const shots = [];
    for (let n = 0; n < 3; n++) {
      const r = await page.evaluate(shotStep, { maxFrames: 60 * 60 * 10, frameMs: FRAME_MS, tailFrames: 240, zoom: 0.32, done, every: EVERY });
      if (r.at === 'timeout') break;
      const file = `${shotDir}/raid-${r.at}-w${VIEW.width}.png`;
      await page.screenshot({ path: file });
      done.push(r.at);
      shots.push({ ...r, file });
      console.log('shot', r.at, `t ${r.t.toFixed(1)}`, `描く ${r.renderAvgMs.toFixed(2)} ms`, JSON.stringify(r.hud));
      if (r.at === 'end') break;
    }
    out.shots = { shots, errors };
    check(errors.length === 0, `shots: ページのエラー 0（${errors.length}）`);
    check(done.includes('end'), `shots: 撮れた ${done.join('・')}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  await sv.close();
}
if (shotDir) writeFileSync(`${shotDir}/raid-smoke.json`, JSON.stringify(out, null, 1));
console.log(failed === 0 ? 'raid-smoke: すべて ✓' : `raid-smoke: ✗ ${failed} 件`);
if (failed > 0) process.exitCode = 1;
