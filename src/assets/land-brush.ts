// 陸の地の 1 画素の筆（v0.13.17。Phaser に依らない）: assets/land-ground が場所の値を入れ、岸の際（land-edge-*）・林の床や畑（land-veg-*）の描き方が色を置く。確保しない（1 枚につき 1 本を使い回す）。
import type { LandPalette, LandRgb } from '../config/land-palette-config';
import type { LandLook } from '../config/land-place-types';

export class LandBrush {
  // ---- 場所（land-ground が画素ごとに入れる） ----
  /** 世界の x m・岸の線からの奥行き d m・水からの距離 D m（乱れ込み。陸が正） */
  x = 0;
  d = 0;
  D = 0;
  /** 岸の際の幅 m（land-zones の belt。マングローブの沼は負）・浜の広さの乱れ 0〜1 */
  sw = 0;
  q = 0;
  /** 細かい乱れ −0.5〜0.5・濃淡 0〜1・林の疎密・川の水際までの m */
  e = 0;
  T = 0;
  P = 0;
  river = 0;
  /** 細かい粒 −1〜1 と、その月の光の側 −1〜1 */
  gr = 0;
  bu = 0;
  /** 行の中の番号（畑の間引き） */
  i = 0;
  look!: LandLook;
  pal!: LandPalette;
  // ---- 結果: 色と明るさ ----
  r = 0;
  g = 0;
  b = 0;
  lit = 1;
  /** 下の海が透ける割合 0〜1（沼の水路。奥では透かさない＝海を塗っていない） */
  hole = 0;

  set(c: LandRgb): void { this.r = c[0]; this.g = c[1]; this.b = c[2]; }
  /** 色 c へ t（0〜1）寄せる */
  mix(c: LandRgb, t: number): void {
    if (t <= 0) return;
    const k = t > 1 ? 1 : t;
    this.r += (c[0] - this.r) * k; this.g += (c[1] - this.g) * k; this.b += (c[2] - this.b) * k;
  }
}
