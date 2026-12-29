// 部品の置き方の 1 組（v0.13.17）: 場所を cell m の升に分け、升ごとに乱れた 1 点で rule に聞く。乱れは升の番号と id だけで決まる＝切れや段が違っても同じ木（継ぎ目が無い）・組を足しても他の組は動かない。
import type { PieceId } from '../config/land-kit-config';
import type { CellRng } from './land-noise';

/** 置く部品（null は置かない）。D は水からの距離 m */
export type LandRule = (x: number, d: number, D: number, r: CellRng) => PieceId | null;
export interface LandPass {
  /** 乱れの元（岸の中で重ならない名） */
  readonly id: string;
  /** 重ねる順: 0 岩と草・1 低い木・2 林の木・3 椰子・4 高い木 */
  readonly layer: 0 | 1 | 2 | 3 | 4;
  readonly cell: number;
  /** 升の中でのずれ 0〜1（並木は小さく） */
  readonly jitter: number;
  /** 開けた地面に落ちる長い影か */
  readonly long: boolean;
  /** 水からの距離の範囲 m */
  readonly D: readonly [number, number];
  /** 置く所の限り（目印の木）: 中心の x・d と半分の広さ m。ここに掛からない切れでは升を調べない */
  readonly box?: readonly [number, number, number, number];
  readonly rule: LandRule;
}
