// 海域の縁の外の陸（Phaser に依らない式）: 陸と岸の帯は縁の線で切れず、縁の外へ同じ模様のまま続いて、外の海（systems/sea-plane）の波が消える頃に無地の海の色へ溶ける。動ける広さ・陸の規則・海図は同じ（絵だけ）。
// 濃さは LAND_BEYOND.fade の節の折れ線＝絵の四隅の α だけで出せる（数枚・毎フレームの仕事なし）。使うのは systems/land-fill（塗り）・coast-fx（帯）・backdrop-fx（丘）・shoal-fx（浅瀬）。
import { LAND_BEYOND } from '../config/sea-art-config';

/** 縁の線から外へ d m の陸の濃さ（縁の内は 1・fadeM から先は 0） */
export function landShare(d: number): number {
  const N = LAND_BEYOND.fade;
  const t = Math.max(0, d) / LAND_BEYOND.fadeM;
  if (t >= 1) return 0;
  let i = 0;
  while (t > N[i + 1]![0]) i++;
  const [t0, a] = N[i]!;
  const [t1, b] = N[i + 1]!;
  return a + ((b - a) * (t - t0)) / (t1 - t0);
}
const NODES_M: readonly number[] = LAND_BEYOND.fade.map(([t]) => t * LAND_BEYOND.fadeM);

/** x に並べる絵 1 枚: 左端 m・絵の行（岸の帯の 0／1）・絵の中の始まりと幅 m・左右反転（assets/coast-shape の CoastBob と同じ形） */
export interface LandTile {
  readonly x: number;
  readonly row: 0 | 1;
  readonly cut: number;
  readonly w: number;
  readonly flipX: boolean;
}
/** 縁の外の 1 切れ: 左の端と右の端の濃さ */
export interface LandPiece extends LandTile {
  readonly aL: number;
  readonly aR: number;
}

/** 並び tiles（1 枚 period m・端は 1 枚おきに反転して続く）を、縁の外の fadeM まで続ける（left・right はその側の端が海域の縁の外にあるか）。続ける側の端の透明な行（行 1）はふつうの行に */
export function extendTiles(tiles: readonly LandTile[], period: number, left: boolean, right: boolean, width: number): LandTile[] {
  const out = tiles.map((t) => ({ ...t }));
  if (out.length === 0) return out;
  if (left) {
    out[0]!.row = 0;
    for (let x = out[0]!.x - period, flipX = !out[0]!.flipX; x + period > -LAND_BEYOND.fadeM; x -= period, flipX = !flipX) out.unshift({ x, row: 0, cut: 0, w: period, flipX });
  }
  if (right) {
    const e = out[out.length - 1]!;
    e.row = 0;
    for (let x = e.x + e.w, flipX = !e.flipX; x < width + LAND_BEYOND.fadeM; x += period, flipX = !flipX) out.push({ x, row: 0, cut: 0, w: period, flipX });
  }
  return out;
}

/** 海域の縁（x 0 と width）で分ける: inner は縁の内（濃いまま）・outer は縁の外を濃さの節で切った物 */
export function splitTiles(tiles: readonly LandTile[], width: number): { inner: LandTile[]; outer: LandPiece[] } {
  const stops = [...NODES_M.map((d) => -d), ...NODES_M.map((d) => width + d)].sort((a, b) => a - b);
  const inner: LandTile[] = [];
  const outer: LandPiece[] = [];
  for (const t of tiles) {
    const end = t.x + t.w;
    const at = [t.x, ...stops.filter((s) => s > t.x && s < end), end];
    for (let i = 0; i + 1 < at.length; i++) {
      const [a, b] = [at[i]!, at[i + 1]!];
      const piece: LandTile = { x: a, row: t.row, cut: t.cut + (t.flipX ? end - b : a - t.x), w: b - a, flipX: t.flipX };
      if (a >= 0 && b <= width) inner.push(piece);
      else {
        const [aL, aR] = [landShare(Math.max(-a, a - width)), landShare(Math.max(-b, b - width))];
        if (aL > 0 || aR > 0) outer.push({ ...piece, aL, aR });
      }
    }
  }
  return { inner, outer };
}

/** 陸の塗りの溶ける四角 1 つ: x・岸の線から陸の奥への距離 d（m）と大きさ・濃さ [岸の側の左, 岸の側の右, 奥の左, 奥の右] */
export interface LandCell {
  readonly x: number;
  readonly d: number;
  readonly w: number;
  readonly h: number;
  readonly a: readonly [number, number, number, number];
}
/** 陸の区間 x0〜x1（縁の外に出ている側だけ外へ続く）の、濃い四角（縁の内 × 奥行き depthM）のまわりの溶ける四角 */
export function landCells(x0: number, x1: number, width: number): LandCell[] {
  const side = (v: number): number => Math.max(0, -v, v - width);
  const xs = [Math.max(0, x0), Math.min(width, x1)];
  if (x0 < 0) xs.unshift(...NODES_M.slice(1).map((d) => -d).reverse());
  if (x1 > width) xs.push(...NODES_M.slice(1).map((d) => width + d));
  const ds = [0, ...NODES_M.map((d) => LAND_BEYOND.depthM + d)];
  const share = (x: number, d: number): number => landShare(Math.hypot(side(x), Math.max(0, d - LAND_BEYOND.depthM)));
  const out: LandCell[] = [];
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ds.length; j++) {
    const [a, b, c, e] = [xs[i]!, xs[i + 1]!, ds[j]!, ds[j + 1]!];
    if (b <= a || (j === 0 && a >= 0 && b <= width)) continue; // 濃い四角は呼ぶ側が塗る
    out.push({ x: a, d: c, w: b - a, h: e - c, a: [share(a, c), share(b, c), share(a, e), share(b, e)] });
  }
  return out;
}
