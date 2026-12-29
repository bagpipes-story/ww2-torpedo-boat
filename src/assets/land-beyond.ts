// 海域の縁の外の陸（Phaser に依らない式）: 陸と岸の帯は縁の線で切れず、縁の外へ同じ模様のまま続いて、外の海（systems/sea-plane）の波が消える頃に無地の海の色へ溶ける。動ける広さ・陸の規則・海図は同じ（絵だけ）。
// 濃さは LAND_BEYOND.fade の節の折れ線＝絵の四隅の α だけで出せる（数枚・毎フレームの仕事なし）。使うのは assets/land-quads（陸の絵）・systems/shoal-fx（浅瀬）。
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
/** 四隅の濃さを持てない描画（Canvas）の 1 段の濃さの差の上限 */
const FLAT_STEP = 0.08;
const FINE_M: readonly number[] = LAND_BEYOND.fade.flatMap(([t, a], i, F) => {
  const q = F[i + 1];
  if (!q) return [t * LAND_BEYOND.fadeM];
  const n = Math.ceil((a - q[1]) / FLAT_STEP);
  return Array.from({ length: n }, (_, k) => (t + ((q[0] - t) * k) / n) * LAND_BEYOND.fadeM);
});
/** 縁の外の濃さの節 m（縁からの距離）。fine は Canvas のための細かい節 */
export const fadeNodes = (fine: boolean): readonly number[] => (fine ? FINE_M : NODES_M);

/** x に並べる絵 1 枚: 左端 m・絵の行（岸の帯の 0／1）・絵の中の始まりと幅 m・左右反転 */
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
export function splitTiles(tiles: readonly LandTile[], width: number, fine = false): { inner: LandTile[]; outer: LandPiece[] } {
  const at0 = fadeNodes(fine), stops = [...at0.map((d) => -d), ...at0.map((d) => width + d)].sort((a, b) => a - b);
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
