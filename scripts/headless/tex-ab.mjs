// テクスチャの A/B（v0.7.0 S0。spec-v0700 §7.2・D1・R21・R28）: ビルド A（基準 main f5563ab）と B（今の木）で全任務を開き、game.textures の鍵ごとの幅・高さ、
// GPU（幅×高さ×4 B）と CPU の canvas（generateTexture・createCanvas の絵）の MB、Mission の Image・Sprite の鍵ごとの原点、Boot の create の壁時計を比べる。
// - 既存の鍵（A にある鍵）の幅・高さが B で同じ＝門（違えば ✗）。A にあって B に無い鍵も ✗。B だけの鍵は「新しい鍵」として並べる。
// - TileSprite・Text の UUID の形の鍵と、__ で始まる Phaser の鍵は除く（R21）。tex-aircraft-enemy は S2b から任務ごとに描き直すので任務ごとに読む（鍵×任務で比べる）。
// - k 1.09（W 1560 の横持ち 852×393 CSS・dpr 2）と k 2（1560×720 CSS・dpr 2＝iPad・PC の大画面）。MB の差の門は k 1.09 で ≤ +60 MB（v0.13.15。IP1a は +24・S0〜S4 は +12。k 2 は報告）。
//   tex-debug-ring（?debug だけ。4.6 MB）は合計から外して別に出す。jp_03 の岩の絵（初めて使う時に 1 回）は jp_03 の行に入る。
// - Boot の create の壁時計（SceneManager.create を init script で包む）: 任務ごとの中央値を A/B で（+200 ms 以内を目安・報告。R28）。
// CHECK=1（spec §3.5 の tex-check）: 描き直す鍵の canvas の画素から、覆い（α ≥ 0.5 の画素）・平均の明るさ（α で重みを付けた luma）・平均の色の色相と彩度・夜の海 #0b1020 と
//   昼の海 #3b5670 との明るさの比（WCAG）・tint を掛けた版の比（僚艇と隼艇 ESCORT_TINT・jp_03 の隠れた艇 EVAC_HIDDEN_TINT α 0.45・去った米PT・座礁の大発）・
//   艦の幅（長さの 20〜85% で ≥ 0.92 × 幅）と艦首の 0 行目・艦尾の 98%（R22）・魚雷の黄の面積・煙幕の半径の帯の α（R32）・星弾の 92% の内の α・探照灯の先端の行と扇の内の α（R2）・
//   機の翼幅（≥ 箱の 0.8）。A（placeholder）と比べる門と、色の意味の絶対の門。B だけの鍵（例 tex-destroyer-us）は A の対の鍵（PAIR）と比べる。
// v0.7.0 IP2b: 艦の 5 つの鍵は画素を S 倍（テクスチャの customData.density）で描く。寸法の門と CHECK の覆い・艦首の行は画素 / S＝論理の px で比べる（MB は画素のまま）。
// v0.13.15: 立体の絵（assets/relief-*）。明るさの門は「平らな絵の平均の明るさ」から「夜の海から離れて見えるか」の 3 つ（平均・輪郭の帯・明るい 8%）に替え、鍵を全部の艦と艇・殴り込みの艦（raid10・raid18t）へ広げた。
// 実行: A=<site A> B=<site B> [MISSIONS=us_01,...] [K2=0] [CHECK=1] [JOBS=3] [OUT=<json>] node scripts/headless/tex-ab.mjs
import { writeFileSync } from 'node:fs';
import { chromium, envNum, openGame, pool, serve } from './lib.mjs';

const MISSIONS = (process.env.MISSIONS ?? 'us_01,us_02,us_03,us_04,us_05,us_06,us_07,jp_01,jp_02,jp_03,jp_04,jp_05,jp_06,raid10,raid18t').split(',');
const SCALES = [{ name: 'k1.09', width: 1560 }, ...(process.env.K2 === '0' ? [] : [{ name: 'k2', viewport: { width: 1560, height: 720 } }])];
const CHECK = process.env.CHECK === '1';
/** v0.13.15 で寸法か原点を替えた鍵（弾・曳光弾は光の筋・海は 1,024 px の面）。ここに書いた鍵だけ、寸法と原点の門から外して並べる */
const REDRAWN = new Set((process.env.REDRAWN ?? 'tex-shell,tex-gun-tracer,tex-tracer,tex-sea-tile').split(','));
/** v0.13.15 で使うのをやめて消した鍵（水柱・火球・炎・航跡・艦の傷みの煙。どれもこま送りの束 assets/water-*・fire-atlas へ。tests/fx-art と sfx-inventory が鍵の表の側を固定する）。ここに書いた鍵だけ「B に無い」の門から外して並べる */
const RETIRED = new Set((process.env.RETIRED ?? 'tex-splash,tex-fireball,tex-flame,tex-wake-boat,tex-wake-ship,tex-wake-puff,tex-ship-smoke').split(','));
const MB = 1048576;
const SEA_NIGHT = 0x0b1020;
const SEA_DAY = 0x3b5670;
// ui-config・evac-config・pt-config・hunt-config の tint（値は src。ここは比べる道具の写し）
const ESCORT_TINT = 0x9ad0ff;
const EVAC_HIDDEN_TINT = 0x8796a8;
const EVAC_HIDDEN_ALPHA = 0.45;
const PT_RETIRED_TINT = 0x8a8a8a;
const BARGE_BEACHED_TINT = 0x8a8a8a;
/** 鍵ごとの検査: side＝色の系統（player 彩度 < 0.12・enemy 色相 330〜20°・ally 190〜220°・torpedo 黄）、tints＝掛けて比べる tint（[名前, 色, α, 海]）、ship＝艦の形 */
const SPEC = {
  'tex-boat-us_elco80': { side: 'player' },
  'tex-boat-us_elco77': { side: 'player', tints: [['escort', ESCORT_TINT, 1, SEA_NIGHT]] },
  'tex-boat-jp_t38': { side: 'player', day: true, tints: [['evac-hidden', EVAC_HIDDEN_TINT, EVAC_HIDDEN_ALPHA, SEA_DAY]] },
  'tex-boat-jp_t14': { side: 'player' },
  'tex-boat-jp_h38_hayabusa': { side: 'player', tints: [['escort', ESCORT_TINT, 1, SEA_NIGHT]] },
  'tex-destroyer': { side: 'enemy', ship: true },
  'tex-destroyer-us': { side: 'enemy', ship: true, pair: 'tex-destroyer' },
  'tex-transport': { side: 'enemy', ship: true },
  'tex-transport-friendly': { side: 'ally', ship: true },
  'tex-destroyer-friendly': { side: 'ally', ship: true },
  // v0.13.15: 立体の絵にした時に足した鍵（前は表に無く、見ていなかった）
  'tex-boat-us_higgins78': { side: 'player', day: true },
  'tex-sboat': { side: 'enemy' },
  'tex-destroyer-mutsuki': { side: 'enemy', ship: true },
  'tex-subchaser': { side: 'enemy', ship: true },
  'tex-battleship-fuso': { side: 'enemy', ship: true },
  'tex-battleship-kongo': { side: 'enemy', ship: true },
  'tex-battleship-yamato': { side: 'enemy', ship: true },
  'tex-cruiser-mogami': { side: 'enemy', ship: true },
  'tex-cruiser-myoko': { side: 'enemy', ship: true },
  'tex-cruiser-nagara': { side: 'enemy', ship: true },
  'tex-tender-nisshin': { side: 'enemy', ship: true },
  'tex-destroyer-ally-us': { side: 'ally', ship: true },
  'tex-ally-cruiser-cleveland': { side: 'ally', ship: true },
  'tex-ally-cruiser-baltimore': { side: 'ally', ship: true },
  'tex-ally-battleship-north-carolina': { side: 'ally', ship: true },
  'tex-ally-tender-curtiss': { side: 'ally', ship: true },
  'tex-black-cat-pby': { side: 'ally', plane: true },
  'tex-barge': { side: 'enemy', tints: [['beached', BARGE_BEACHED_TINT, 1, SEA_NIGHT]] },
  'tex-barge-friendly': { side: 'ally' },
  'tex-pt-boat': { side: 'enemy', tints: [['retired', PT_RETIRED_TINT, 1, SEA_NIGHT]] },
  'tex-aircraft': { side: 'ally', plane: true },
  'tex-aircraft-enemy': { side: 'enemy', plane: true, day: true },
  'tex-torpedo': { side: 'torpedo' },
  'tex-smoke-puff': { kind: 'smoke' },
  'tex-starshell': { kind: 'starshell' },
  'tex-searchlight': { kind: 'searchlight' },
};

/** tint を掛けた絵の明るい所が海から離れる比の下限: 僚艇の青は敵味方が分かる 6・隠れた艇（α 0.45）と去った／座礁の敵はわざと沈める */
const TINT_MIN = { escort: 6, 'evac-hidden': 1.25, retired: 1.8, beached: 1.7 };

/** init script: Boot・Mission の create の壁時計（SceneManager.create を game ができた時に包む） */
function bootTimer() {
  Object.defineProperty(window, '__game', {
    configurable: true,
    set(g) {
      const sm = g.scene;
      const orig = sm.create;
      sm.create = function (scene) {
        const t = performance.now();
        const r = orig.call(this, scene);
        (window.__createMs ||= {})[scene.sys.settings.key] = performance.now() - t;
        return r;
      };
      Object.defineProperty(window, '__game', { value: g, writable: true, configurable: true });
    },
  });
}

/** ページの中: テクスチャの一覧と原点、CHECK なら鍵ごとの画素の数 */
function collect(o) {
  const g = window.__game;
  const hl = window.__hl;
  for (let i = 0; i < 5; i++) hl.render();
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/;
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const relLum = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
  const hsv = (r, gg, b) => {
    const mx = Math.max(r, gg, b); const mn = Math.min(r, gg, b); const d = mx - mn;
    let h = 0;
    if (d > 0) h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    return { h: (h * 60 + 360) % 360, s: mx === 0 ? 0 : d / mx };
  };
  const metrics = (img, spec) => {
    const w = img.width; const h = img.height;
    const d = img.getContext('2d').getImageData(0, 0, w, h).data;
    let opaque = 0; let aSum = 0; let rS = 0; let gS = 0; let bS = 0; let lumaS = 0; let yellow = 0;
    const rim = [0, 0, 0, 0]; const lums = []; // v0.13.15: 輪郭の帯（透明な隣から 2 論理 px の内）の色の和と、画素ごとの明るさ
    const rimPx = 2 * (spec.density ?? 1);
    const clear = (x, y) => x < 0 || y < 0 || x >= w || y >= h || d[(y * w + x) * 4 + 3] < 128;
    const rowOpaque = new Array(h).fill(0);
    const rowAny = new Array(h).fill(0);
    const cx = w / 2; const cy = h / 2; const R = Math.min(w, h) / 2;
    const band = [[0, 0], [0, 0], [0, 0]]; // 半径の帯 0〜0.4・0.4〜0.7・0.7〜1.0 の α の和と数
    let in92 = 0; let in92n = 0; let cone = 0; let conen = 0; let tip = 0; let tipn = 0;
    const halfW = w / 2 - 1; // 探照灯: placeholder の幅＝ceil(2·halfW)+2
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const a = d[i + 3] / 255;
        if (a > 0) rowAny[y]++;
        if (a >= 0.5) { opaque++; rowOpaque[y]++; const c = hsv(d[i], d[i + 1], d[i + 2]); if (c.h >= 38 && c.h <= 62 && c.s >= 0.35) yellow++;
          if (spec.side) { lums.push(relLum(d[i], d[i + 1], d[i + 2])); if (clear(x - rimPx, y) || clear(x + rimPx, y) || clear(x, y - rimPx) || clear(x, y + rimPx)) { rim[0] += d[i]; rim[1] += d[i + 1]; rim[2] += d[i + 2]; rim[3]++; } } }
        aSum += a; rS += d[i] * a; gS += d[i + 1] * a; bS += d[i + 2] * a; lumaS += ((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * a;
        const rr = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R;
        if (rr < 1) band[rr < 0.4 ? 0 : rr < 0.7 ? 1 : 2][0] += a, band[rr < 0.4 ? 0 : rr < 0.7 ? 1 : 2][1]++;
        if (rr < 0.92) { in92 += a; in92n++; }
        if (spec.kind === 'searchlight') {
          const inside = Math.abs(x + 0.5 - cx) <= (halfW * (h - (y + 0.5))) / h;
          if (inside) { cone += a; conen++; if (y === 0) { tip += a; tipn++; } }
        }
      }
    }
    const mean = aSum > 0 ? [rS / aSum, gS / aSum, bS / aSum] : [0, 0, 0];
    const c = hsv(mean[0], mean[1], mean[2]);
    const lumOf = (rgb) => relLum(rgb[0], rgb[1], rgb[2]);
    const ratio = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const seaL = (s) => relLum((s >> 16) & 255, (s >> 8) & 255, s & 255);
    lums.sort((p, q) => p - q);
    const top = lums.length ? lums[Math.floor(lums.length * 0.92)] : 0; const low = lums.length ? lums[Math.floor(lums.length * 0.2)] : 0;
    const rimC = rim[3] ? [rim[0] / rim[3], rim[1] / rim[3], rim[2] / rim[3]] : [0, 0, 0];
    const tints = {};
    for (const [name, tint, alpha, sea] of spec.tints ?? []) {
      const t = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255];
      const s = [(sea >> 16) & 255, (sea >> 8) & 255, sea & 255];
      const col = mean.map((v, j) => ((v * t[j]) / 255) * alpha + s[j] * (1 - alpha));
      // v0.13.15: 立体の絵は甲板が暗く船室・管・砲塔が明るいので、平均でなく明るい側の 8% の画素が海から離れているかも見る（tint は明るさに掛かる＝白い所の見え方）
      const v = Math.sqrt(top); // 相対輝度 → おおよその画面の値
      const colT = t.map((q, j) => v * 255 * (q / 255) * alpha + s[j] * (1 - alpha));
      tints[name] = ratio(lumOf(col), seaL(sea));
      tints[`${name}Top`] = ratio(lumOf(colT), seaL(sea));
    }
    let first = -1; let last = -1;
    for (let y = 0; y < h; y++) if (rowAny[y] > 0) { if (first < 0) first = y; last = y; }
    let minMid = Infinity;
    for (let y = Math.floor(h * 0.2); y <= Math.floor(h * 0.85); y++) minMid = Math.min(minMid, rowOpaque[y]);
    return {
      w, h, opaque, luma: aSum > 0 ? lumaS / aSum : 0, hue: c.h, sat: c.s, night: ratio(lumOf(mean), seaL(0x0b1020)), day: ratio(lumOf(mean), seaL(0x3b5670)), tints,
      rimNight: ratio(lumOf(rimC), seaL(0x0b1020)), topNight: ratio(top, seaL(0x0b1020)), topLow: ratio(top, low), rimHue: hsv(...rimC).h,
      firstRow: first, lastRowShare: (last + 1) / h, midMinShare: minMid / w, spanShare: Math.max(...rowOpaque) / w, yellowShare: opaque > 0 ? yellow / opaque : 0,
      bands: band.map(([s, n]) => (n > 0 ? s / n : 0)), in92: in92n > 0 ? in92 / in92n : 0, cone: conen > 0 ? cone / conen : 0, tip: tipn > 0 ? tip / tipn : 0,
    };
  };
  hl.render(); // 光の表は初めて描く時に上がる
  const tex = {};
  for (const key of g.textures.getTextureKeys()) {
    if (key.startsWith('__') || uuid.test(key)) continue;
    const src = g.textures.get(key).source[0];
    const img = src.image;
    const isCanvas = typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement;
    const density = g.textures.get(key).customData?.density ?? 1; // v0.7.0 IP2b: 画素を S 倍で描いた艦の鍵（論理の寸法＝画素 / S。GPU・CPU の MB は画素のまま）
    const lit = g.textures.get(key).customData?.lit; // v0.13.15: 光の描画の表（GPU だけにある 2 枚目）
    tex[key] = { w: src.width, h: src.height, canvas: isCanvas, density, lit: lit?.src?.tex ? lit.w * lit.h * 4 : 0 }; // GPU に上がっている物だけ（描いた艦艇だけ上がる。systems/lit-textures）
    if (o.check && isCanvas && o.spec[key]) tex[key].m = metrics(img, { ...o.spec[key], density });
  }
  const origins = {};
  for (const ch of (o.raid ? hl.raid() : hl.mission()).children.list) {
    if ((ch.type !== 'Image' && ch.type !== 'Sprite') || !ch.texture) continue;
    if (uuid.test(ch.texture.key)) continue;
    (origins[ch.texture.key] ||= new Set()).add(`${ch.originX},${ch.originY}`);
  }
  return {
    tex,
    origins: Object.fromEntries(Object.entries(origins).map(([k, v]) => [k, [...v].sort()])),
    createMs: window.__createMs ?? {},
    k: g.scene.getScene(o.raid ? 'RaidHud' : 'Hud').cameras.main.zoom,
  };
}

async function oneSide(browser, base, mission, sc) {
  // raid10・raid18t は殴り込みの戦闘（t は改装した友軍艦 4 隻）
  const rd = /^raid(\d+)(t?)$/.exec(mission);
  const q = rd ? `raid=${rd[1]}&raidforce=4,4${rd[2] ? '&tiers=cl,ca,bb,av' : ''}&seed=1` : `mission=${mission}&seed=1`;
  const { page, ctx, errors } = await openGame(browser, base, q, { width: sc.width, viewport: sc.viewport, dpr: 2, init: bootTimer, raid: rd !== null });
  try {
    const r = await page.evaluate(collect, { check: CHECK && sc.name === 'k1.09', spec: SPEC, raid: rd !== null });
    return { ...r, errors };
  } finally {
    await ctx.close();
  }
}

const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '—');
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
/** 鍵ごとの検査の門（B の数を A＝placeholder の数と比べる。B だけの鍵は A の対の鍵と） */
function checkKey(key, a, b, ta = {}, tb = {}) {
  const sp = SPEC[key];
  const out = [];
  const ok = (cond, msg) => out.push(`${cond ? '✓' : '✗'} ${msg}`);
  const sa = ta.density ?? 1; const sb = tb.density ?? 1; // IP2b: 画素の数と行は密度で割って論理の px に（比・明るさ・色相は密度に依らない）
  const bo = b.opaque / (sb * sb); const ao = a.opaque / (sa * sa);
  const cover = sp.plane ? 0.76 : 0.82; // 縁の 1 画素は半透明に溶ける・機は太い縁取りの線をやめた分
  ok(bo >= ao * cover, `覆い ${bo.toFixed(0)}/${ao.toFixed(0)} 論理 px（≥ ${cover * 100}%）`);
  if (sp.side === 'player') ok(b.sat < 0.12, `彩度 ${f2(b.sat)}（< 0.12）`);
  if (sp.side === 'enemy') ok(b.hue >= 330 || b.hue <= 20, `色相 ${b.hue.toFixed(0)}°（330〜20）`);
  if (sp.side === 'ally') ok(b.hue >= 190 && b.hue <= 220, `色相 ${b.hue.toFixed(0)}°（190〜220）`);
  // v0.13.15 の明るさの組み立て（甲板は暗く・主砲塔と管と塔の頂が一番明るい）: 平らな絵の平均の明るさの帯（A の −10%〜+15%）と平均の比 4.5 をやめ、夜の海から離れて見えるかを
  // 3 つで見る＝平均（色が分かる）・輪郭の帯（敵味方と形）・明るい側の 8%（引いた画面で数える砲塔）。自艇と魚雷は平均で 4.5 のまま（白・黄の 1 つの形に見えることが決め）
  if (sp.side) {
    const own = sp.side === 'player' || sp.side === 'torpedo';
    ok(b.night >= (own ? 4.5 : sp.plane ? 2.6 : 1.5), `夜の海との比 ${f2(b.night)}（≥ ${own ? 4.5 : sp.plane ? 2.6 : 1.5}）`);
    if (!own) {
      ok(b.rimNight >= (sp.plane ? 2.6 : 1.55), `輪郭の帯の比 ${f2(b.rimNight)}（≥ ${sp.plane ? 2.6 : 1.55}）`);
      ok(b.topNight >= 3.4, `明るい 8% の比 ${f2(b.topNight)}（≥ 3.4）`);
    }
    if (sp.ship) ok(b.topLow >= 2.6, `砲塔と甲板の比 ${f2(b.topLow)}（≥ 2.6）`);
    if (sp.side === 'player') ok(b.topNight >= 13, `白い所の比 ${f2(b.topNight)}（≥ 13）`);
  }
  if (sp.day && sp.side === 'player') ok(b.day >= 2, `昼の海との比 ${f2(b.day)}（≥ 2）`);
  for (const [name] of sp.tints ?? []) { const min = TINT_MIN[name]; ok(b.tints[`${name}Top`] >= min, `${name} の tint の明るい所の比 ${f2(b.tints[`${name}Top`])}（≥ ${min}。平均 ${f2(b.tints[name])}）`); }
  if (sp.ship) {
    ok(b.midMinShare >= 0.92 || b.midMinShare >= a.midMinShare * 0.88, `長さの 20〜85% の最小の幅 ${f2(b.midMinShare)}（≥ 0.92 か A ${f2(a.midMinShare)} の 0.88 倍。縁の 1 画素は溶ける）`);
    ok(Math.floor(b.firstRow / sb) <= Math.floor(a.firstRow / sa) + 4, `艦首の先の行 ${b.firstRow}/${sb}（A ${a.firstRow}/${sa} ＋ 4 論理の行まで＝先は細く溶ける）`);
    ok(b.lastRowShare >= 0.98, `艦尾 ${f2(b.lastRowShare)}（≥ 0.98）`);
  }
  if (sp.plane) ok(b.spanShare >= 0.8, `翼幅 ${f2(b.spanShare)}（≥ 0.8）`);
  if (sp.side === 'torpedo') { ok(b.yellowShare >= 0.85, `黄の面積 ${f2(b.yellowShare)}（≥ 0.85）`); ok(b.luma >= a.luma * 0.95, `明るさ ${f2(b.luma)}／${f2(a.luma)}（≥ 0.95 倍）`); }
  if (sp.kind === 'smoke') ok(b.bands.every((v, i) => Math.abs(v - a.bands[i]) <= a.bands[i] * 0.1), `帯の α ${b.bands.map(f2).join('・')}／${a.bands.map(f2).join('・')}（±10%）`);
  if (sp.kind === 'starshell') ok(b.in92 >= 0.6, `半径 92% の内の α ${f2(b.in92)}（≥ 0.6）`);
  if (sp.kind === 'searchlight') { ok(b.tip >= 0.6, `先端の行の α ${f2(b.tip)}（≥ 0.6）`); ok(b.cone >= 0.85, `扇の内の α ${f2(b.cone)}（≥ 0.85）`); }
  return out;
}

async function main() {
  if (!process.env.A || !process.env.B) throw new Error('A=<基準の site> B=<今の site> が要る');
  const sa = await serve(process.env.A);
  const sb = await serve(process.env.B);
  const browser = await chromium.launch();
  const jobs = [];
  for (const sc of SCALES) for (const m of MISSIONS) jobs.push({ sc, m });
  const res = await pool(jobs, envNum('JOBS', 3), async (j) => ({ ...j, a: await oneSide(browser, sa.base, j.m, j.sc), b: await oneSide(browser, sb.base, j.m, j.sc) }));
  await browser.close();
  await sa.close();
  await sb.close();
  let bad = 0;
  const report = {};
  for (const sc of SCALES) {
    const rows = res.filter((r) => r.sc.name === sc.name);
    const dimsBad = [];
    const redrawn = [];
    const retired = new Set();
    const missing = [];
    const added = new Set();
    const originBad = [];
    const mb = { a: { gpu: [], cpu: [] }, b: { gpu: [], cpu: [] } };
    let errs = 0;
    for (const r of rows) {
      errs += r.a.errors.length + r.b.errors.length;
      for (const [key, ta] of Object.entries(r.a.tex)) {
        const tb = r.b.tex[key];
        if (!tb && RETIRED.has(key)) retired.add(key);
        else if (!tb) missing.push(`${key}@${r.m}`);
        else if (ta.w / ta.density !== tb.w / tb.density || ta.h / ta.density !== tb.h / tb.density) (REDRAWN.has(key) ? redrawn : dimsBad).push(`${key}@${r.m} ${ta.w}x${ta.h}/${ta.density} → ${tb.w}x${tb.h}/${tb.density}`);
      }
      for (const key of Object.keys(r.b.tex)) if (!r.a.tex[key]) added.add(`${key} ${r.b.tex[key].w}x${r.b.tex[key].h}${r.b.tex[key].density > 1 ? `/${r.b.tex[key].density}` : ''}`);
      for (const [key, oa] of Object.entries(r.a.origins)) if (r.b.origins[key] && JSON.stringify(oa) !== JSON.stringify(r.b.origins[key]) && !REDRAWN.has(key)) originBad.push(`${key}@${r.m} ${oa} → ${r.b.origins[key]}`);
      for (const side of ['a', 'b']) {
        let gpu = 0;
        let cpu = 0;
        for (const [key, t] of Object.entries(r[side].tex)) { if (key === 'tex-debug-ring') continue; gpu += t.w * t.h * 4; if (t.canvas) cpu += t.w * t.h * 4; }
        mb[side].gpu.push(gpu / MB);
        mb[side].cpu.push(cpu / MB);
      }
    }
    const k = rows[0]?.b.k;
    console.log(`== ${sc.name}（Hud のカメラのズーム＝RENDER_SCALE ${f2(k)}・${rows.length} 任務）`);
    console.log(`  既存の鍵の寸法: ${dimsBad.length === 0 ? '✓ すべて同じ' : `✗ ${dimsBad.length} 件: ${dimsBad.join(' / ')}`}`);
    if (redrawn.length > 0) console.log(`  寸法を替えた鍵（REDRAWN）: ${[...new Set(redrawn.map((q) => q.replace(/@\S+/, '')))].join(' / ')}`);
    if (retired.size > 0) console.log(`  使うのをやめた鍵（RETIRED）: ${[...retired].join(' / ')}`);
    console.log(`  B に無い鍵: ${missing.length === 0 ? '✓ なし' : `✗ ${missing.join(' / ')}`}`);
    console.log(`  新しい鍵（B だけ）: ${added.size === 0 ? 'なし' : [...added].sort().join(' / ')}`);
    console.log(`  Mission の絵の原点: ${originBad.length === 0 ? '✓ 鍵ごとに同じ' : `✗ ${originBad.join(' / ')}`}`);
    const gate = 60; // v0.13.15（艦の光の表・炎と水のコマの絵・海の面）: 新しい絵の GPU は合わせて 60 MB まで（光の表は上がっている物だけ数える）。v0.7.0 IP1a は 24
    const litMb = (r) => Object.values(r.b.tex).reduce((q, t) => q + (t.lit ?? 0), 0) / MB;
    const dGpu = Math.max(...rows.map((r, i) => mb.b.gpu[i] + litMb(r) - mb.a.gpu[i]));
    const dCpu = Math.max(...rows.map((_, i) => mb.b.cpu[i] - mb.a.cpu[i]));
    for (let i = 0; i < rows.length; i++) console.log(`    ${rows[i].m}: GPU ${f2(mb.a.gpu[i])} → ${f2(mb.b.gpu[i])} MB ＋ 光の表 ${f2(litMb(rows[i]))} MB・CPU の canvas ${f2(mb.a.cpu[i])} → ${f2(mb.b.cpu[i])} MB（tex-debug-ring を除く）・Boot の create ${f2(rows[i].a.createMs.Boot)} → ${f2(rows[i].b.createMs.Boot)} ms・Mission の create ${f2(rows[i].a.createMs.Mission)} → ${f2(rows[i].b.createMs.Mission)} ms`);
    const bootA = med(rows.map((r) => r.a.createMs.Boot));
    const bootB = med(rows.map((r) => r.b.createMs.Boot));
    console.log(`  GPU の差の最大 ${f2(dGpu)} MB（≤ +${gate} ${dGpu <= gate ? '✓' : '✗'}）・CPU の canvas の差の最大 ${f2(dCpu)} MB・Boot の create の中央値 ${f2(bootA)} → ${f2(bootB)} ms（差 ${f2(bootB - bootA)}。+200 以内が目安）・page errors ${errs}`);
    if (dimsBad.length || missing.length || originBad.length || errs || (sc.name === 'k1.09' && dGpu > gate)) bad++;
    report[sc.name] = { dimsBad, missing, added: [...added], originBad, mb, bootA, bootB, errs };
  }
  if (CHECK) {
    console.log('== tex-check（k 1.09。spec §3.5）');
    const keys = new Set();
    for (const r of res) if (r.sc.name === 'k1.09') for (const [key, t] of Object.entries(r.b.tex)) if (t.m) keys.add(key);
    for (const key of [...keys].sort()) {
      const per = key === 'tex-aircraft-enemy' ? res.filter((r) => r.sc.name === 'k1.09') : [res.find((r) => r.sc.name === 'k1.09' && r.b.tex[key]?.m && r.a.tex[SPEC[key].pair ?? key]?.m) ?? res.find((r) => r.sc.name === 'k1.09')]; // 殴り込みだけの艦は殴り込みの行で
      for (const r of per) {
        const b = r.b.tex[key]?.m;
        const a = r.a.tex[SPEC[key].pair ?? key]?.m;
        if (!a || !b) continue;
        const lines = checkKey(key, a, b, r.a.tex[SPEC[key].pair ?? key], r.b.tex[key]);
        if (lines.some((l) => l.startsWith('✗'))) bad++;
        console.log(`  ${key}${per.length > 1 ? `@${r.m}` : ''}: ${lines.join('・')}`);
      }
    }
    report.check = Object.fromEntries(res.filter((r) => r.sc.name === 'k1.09').map((r) => [r.m, { a: Object.fromEntries(Object.entries(r.a.tex).filter(([, t]) => t.m).map(([k2, t]) => [k2, t.m])), b: Object.fromEntries(Object.entries(r.b.tex).filter(([, t]) => t.m).map(([k2, t]) => [k2, t.m])) }]));
  }
  console.log(`tex-ab ${bad === 0 ? 'OK' : `NG ${bad}`}`);
  if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(report, null, 1));
  process.exitCode = bad === 0 ? 0 : 1;
}

await main();
