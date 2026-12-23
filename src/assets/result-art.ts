// Result の一枚絵（v0.13.6）: 任務の一枚絵（assets/poster-*）の空・海・陸・艇の描き方をそのまま使い、「終わり方」の場面を組む。乱数は posterRng（種から＝同じ夜の絵は同じ）。Phaser なし。
import { RESULT_BOAT_LEN, RESULT_DAY_MISSIONS, RESULT_DRAIN, RESULT_HORIZON as H, RESULT_PALETTES, RESULT_SUN_X, RESULT_TEXT_X, RESULT_WATER_Y as WL, resultBoatKind } from '../config/result-scene-config';
import { POSTER_PALETTES, POSTERS } from '../config/title-poster-config';
import type { PosterCtx, PosterLight, PosterPalette, PosterShip, PosterSpec } from '../config/title-poster-types';
import type { ResultSceneKind } from '../core/result-scene-kind';
import { paintBackFx } from './poster-fx';
import { drainPalette, paintAdriftMist, paintDebris, paintRain, paintShoal, paintSwell, paintWaterline } from './result-wreck';
import { glow, mix, paintClouds, paintMoon, paintRidges, paintSky, posterRng, rgba, seaSteps } from './poster-scene';
import { paintShip, paintWake } from './poster-ships';

export interface ResultSceneOpts {
  /** 夜明けを過ぎて終わったか（空の色） */
  afterDawn: boolean;
  /** 僚艇を生きて連れ帰った（us_01 の達成だけ。後ろに続く） */
  escort: boolean;
}
/** 海を描く仕事の切れ目（奥 0〜手前 1。半分ずつの重さ） */
const SEA_CUTS = [0.28];

interface Scene { s: PosterSpec; pal: PosterPalette; len: number; day: boolean; kind: ResultSceneKind; id: string; o: ResultSceneOpts }

function sceneOf(id: string, kind: ResultSceneKind, o: ResultSceneOpts): Scene {
  const src = POSTERS[id]!;
  const own = POSTER_PALETTES[src.palette]!;
  const day = RESULT_DAY_MISSIONS.includes(id);
  const home = kind === 'home';
  const pal = home
    ? day ? { ...own, skyLow: mix(own.skyLow, 0xffd9a0, 0.45), seaGlint: 0xfff0d8, landLit: 0xffe0b0, rim: 0xfff0d0 } : o.afterDawn ? RESULT_PALETTES.home : RESULT_PALETTES.first
    : day ? drainPalette(own, RESULT_DRAIN.gray, RESULT_DRAIN.day) : kind === 'cold' || o.afterDawn ? RESULT_PALETTES.cold : drainPalette(own, RESULT_DRAIN.gray, RESULT_DRAIN.night);
  const moon = !home && !o.afterDawn && src.moon && kind !== 'storm' ? { ...src.moon, x: 1262, y: 118 } : undefined;
  const lights: PosterLight[] = home ? [{ x: RESULT_SUN_X, c: day ? 0xfff0d0 : 0xffb468, a: day ? 0.34 : o.afterDawn ? 0.9 : 0.5, w: 66, reach: 1.15 }] : moon ? [] : [{ x: 1250, c: pal.seaGlint, a: kind === 'storm' ? 0.2 : kind === 'cold' || o.afterDawn ? 0.5 : 0.24, w: 120, reach: 0.95 }];
  const s: PosterSpec = {
    palette: '', seed: src.seed + 40, horizon: H, clouds: home ? 7 : kind === 'storm' ? 14 : 8, moon,
    // 陸はその任務の一枚絵の陸のまま低く（どの任務も自分の海岸線で終わる）
    ridges: src.ridges.map((r) => ({ ...r, h: r.h * (home ? (day ? 0.86 : 0.62) : 0.55), far: Math.min(0.8, r.far + (home ? 0.12 : kind === 'storm' ? 0.34 : 0.2)) })),
    lights, ships: [], beams: [], fx: [], boats: [],
  };
  return { s, pal, len: id.startsWith('jp') ? RESULT_BOAT_LEN.jp : RESULT_BOAT_LEN.us, day, kind, id, o };
}

/** 水平線の近くの細い雲: 日に近い下の縁だけ焼ける */
function paintDawnBars(ctx: PosterCtx, q: Scene): void {
  const { pal, s } = q;
  const rnd = posterRng(s.seed + 55);
  for (let i = 0; i < 13; i++) {
    const u = (i + 0.6 * rnd()) / 13;
    const y = H - 14 - 118 * u;
    const x = RESULT_SUN_X - 60 + (rnd() - 0.55) * 1000;
    const w = (150 + 260 * rnd()) * (0.7 + 0.6 * u);
    const h = 4 + 9 * u;
    const near = Math.max(0, 1 - Math.hypot(x - RESULT_SUN_X, (y - H) * 2) / 640);
    for (let k = 0; k < 6; k++) {
      const xx = x + (rnd() - 0.5) * w * 1.5;
      const r = w * (0.35 + 0.45 * rnd());
      const yy = y + (rnd() - 0.5) * h * 1.6;
      glow(ctx, xx, yy, r, mix(pal.cloudDark, pal.skyMid, 0.4), 0.5, h * (1.1 + rnd()));
      glow(ctx, xx + 6, yy + h * 0.9, r * 0.8, 0xffc08a, 0.2 + 0.55 * near * rnd(), Math.max(1.6, h * 0.42));
    }
  }
}

function gulls(ctx: PosterCtx, c: string): void {
  ctx.strokeStyle = c;
  ctx.lineCap = 'round';
  for (const [x, y, w, k] of [[948, 172, 15, 1], [992, 148, 11, 0.4], [1022, 186, 9, 0.8]] as const) {
    ctx.lineWidth = Math.max(1.2, w * 0.09);
    ctx.beginPath();
    ctx.moveTo(x - w, y - w * 0.18 * k);
    ctx.bezierCurveTo(x - w * 0.6, y - w * 0.62, x - w * 0.2, y - w * 0.3, x, y);
    ctx.bezierCurveTo(x + w * 0.2, y - w * 0.3, x + w * 0.6, y - w * 0.62, x + w, y - w * 0.18 * k);
    ctx.stroke();
  }
}

/** 運天港の壕の口 3 つ（jp_03 の達成）: 崖の裾のふぞろいな口・日の当たる側の壁・奥の暗がり・足元の岩と暗い映り。幅 1280 の画面にも 3 つとも入る所 */
function paintCaves(ctx: PosterCtx, pal: PosterPalette, seed: number): void {
  const rnd = posterRng(seed);
  const y = H + 3;
  const wall = mix(pal.land, pal.landLit, 0.16);
  for (const [cx, w, h] of [[1190, 60, 31], [1274, 74, 37], [1356, 54, 28]] as const) {
    const ph = [6.28 * rnd(), 6.28 * rnd()] as const;
    // k は口の大きさの倍・dx は横のずれ
    const mouth = (k: number, dx: number, color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const a = Math.PI * (1 - i / 24);
        const j = 1 + 0.06 * Math.sin(a * 3 + ph[0]) + 0.035 * Math.sin(a * 7 + ph[1]);
        const px = cx + dx + Math.cos(a) * w * 0.5 * k * j;
        const py = y - Math.sin(a) ** 0.62 * h * k * j;
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };
    glow(ctx, cx, y - h * 0.5, w * 0.85, pal.land, 0.45, h * 1.2);
    mouth(1, 0, rgba(wall, 1));
    mouth(0.9, w * 0.035, rgba(mix(wall, 0x07090b, 0.62), 1));
    mouth(0.78, w * 0.07, rgba(0x07090b, 0.97));
    // 映り: 口の真下に、下へ細く薄くなる暗い筋
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = rgba(pal.seaDark, 0.42 * (1 - i / 9));
      ctx.beginPath();
      ctx.ellipse(cx + (rnd() - 0.5) * 6, y + 2 + i * 2.6, w * (0.46 - 0.03 * i) * (0.8 + 0.3 * rnd()), 1.4, 0, 0, 6.29);
      ctx.fill();
    }
    // 足元の岩
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = rgba(mix(wall, i % 2 ? 0x07090b : pal.landLit, 0.22), 1);
        ctx.beginPath();
        ctx.ellipse(cx + side * (w * 0.5 + 8 * rnd() - 5), y + 1, 2.5 + 3.5 * rnd(), 1.5 + 2.5 * rnd(), 0, Math.PI, 0);
        ctx.fill();
      }
    }
  }
}

/** 達成: 朝焼けの海を家へ帰る艇 */
function paintHome(ctx: PosterCtx, q: Scene): void {
  const { s, pal, len, id } = q;
  gulls(ctx, rgba(pal.hull, 0.8));
  const shelter = id === 'jp_03';
  if (shelter) paintCaves(ctx, pal, s.seed + 240);
  if (id === 'us_07') {
    const d: PosterShip = { kind: 'dd_us', x: 1296, y: H + 12, len: 218, dir: -1, far: 0.34 };
    paintShip(ctx, d, pal);
    paintWake(ctx, d, pal, s.seed + 260);
  }
  if (q.o.escort) {
    const b: PosterShip = { kind: 'pt', x: 838, y: WL - 74, len: len * 0.42, dir: 1, tilt: 0.03, wake: 0.6, far: 0.14 };
    paintShip(ctx, b, pal, pal.rim, 0.9);
    paintWake(ctx, b, pal, s.seed + 301);
  }
  const b: PosterShip = { kind: resultBoatKind(id), x: 1120, y: WL, len, dir: 1, tilt: shelter ? 0.005 : 0.04, wake: shelter ? 0.16 : 0.72, wakeFade: RESULT_TEXT_X };
  paintShip(ctx, b, pal, pal.rim, 0.95);
  paintWake(ctx, b, pal, s.seed + 300);
}

/** 沈む: 艇尾から沈み、艦首と操舵室が海から出ている（人は描かない） */
function paintSinking(ctx: PosterCtx, q: Scene): void {
  const { s, pal, id, kind } = q;
  const len = q.len * 1.2;
  const x = 1080;
  const ang = 0.44;
  const cut = 0.085; // 喫水線が船底を切る所（0 = 船体の中央。＋ = 艦首の側）
  const DECK = 0.085; // その辺りの甲板の高さ（長さに対して）
  // 海に入る断面: 船底の側 x1 から甲板の側 x0 まで
  const x1 = x + cut * len * Math.cos(ang);
  const x0 = x1 - (DECK * len) / Math.sin(ang);
  const storm = kind === 'storm';
  if (!storm) paintBackFx(ctx, { t: 'smoke', x: x - 6, y: WL - 34, s: 108, lean: -0.62 }, { ...pal, hull: mix(pal.hull, pal.skyMid, 0.42), cloudDark: mix(pal.cloudDark, pal.skyMid, 0.5) }, s.seed + 901);
  const b: PosterShip = { kind: resultBoatKind(id), x, y: WL + cut * len * Math.sin(ang) + 3, len, dir: 1, tilt: ang, empty: true };
  // 映り: 上下を返し、細い帯に切って少しずつずらす
  const rnd = posterRng(s.seed + 900);
  for (let k = 0; k < 15; k++) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - len, WL + 2 + k * 4.6, len * 2, 3);
    ctx.clip();
    ctx.translate((rnd() - 0.5) * (4 + k), WL);
    ctx.scale(1, -0.62);
    ctx.translate(0, -WL);
    paintShip(ctx, b, { ...pal, hull: mix(pal.seaDark, pal.seaMid, k / 20), rim: pal.seaDark, skyLow: pal.seaDark }, pal.seaDark, 0);
    ctx.restore();
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1584, WL + 3);
  ctx.clip();
  paintShip(ctx, b, pal, pal.rim, 0.95);
  ctx.restore();
  paintWaterline(ctx, pal, (x0 + x1) / 2, WL + 3, (x1 - x0) / 2 + 22, s.seed + 910, storm ? 1.5 : 1);
  paintDebris(ctx, pal, WL, storm);
}

function paintAlone(ctx: PosterCtx, q: Scene): void {
  const { s, pal, len, kind, id } = q;
  const k = kind === 'adrift' ? 0.74 : 1;
  const y = kind === 'adrift' ? WL - 34 : WL;
  const b: PosterShip = { kind: resultBoatKind(id), x: kind === 'adrift' ? 1196 : 1136, y, len: len * k, dir: 1, tilt: kind === 'cold' ? 0.02 : -0.012, wake: kind === 'cold' ? 0.34 : 0 };
  if (kind === 'grounded') {
    paintShoal(ctx, pal, { ...b, tilt: 0.085, y: y - 4 }, s.seed + 700);
    return;
  }
  if (kind === 'adrift') {
    const rnd = posterRng(s.seed + 720);
    for (let i = 0; i < 16; i++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(b.x - len, y + 2 + i * 5, len * 2, 3.2);
      ctx.clip();
      ctx.translate((rnd() - 0.5) * (3 + i * 0.8), y);
      ctx.scale(1, -0.8);
      ctx.translate(0, -y);
      paintShip(ctx, b, { ...pal, hull: mix(pal.seaDark, pal.seaMid, 0.2 + i / 22), rim: pal.seaDark, skyLow: pal.seaDark }, pal.seaDark, 0);
      ctx.restore();
    }
  }
  paintShip(ctx, b, pal, pal.rim, 0.95);
  paintWake(ctx, b, pal, s.seed + 300);
  if (kind === 'adrift') paintAdriftMist(ctx, pal, y, s.seed + 740);
}

/** 下の層を描く仕事の並び（1 コマに 1 つずつ。assets/poster-paint の posterBaseSteps と同じ形） */
export function resultBaseSteps(ctx: PosterCtx, id: string, kind: ResultSceneKind, o: ResultSceneOpts): (() => void)[] {
  const q = sceneOf(id, kind, o);
  const { s, pal } = q;
  return [
    () => {
      paintSky(ctx, s, pal);
      paintMoon(ctx, s, pal);
      paintClouds(ctx, s, pal);
      if (kind === 'home' && !q.day) paintDawnBars(ctx, q);
      paintRidges(ctx, s, pal);
    },
    ...seaSteps(ctx, s, pal, SEA_CUTS), // 海が一番重いので 2 コマに分ける
    () => {
      if (kind === 'storm') paintSwell(ctx, pal, s.seed + 800);
      if (kind === 'home') paintHome(ctx, q);
      else if (kind === 'sunk' || kind === 'storm') paintSinking(ctx, q);
      else paintAlone(ctx, q);
      if (kind === 'storm') paintRain(ctx, pal, s.seed + 820);
    },
  ];
}

/** 光る層（足し算。達成の朝焼けだけ。日はまだ水平線の下: 平たくにじんだ光だけを重ね、放射の筋は描かない） */
export function paintResultGlow(ctx: PosterCtx, id: string, kind: ResultSceneKind, o: ResultSceneOpts): void {
  if (kind !== 'home' || id === 'jp_03') return;
  const a = RESULT_DAY_MISSIONS.includes(id) ? 0.34 : o.afterDawn ? 0.92 : 0.42;
  const x = RESULT_SUN_X;
  glow(ctx, x, H + 2, 780, 0xff7a40, 0.38 * a, 200);
  glow(ctx, x, H + 1, 460, 0xff9c54, 0.44 * a, 70);
  if (id !== 'us_07') { // 水平線の芯。沖の駆逐艦がそこにいる任務では描かない（足し算の光で船体が白く抜ける）
    glow(ctx, x, H, 230, 0xffcf8e, 0.62 * a, 20);
    glow(ctx, x, H, 96, 0xfff0cc, 0.7 * a, 8);
  }
  glow(ctx, x - 10, H + 64, 340, 0xff9a58, 0.24 * a, 92); // 海への照り返し
}
