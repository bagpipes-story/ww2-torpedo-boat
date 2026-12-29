// 運天港の魚雷艇ドックの絵（v0.13.17 IP1。jp_03。Phaser に依らない）: 壕ごとに 1 枚＝コンクリートの岸壁とエプロン・引き上げ斜路・崖の下のアーチの坑口・石灰岩の崖・木立ち（座標は壕の x と岸の線から。値は config/evac-dock-art-config）。
// 前の絵（丸い井戸のような口が 1 つ・細い線路・3 つとも同じ絵）を替えた。隠れ場所の点・斜路の軸と幅・口の中心・上げた艇が消える所は同じ。光と影は陸の絵と同じ（assets/evac-rock の岩の紙）。
// 坑口（assets/evac-dock-mouth）の屋根は別の小さい 1 枚（paintDockRoof）にも写す: 艇の上に重ねるので、艇は口の梁をくぐって暗がりへ消える。木は陸の絵と同じ部品（assets/evac-dock-wood）。
import { EVAC_ART_SEED, FOAM_RGB, ROCK_LIMESTONE, SHOAL_RGB } from '../config/evac-art-config';
import {
  APRON_BACK_M, APRON_Z, DOCK_ART_HALF_W_M, DOCK_ART_LAND_M, DOCK_ART_SEA_M, DOCK_COLOR as C, DOCK_PX_PER_M, DOCKS, PORTAL as A, QUAY_COPE_M, QUAY_FRONT_M, RAMP_COPE_M, RAMP_RISE, RAMP_Z0, type DockSpec,
} from '../config/evac-dock-art-config';
import { EVAC_RAMP_W_M } from '../config/evac-config';
import { PIECE_SHADOW_RGB } from '../config/land-kit-config';
import type { LandRgb } from '../config/land-palette-config';
import { SeededRng } from '../core/rng';
import { cutRoof, foot, headBack, OX, portal } from './evac-dock-mouth';
import { dockProps, dockRigging } from './evac-dock-props';
import { sink, slipPixel, slipWaves, TRACK_RGB, trackAt } from './evac-dock-track';
import { dockWood, dropDockKit } from './evac-dock-wood';
import { limestone, RockCells, RockSheet } from './evac-rock';
import { clamp01, lerp, smooth } from './land-noise';
import type { LandPixels } from './land-sprite';

const W = EVAC_RAMP_W_M / 2;
const rampZ = (y: number): number => RAMP_Z0 + RAMP_RISE * Math.max(-8, Math.min(26, y));
/** 作った絵から写した屋根（paintDockRoof が受け取るまで） */
const roofs = new Map<number, LandPixels>();

export function* paintDock(i: number, seaM: number): Generator<void, LandPixels> {
  const d = DOCKS[i % DOCKS.length]!, seed = EVAC_ART_SEED + 100 * d.seed, rng = new SeededRng(seed), HW = DOCK_ART_HALF_W_M;
  const sh = new RockSheet(-HW, -DOCK_ART_SEA_M, HW * 2, DOCK_ART_SEA_M + DOCK_ART_LAND_M, DOCK_PX_PER_M, seed + 20);
  yield* cliff(sh, d, seed);
  yield* concrete(sh, d, seed);
  yield* portal(sh, d);
  yield* rubble(sh, d, seed);
  yield* dockProps(sh, d, rng);
  yield* sh.light();
  const far = yield* sh.distance(20), rip = slipWaves();
  yield* sh.under(-HW, -DOCK_ART_SEA_M, HW, DOCK_ART_LAND_M, (x, y, o) => {
    const front = Math.min(x - d.x0, d.x1 - x), q = front > 0 ? Math.max(0, QUAY_FRONT_M - y) : far(x, y), sea = smooth(24, 14, y); // 岸壁の前は面からの遠さ（防舷材ごとの輪にしない）
    if (Math.abs(x) < W + 14 && y < 0) slipPixel(sh, rip, x, y, o, seaM, W);
    if (q >= 20) return;
    const out = smooth(W - 3, W + 4, Math.abs(x));
    sh.over(o, SHOAL_RGB, 0.4 * sea * (1 - smooth(1, 12, q)) * out);
    sh.over(o, PIECE_SHADOW_RGB, 0.55 * sh.shadow(o, 0.4) * (1 - 0.45 * sea));
    // 細い泡の線: 太さも濃さもふぞろいで、所々で切れる
    const n = sh.fine.at(x * 0.55, y * 0.7), long = sh.soft.at(x * 0.8 + 70, 30), at = 0.9 + 1.5 * (sh.fine.at(x * 0.3, 77) - 0.4) + 1.2 * (n - 0.5);
    sh.over(o, FOAM_RGB, 0.46 * sea * out * smooth(0.38, 0.62, long + 0.5 * (n - 0.5)) * (1 - smooth(0.35, 0.9 + 0.9 * long, Math.abs(q - at))));
  });
  // 斜路の波打ち際: 水に沈む所は海の中の斜路と同じ色へ溶かし、細い泡の線が少し揺れる
  yield* sh.each(-W, -10, W, 6, (x, y, o) => {
    if (y < 0) {
      trackAt(x, y, 1.9, sh.fine.at(x, y), sh.soft.at(x, y));
      sink(-y - 3, seaM, 2 * rip.at(x, y) - 1);
      sh.over(o, TRACK_RGB as unknown as LandRgb, y < QUAY_FRONT_M ? 0 : smooth(0, -4, y));
      sh.over(o, PIECE_SHADOW_RGB, 0.3 * smooth(-W + 5, -W, x)); // 左の岸壁の影
    }
    const u = y + 1.6 + 3 * (sh.soft.at(x * 1.7, 40) - 0.5) + 1.8 * (sh.fine.at(x, 9) - 0.5); // 斜路を横切る波の縁＝レールが水から出る所
    sh.over(o, FOAM_RGB, 0.66 * smooth(1.4, 0.35, Math.abs(u)));
    sh.over(o, C.deep, 0.24 * smooth(5, 0, u) * smooth(-0.5, 0.5, u)); // 濡れた所
  });
  yield* dockRigging(sh, d);
  yield* dockWood(sh, d, rng);
  roofs.set(i, cutRoof(sh, d));
  return sh.out;
}

/** 石灰岩の崖: 足元の線から切り立ち、奥へ段で上がって森の下へ消える */
function* cliff(sh: RockSheet, d: DockSpec, seed: number): Generator<void> {
  const big = new RockCells(seed + 22, 15, 1.3), small = new RockCells(seed + 23, 6.4), P = new Float32Array(3);
  yield* sh.each(-92, 24, 92, 92, (x, y, o) => {
    const ax = Math.abs(x), w = 10 * (sh.soft.at(x, y + 300) - 0.5) + 3 * (sh.fine.at(x, y) - 0.5);
    const e = Math.min(y - foot(ax), (84 - ax) * 0.8 + 1.4 * w, 76 - y + 1.4 * w); // 縁から内へ m
    if (e < -1 || (d.portal === 'vault' ? ax < OX && y < A.back : d.portal === 'head' && ax < 38 && y < headBack(ax))) return;
    const a = big.at(x + w, y), id = a.id, gap = a.gap, b = small.at(x, y), f = sh.fine.at(x, y), t = y - foot(ax) + 5 * (id - 0.5) + 0.8 * w, deep = smooth(0.35, 0.65, sh.soft.at(x, y + 900));
    const z = 9 + 6 * smooth(6.4, 8, t) + 6 * smooth(16.4, 18, t) + 5 * smooth(27.4, 29, t) - 9 * smooth(38, 56, t) + 1.8 * (id - 0.5) + 1.5 * (b.id - 0.5) - (0.5 + 2.4 * deep) * (1 - smooth(0.1, 1.3, gap)) - 0.8 * (1 - deep) * (1 - smooth(0, 0.7, b.gap)) + 1.4 * (f - 0.5);
    limestone(sh, x, y, 0.4 * id + 0.25 * b.id + 0.35 * f, Math.min(1, 0.4 + e / 14), ROCK_LIMESTONE, P);
    const l = d.portal === 'rock' ? 1 : 0.94;
    sh.put(o, Math.max(2, z * Math.min(1, smooth(-1, 1, y - foot(ax)), smooth(-2, 8, e))), clamp01(e * 0.5 + 0.5), P[0]! * l, P[1]! * l, P[2]! * l);
  });
}

/** 岸壁・エプロン・斜路（1 画素ずつ。打ち継ぎの目地と汚れ） */
function* concrete(sh: RockSheet, d: DockSpec, seed: number): Generator<void> {
  const tone = new SeededRng(seed + 5), slab = Float32Array.from({ length: 512 }, () => tone.next()), P = TRACK_RGB;
  yield* sh.each(d.x0 - 8, QUAY_FRONT_M, d.x1 + 8, 54, (x, y, o) => {
    const ax = Math.abs(x), f = sh.fine.at(x, y), m = sh.soft.at(x, y), side = x < 0 ? x - d.x0 : d.x1 - x;
    if (ax < W) {
      if (y > A.y + A.inY) return;
      trackAt(x, y, 2, f, m);
      sh.put(o, rampZ(y), 1, P[0]!, P[1]!, P[2]!);
      return;
    }
    const back = APRON_BACK_M + 5 * (m - 0.5), wild = Math.min(side + (y > 26 ? 6 * (m - 0.3) : 0.6), back + 9 - y + 6 * (f - 0.5)); // 土の縁は森へほどける
    if (wild < 0) return;
    const cope = Math.min(y - QUAY_FRONT_M, ax - W, side) < QUAY_COPE_M, i = Math.floor((x + 400) / 11), j = Math.floor((y + 406) / 11), u = (((x + 400) % 11) + 11) % 11, v = (((y + 406) % 11) + 11) % 11;
    const T = slab[(i * 31 + j * 17) & 511]!, dirt = smooth(back - 5, back + 1, y + 5 * (f - 0.5));
    let z = APRON_Z;
    if (cope && y < 24) {
      z += 0.8;
      const l = 0.95 + 0.14 * f;
      for (let e = 0; e < 3; e++) P[e] = C.cope[e]! * l * (ax - W < RAMP_COPE_M && y > QUAY_FRONT_M + QUAY_COPE_M && ax - W > RAMP_COPE_M - 0.6 ? 0.8 : 1);
      z -= (((y < QUAY_FRONT_M + QUAY_COPE_M ? x : y) + 402) % 8) < 0.6 ? 0.4 : 0; // 笠石の継ぎ目
    } else {
      const l = 0.86 + 0.16 * T + 0.14 * f, s = 0.5 * smooth(0.56, 0.8, m) + 0.25 * smooth(0.6, 0.9, f), g = u < 0.6 || v < 0.6 ? 0.55 * (1 - dirt) : 0;
      for (let e = 0; e < 3; e++) P[e] = lerp(lerp(lerp(C.apron[e]! * l, C.stain[e]!, s), C.dirt[e]! * (0.86 + 0.3 * f), dirt), C.joint[e]!, g);
    }
    sh.put(o, z - 3 * dirt, clamp01(wild * 0.4), P[0]!, P[1]!, P[2]!);
  });
}

/** 岸壁の端の捨て石: 岸壁の高さから浜へ斜めに下りる石積み（四角い角を残さない） */
function* rubble(sh: RockSheet, d: DockSpec, seed: number): Generator<void> {
  const stone = new RockCells(seed + 24, 6.2, 0.86), P = new Float32Array(3);
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? d.x0 : d.x1;
    yield* sh.each(x0 - 34, -12, x0 + 34, 44, (x, y, o) => {
      const u = (x - x0) * side, w = 5 * (sh.soft.at(x, y + 60) - 0.5) + 3 * (sh.fine.at(x, y) - 0.5);
      if (u < -2 || u > 30) return;
      const e = Math.min(y - lerp(QUAY_FRONT_M + 1, 17, clamp01(u / 27) ** 1.3) + w, 28 - u + w, 38 - y + w), c = stone.at(x + 0.6 * w, y);
      if (e + 2.4 * (c.id - 0.5) < 0) return;
      const f = sh.fine.at(x, y), k = clamp01((e + 1) / 9), z = 0.6 + 3.6 * k * (1 - 0.5 * u / 28) + 1.5 * (c.id - 0.3) - 1.5 * (1 - smooth(0, 1.2, c.gap)) + 0.5 * f;
      limestone(sh, x, y, 0.6 * c.id + 0.3 * f, 0.2 + k, ROCK_LIMESTONE, P);
      const l = 0.66 + 0.12 * c.id;
      sh.put(o, Math.max(0.5, z), clamp01((e + 2.4 * (c.id - 0.5)) * 2), P[0]! * l, P[1]! * l, P[2]! * l);
    });
  }
}

/** 任務の絵を下ろす時: 使わなかった写しも捨てる */
export function dropDockRoofs(): void {
  roofs.clear();
  dropDockKit();
}
/** 屋根の 1 枚。写しが無ければ（途中で捨てた時）作り直す */
export function* paintDockRoof(i: number, seaM: number): Generator<void, LandPixels> {
  if (!roofs.has(i)) yield* paintDock(i, seaM);
  const r = roofs.get(i)!;
  roofs.delete(i);
  return r;
}
