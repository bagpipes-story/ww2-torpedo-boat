// 焼いた切れを世界に並べる四角（v0.13.17。Phaser に依らない）: 海域の縁の内はそのまま・縁の外は反対の端の続きを同じ絵から並べて、LAND_BEYOND の濃さ（assets/land-beyond の landShare）で外の海へ溶かす。
// 奥は一番奥の段の同じ絵を繰り返す。隣り合う四角は同じ世界の点で同じ絵の画素の境（整数 px）と同じ濃さ＝すき間も段も見えない（tests/land-quads）。
import { LAND_BANDS, LAND_DEEP_BLEND_M, LAND_SURF_SWEEP } from '../config/land-art-config';
import { LAND_BEYOND } from '../config/sea-art-config';
import { fadeNodes, landShare } from './land-beyond';
import { beyondShift, type LandShore } from './land-source';
import { LAND_SURF_BAND, type LandTile } from './land-tiles';

export interface LandQuad {
  /** 世界の m */
  readonly x: number; readonly y: number; readonly w: number; readonly h: number;
  /** 絵の中の px */
  readonly fx: number; readonly fy: number; readonly fw: number; readonly fh: number;
  /** 濃さ [左上, 右上, 左下, 右下] */
  readonly a: readonly [number, number, number, number];
  /** 左の辺・右の辺が、焼けていないかもしれない隣の切れとの境か（soft の時だけ。−1 左の隣・1 右の隣・0 ちがう） */
  readonly side: readonly [-1 | 0, 0 | 1];
  /** 灯りを受ける割合 [左の辺, 右の辺]: 上に別の絵が溶けて重なる所は、その分を引く（systems/land-light。光を 2 度足さない） */
  readonly lit: readonly [number, number];
  /** 寄せ波の段（0 波打ち際・1 沖。陸は −1） */
  readonly surf: -1 | 0 | 1;
}
/** ここから奥は溶けて続きへ */
const DEEP = LAND_BANDS[1][1] - LAND_DEEP_BLEND_M;
/** 縁の外で 2 つの段を分ける奥行き m（手前の段が溶け始める所） */
const SPLIT = LAND_BANDS[1][0] + 2;
/** 奥へ続ける絵の 1 段の高さ m（一番奥の段の、溶ける所の手前まで） */
const STEP = DEEP - LAND_BANDS[1][0];
/** 水道のある岸の右の縁の外: 反対の端の続き → 水道の先の陸へ、重ねて溶かす範囲 m */
const CROSS: readonly [number, number, number] = [150, 440, 470];

/** 寄せ波の時のずれ（切れ t の絵の px の所）: 絵の x の周期の式＝隣の切れとも、縁の外の写しとも、境で同じ（白さが縦の線で段にならない） */
export const surfPhase = (sh: LandShore, t: LandTile, px: number): number => LAND_SURF_SWEEP[1] * Math.sin(((Math.PI * 2 * Math.max(1, Math.round(sh.period / LAND_SURF_SWEEP[0]))) / sh.period) * (t.q.x0 + px / t.q.s));

/** fine は四隅の濃さを持てない描画（Canvas）の時: 縁の外を細かく切って、平らな濃さの段を目立たせない。softM ＞ 0 なら、切れの左右の端を softM m の帯に分ける（隣が焼けるまで端を下の塗りへ溶かす＝四角く切れて見えない。systems/land-fx） */
export function landQuads(sh: LandShore, t: LandTile, softM = 0, fine = false): LandQuad[] {
  const NODES = fadeNodes(fine);
  const soft = Math.min(softM, t.q.wM / 2 - 2);
  const out: LandQuad[] = [];
  const { width: W, period: P } = sh, F = LAND_BEYOND.fadeM, shift = beyondShift(sh);
  const { q } = t;
  /** x0〜x1 に、絵を dx ずらして（絵の x ＝ 世界の x ＋ dx）。from〜to は左から溶かして重ねる幅。under はその幅で上に重ねられる側 */
  const run = (x0: number, x1: number, dx: number, from = 0, to = 0, under = false): void => {
    const ramp = (x: number): number => (to > from ? Math.max(0, Math.min(1, (x - from) / (to - from))) : 1);
    const share = (x: number, d: number): number => landShare(Math.hypot(Math.max(0, -x, x - W), Math.max(0, d - DEEP))) * (under ? 1 : ramp(x));
    const a = Math.max(x0, q.x0 - dx), b = Math.min(x1, q.x0 + q.wM - dx);
    if (b - a < 1) return;
    const [e0, e1] = [q.x0 - dx, q.x0 + q.wM - dx]; // 切れの端
    const cuts = [...(soft > 0 ? [e0 + soft, e1 - soft] : []), from, to, ...NODES.flatMap((n) => [-n, W + n])].filter((x) => x > a + 1 && x < b - 1);
    const xs = [a, ...[...new Set(cuts)].sort((p, r) => p - r), b];
    const rows = t.band === LAND_SURF_BAND ? 2 : 1, H = q.h / rows;
    const out1 = x0 >= W || x1 <= 0; // 縁の外（濃さが 1 に満たない）: 段を重ねない＝重なりが濃い帯に見えない
    /** 奥行き d0〜d1 に、絵の奥行きを dd ずらして */
    const strip = (d0: number, d1: number, dd: number, surf: LandQuad['surf']): void => {
      const ds = [d0, ...(surf < 0 ? NODES.map((n) => DEEP + n).filter((d) => d > d0 + 1 && d < d1 - 1) : []), d1];
      for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ds.length; j++) {
        const [xa, xb, da, db] = [xs[i]!, xs[i + 1]!, ds[j]!, ds[j + 1]!];
        const near = [share(xa, da), share(xb, da)] as const, far = [share(xa, db), share(xb, db)] as const;
        if (Math.max(...near, ...far) <= 0) continue;
        const px = Math.round((xa + dx - q.x0) * q.s), pw = Math.round((xb + dx - q.x0) * q.s) - px;
        const v = (d: number): number => Math.round((q.sign > 0 ? d + dd - q.d0 : q.d0 + H / q.s - (d + dd)) * q.s);
        const py = Math.min(v(da), v(db)), ph = Math.abs(v(db) - v(da));
        const [top, low] = q.sign > 0 ? [near, far] : [far, near];
        out.push({ x: xa, y: sh.y + (q.sign > 0 ? da : -db), w: xb - xa, h: db - da, fx: px, fy: py + (surf > 0 ? H : 0), fw: pw, fh: ph, a: [top[0], top[1], low[0], low[1]], side: [soft > 0 && xa < e0 + soft - 1 ? -1 : 0, soft > 0 && xb > e1 - soft + 1 ? 1 : 0], lit: under ? [1 - ramp(xa), 1 - ramp(xb)] : [1, 1], surf });
      }
    };
    const end = q.d0 + H / q.s;
    if (t.band === LAND_SURF_BAND) {
      strip(q.d0, end, 0, 1);
      strip(q.d0, end, 0, 0);
      return;
    }
    if (t.band === 1) for (let k = 3; k > 0; k--) strip(DEEP + STEP * (k - 1), DEEP + STEP * k, -STEP * k, -1); // 奥の続き（溶ける端の下）
    if (out1) strip(t.band === 0 ? q.d0 : SPLIT, t.band === 0 ? Math.min(end, SPLIT) : DEEP, 0, -1);
    else strip(q.d0, end, 0, -1);
  };
  if (P !== W) { // 左の端に陸の無い岸: 右の縁の外までの絵がある
    run(0, W, 0);
    run(W, P, 0);
    return out;
  }
  if (sh.left) run(-F, 0, W);
  if (sh.right) {
    if (shift > 0) { run(W, W + CROSS[2], -W, W + CROSS[0], W + CROSS[1], true); run(W + CROSS[0], W + F, -shift, W + CROSS[0], W + CROSS[1]); } else run(W, W + F, -W);
  }
  run(0, W, 0);
  return out;
}
