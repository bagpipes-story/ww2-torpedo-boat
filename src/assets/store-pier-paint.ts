// 艇の装備のタブの背景（v0.13.7）: 夜の艤装桟橋を横から。空・山・海は任務の一枚絵の描き手（assets/poster-scene）をこの場の色で使い、その上に奥の桟橋の灯り・天井の軌道と作業灯・艇の下の影と照り返し。
// 1 回だけ Canvas に描く（assets/store-art-queue の仕事に分けて 1 コマに 1 つ。海は 4 切れ）。動く物（吊りの台車・光の筋・後ろの暗がり・灯りの揺れ）は小さい別のテクスチャ（pierSmallPiece）で、画面が位置と濃さだけを動かす。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import { gearGeo, STAGE_H, STAGE_INFO, STAGE_SCRIM, type GearGeo } from '../config/store-stage-config';
import type { PosterPalette, PosterSpec } from '../config/title-poster-types';
import { POSTER_PALETTES } from '../config/title-poster-config';
import { paintClouds, paintRidges, paintSky, seaSteps } from './poster-scene';
import { storePiece, storeTogether, type StoreArtJob, type StoreArtPiece } from './store-art-queue';
import { COOL_RIM, dot, flatG, glow, line, mix, poly, posterRng, rgba, rr, type PenCtx } from './store-pen';

/** 大きい背景の細かさ（端末の倍率まで・上限 1.3＝メモリ。任務の一枚絵と同じ） */
export const STORE_BG_K = Math.max(1, Math.min(1.3, RENDER_SCALE));

const WARM = 0xffb765;
const WARM_HI = 0xffc27a;
const STEEL = 0x222d39;
/** 奥の桟橋の床の y */
const FAR_PIER_Y = 316;
const FAR_PIER_FADE = 280;
/** 灯りの光の筋が消える y */
const CONE_END_Y = 440;
/** 灯りの傘の下の縁（軌道の下から） */
const LAMP_DROP = 22;
/** 海を描く仕事の切れ目（奥 0 〜 手前 1。奥ほど筋が多い） */
const SEA_CUTS = [0.08, 0.27, 0.56];
export const PIER_JOBS = SEA_CUTS.length + 6;

/** 半月の夜の色を、灯りが映えるように暗く */
const PALETTE: PosterPalette = {
  ...POSTER_PALETTES.moon!, skyTop: 0x040812, skyMid: 0x0d1a2f, skyLow: 0x263f5c, seaFar: 0x24384f, seaMid: 0x0e1c2e, seaNear: 0x040911, haze: 0x4a627e, hazeA: 0.3, stars: 260,
};
function sceneOf(lamps: readonly number[]): PosterSpec {
  return {
    palette: 'moon', seed: 909, horizon: 322, clouds: 5,
    ridges: [{ x0: -120, x1: 900, h: 70, far: 0.62, seed: 5 }, { x0: 820, x1: 1760, h: 104, far: 0.52, seed: 14 }, { x0: 1080, x1: 1900, h: 58, far: 0.2, seed: 61, trees: true }],
    lights: lamps.map((x) => ({ x, c: WARM, a: 0.62, w: 40, reach: 0.95 })), ships: [], beams: [], fx: [], boats: [],
  };
}

/** 奥の桟橋（左は説明の列の下へ薄れて消える）と岸の灯り（絵の所だけ） */
function paintFarPier(ctx: PenCtx, W: number, x0: number): void {
  const dark = ctx.createLinearGradient(x0 - FAR_PIER_FADE, 0, x0, 0);
  dark.addColorStop(0, rgba(0x060b13, 0));
  dark.addColorStop(1, rgba(0x060b13, 1));
  ctx.fillStyle = dark;
  ctx.fillRect(x0 - FAR_PIER_FADE, FAR_PIER_Y, W, 9);
  for (let x = x0 - 20 - 46 * 6; x < W + 40; x += 46) ctx.fillRect(x, FAR_PIER_Y + 4, 5, 16);
  const r = posterRng(5);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const x = x0 + 30 + (i * (W - x0)) / 9 + 30 * r();
    glow(ctx, x, FAR_PIER_Y - 10, 13, WARM, 0.5);
    dot(ctx, x, FAR_PIER_Y - 10, 1.4, 0xffe3b8);
  }
  ctx.restore();
}

/** 天井の軌道（トラス）と、下がる作業灯の光 */
function paintGantry(ctx: PenCtx, W: number, g: GearGeo): void {
  const { beamX: x0, beamY: y, beamH: h } = g;
  for (const yy of [y, y + h - 6]) {
    ctx.fillStyle = flatG(ctx, yy, yy + 6, STEEL);
    ctx.fillRect(x0, yy, W - x0, 6);
  }
  const brace = mix(STEEL, COOL_RIM, 0.12);
  for (let x = x0, k = 0; x < W; x += 30, k++) line(ctx, [[x, k % 2 ? y + 4 : y + h - 4], [x + 30, k % 2 ? y + h - 4 : y + 4]], brace, 3, 1, 'butt');
  ctx.fillStyle = rgba(0x9fbcd8, 0.34);
  ctx.fillRect(x0, y, W - x0, 1.2);
  poly(ctx, [[x0, y], [x0 - 14, y + 6], [x0 - 14, y + h - 6], [x0, y + h]], rgba(mix(STEEL, 0x000000, 0.3), 1));
  const top = y + h + LAMP_DROP;
  for (const x of g.lamps) {
    line(ctx, [[x, y + h], [x, y + h + 12]], 0x10161d, 3);
    poly(ctx, [[x - 17, top], [x - 7, y + h + 11], [x + 7, y + h + 11], [x + 17, top]], flatG(ctx, y + h + 10, top, 0x46535f));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const c = ctx.createLinearGradient(0, top, 0, CONE_END_Y);
    c.addColorStop(0, rgba(WARM_HI, 0.3));
    c.addColorStop(0.35, rgba(WARM, 0.1));
    c.addColorStop(1, rgba(WARM, 0));
    ctx.globalAlpha = 0.42;
    for (const k of [1, 0.72, 0.45]) poly(ctx, [[x - 14 * k, top], [x + 14 * k, top], [x + 170 * k, CONE_END_Y], [x - 170 * k, CONE_END_Y]], c);
    ctx.globalAlpha = 1;
    paintLamp(ctx, x, top + 1);
    ctx.restore();
  }
}
/** 裸の灯りのにじみ（足し算の合成は呼ぶ側） */
function paintLamp(ctx: PenCtx, x: number, y: number): void {
  glow(ctx, x, y, 60, WARM_HI, 0.75);
  glow(ctx, x, y, 16, 0xfff0d2, 1);
}

/** 艇の下: 触れている影と、灯りの照り返し */
function paintHullWater(ctx: PenCtx, x0: number, x1: number, y: number): void {
  const r = posterRng(77);
  const g = ctx.createLinearGradient(0, y - 2, 0, y + 44);
  g.addColorStop(0, rgba(0x02050a, 0.92));
  g.addColorStop(0.5, rgba(0x02050a, 0.5));
  g.addColorStop(1, rgba(0x02050a, 0));
  poly(ctx, [[x0, y - 3], [x1, y - 3], [x1 - 26, y + 40], [x0 + 10, y + 44]], g);
  const streak = (x: number, yy: number, rx: number, ry: number): void => {
    ctx.beginPath();
    ctx.ellipse(x, yy, rx, ry, 0, 0, 6.29);
    ctx.fill();
  };
  for (let i = 0; i < 130; i++) {
    const x = x0 + (x1 - x0) * r();
    const yy = y + 2 + 40 * r() ** 1.6;
    ctx.fillStyle = rgba(i % 3 ? WARM_HI : 0x9fc4e4, 0.05 + 0.16 * r());
    streak(x, yy, 6 + 22 * r(), 0.7 + r());
  }
  ctx.fillStyle = rgba(0xcfe3f2, 0.35);
  for (let i = 0; i < 60; i++) streak(x0 + (x1 - x0) * r(), y - 1 + 2.4 * r(), 4 + 12 * r(), 0.8);
}

/** 背景を描く仕事の並び（どれも 20 ms まで） */
export function pierSteps(ctx: PenCtx, W: number): StoreArtJob[] {
  const g = gearGeo(W);
  const s = sceneOf(g.lamps);
  return [
    () => paintSky(ctx, s, PALETTE),
    () => paintClouds(ctx, s, PALETTE),
    () => paintRidges(ctx, s, PALETTE),
    ...seaSteps(ctx, s, PALETTE, SEA_CUTS),
    () => { paintFarPier(ctx, W, g.beamX); paintGantry(ctx, W, g); },
    () => paintHullWater(ctx, g.boatX + 6 * g.boatK, g.boatX + 736 * g.boatK, g.boatY),
  ];
}

/** 背景 1 枚（tex-store-pier。W × 720） */
export function pierPiece(scene: Phaser.Scene, W: number): StoreArtPiece {
  return storePiece(scene, 'pier', W, STAGE_H, STORE_BG_K, (ctx) => pierSteps(ctx, W), PIER_JOBS);
}

/** 吊りの品の後ろの物（tex-store-…。1 つの仕事でまとめて描く） */
export const PIER_SMALL = {
  /** 後ろの暗がり（縁は透明。品の幅 w・倍率 k = w / 760 なら、床の 150k 上を中心に 1.24w × 2(190k + 40) へ伸ばす） */
  halo: { w: 256, h: 256 },
  /** 台車から品へ広がる灯り（足し算。上の辺が軌道の下・下の辺が床。下の光の幅は絵の幅の 0.94） */
  cone: { w: 256, h: 256 },
  /** 裸の灯りのにじみ（足し算。中心が灯り。背景にも同じ物を描いてあるので、上に α 0〜0.15 で重ねて揺らす） */
  lamp: { w: 128, h: 128 },
  /** 台車と鉤（中央の上が軌道の下の縁から TROLLEY_UP 上） */
  trolley: { w: 60, h: 40 },
  /** 鉤から台の両端への 2 本の索（高さは伸ばして使う） */
  sling: { w: 304, h: 144 },
  /** 品を載せる木の台（上の辺が床の線） */
  pallet: { w: 316, h: 16 },
} as const;
export type PierSmall = keyof typeof PIER_SMALL;
/** 台車の絵の上の辺と、鉤の下（索の始まり）の、軌道の下の縁からの差 */
export const TROLLEY_UP = 12;
export const TROLLEY_HOOK = 23;

const SMALL_PAINT: Readonly<Record<PierSmall, (ctx: PenCtx, w: number, h: number) => void>> = {
  halo: (ctx, w, h) => {
    glow(ctx, w / 2, h / 2, w / 2, 0x040a14, 0.95);
    glow(ctx, w / 2, h / 2, w * 0.42, 0x040a14, 0.85);
  },
  cone: (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(WARM_HI, 0.34));
    g.addColorStop(1, rgba(WARM, 0.03));
    ctx.globalCompositeOperation = 'lighter';
    // 縁は 3 枚重ねて柔らかく
    ctx.globalAlpha = 1 / 3;
    for (const k of [0.94, 1, 1.06]) poly(ctx, [[w * (0.5 - 0.047 * k), 0], [w * (0.5 + 0.047 * k), 0], [w * (0.5 + 0.47 * k), h], [w * (0.5 - 0.47 * k), h]], g);
    ctx.globalAlpha = 1;
    glow(ctx, w / 2, h * 0.61, w * 0.44, WARM, 0.24, h * 0.36);
  },
  lamp: (ctx, w, h) => paintLamp(ctx, w / 2, h / 2),
  trolley: (ctx, w) => {
    const c = w / 2;
    rr(ctx, c - 27, 6, 54, 13, 3, flatG(ctx, 4, 18, 0x5b6976), rgba(0xffd9a0, 0.4), 1);
    for (const s of [-14, 14]) dot(ctx, c + s, 5, 4.5, 0x8796a5);
    for (const s of [-3, 3]) line(ctx, [[c + s, 17], [c + s, 26]], 0xb9c8d6, 1.6, 0.8);
    rr(ctx, c - 7, 23, 14, 13, 3, rgba(0xe0a040, 1), rgba(0x3a2508, 1), 1);
  },
  sling: (ctx, w, h) => {
    for (const x of [1, w - 1]) line(ctx, [[w / 2, 0], [x, h]], 0xb9c8d6, 1.6, 0.5);
  },
  pallet: (ctx, w) => {
    rr(ctx, 0, 0, w, 9, 2, flatG(ctx, 0, 9, 0x6b4c2c));
    ctx.fillStyle = rgba(0xffdcae, 0.5);
    ctx.fillRect(0, 0, w, 1.4);
    for (const s of [-0.7, 0, 0.7]) rr(ctx, w / 2 + (s * (w - 16)) / 2 - 13, 9, 26, 6, 1, flatG(ctx, 9, 15, 0x4a321c));
  },
};

/** 小さい絵を 1 つの仕事でまとめて描く（にじみは 1 倍・形のある物は端末の倍率） */
export function pierSmallPieces(scene: Phaser.Scene): StoreArtPiece[] {
  const all = (Object.keys(PIER_SMALL) as PierSmall[]).map((id) => {
    const { w, h } = PIER_SMALL[id];
    const soft = id === 'halo' || id === 'cone' || id === 'lamp';
    return storePiece(scene, id, w, h, soft ? 1 : Math.max(1, RENDER_SCALE), (ctx) => [() => SMALL_PAINT[id](ctx, w, h)]);
  });
  return storeTogether(all);
}

/** 殴り込みの暗がり（左の帯は桟橋の番号の手前まで・上下の帯も短い＝母港の絵を残す） */
const SCRIM_RAID = { leftOut: 34, topY: 110, bottomY: 400 };
/** 字を読ませる暗がり（画面いっぱいに伸ばして背景と絵の上に敷く。colW は説明の列の幅） */
export function scrimPiece(scene: Phaser.Scene, name: 'gear' | 'raid', W: number, colW: number): StoreArtPiece {
  const { texW: w, texH: h } = STAGE_SCRIM;
  const o = name === 'raid' ? SCRIM_RAID : STAGE_SCRIM;
  return storePiece(scene, `scrim-${name}`, w, h, 1, (ctx) => [() => {
    const band = (x0: number, y0: number, x1: number, y1: number, stops: readonly (readonly [number, number])[]): void => {
      const f = ctx.createLinearGradient(x0, y0, x1, y1);
      for (const [t, a] of stops) f.addColorStop(t, `rgba(3,7,14,${a})`);
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, w, h);
    };
    band(0, 0, ((STAGE_INFO.x + colW + o.leftOut) * w) / W, 0, [[0, 0.88], [0.6, 0.76], [0.84, 0.3], [1, 0]]);
    band(0, 0, 0, (o.topY * h) / STAGE_H, [[0, 0.8], [0.6, 0.5], [1, 0]]);
    band(0, h, 0, (o.bottomY * h) / STAGE_H, [[0, 0.97], [0.5, 0.86], [0.76, 0.42], [1, 0]]);
  }]);
}
