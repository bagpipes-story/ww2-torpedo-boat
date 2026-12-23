// 出撃準備の敵の識別表の艦影（v0.13.5。Canvas 2D・1 回だけ。Phaser なし）: Title の一枚絵の輪郭（assets/poster-ships）を小さく赤で。
// 長さは同じ列で大きさの順が見えるだけの差（実寸の比ではない）。表に無い id は影なし・名だけ。
import { BRF_WARN } from '../config/briefing-layout-config';
import type { PosterCtx, PosterPalette, PosterShipKind } from '../config/title-poster-types';
import { paintBackFx } from './poster-fx';
import { rgba } from './poster-scene';
import { paintShip } from './poster-ships';

type RecogKind = { ship: PosterShipKind; len: number } | { plane: 'carrier' | 'boat'; len: number };

const RECOG: Readonly<Record<string, RecogKind>> = {
  ijn_destroyer: { ship: 'dd_jp', len: 78 },
  ijn_destroyer_mutsuki_enemy: { ship: 'dd_jp', len: 78 },
  us_destroyer: { ship: 'dd_us', len: 78 },
  ijn_cruiser_mogami: { ship: 'ca_mogami', len: 92 },
  ijn_battleship_fuso: { ship: 'bb_fuso', len: 100 },
  ijn_transport: { ship: 'transport', len: 80 },
  ijn_subchaser: { ship: 'sc', len: 58 },
  daihatsu_barge: { ship: 'daihatsu', len: 56 },
  us_pt_enemy: { ship: 'pt', len: 80 },
  de_sboat_enemy: { ship: 'sboat', len: 84 },
  us_carrier_aircraft: { plane: 'carrier', len: 72 },
  us_patrol_bomber: { plane: 'boat', len: 56 },
};

/** 赤い影の色（一枚絵の描き方の色の組のうち使う所だけ。ほかは使われない） */
const RED: PosterPalette = {
  skyTop: 0, skyMid: 0, skyLow: 0xff9a86, stars: 0, cloudLit: 0, cloudDark: 0, land: 0, landLit: 0xffd9c8, haze: 0, hazeA: 0,
  seaFar: 0, seaMid: 0, seaNear: 0, seaGlint: 0xffffff, seaDark: 0xb4483a, hull: 0xff9a86, rim: 0xffd9c8,
};

/** 影の長さ（論理 px。倍率 1）。表に無ければ 0 */
export function recogLength(id: string): number {
  return RECOG[id]?.len ?? 0;
}

/** 影 1 つ（中央 cx・喫水線 y・倍率 k）と、その下の細い水の線 */
export function paintRecog(ctx: PosterCtx, id: string, cx: number, y: number, k: number): void {
  const q = RECOG[id];
  if (!q) return;
  const len = q.len * k;
  if ('plane' in q) {
    paintBackFx(ctx, { t: 'plane', x: cx, y: y - 9, s: len, kind: q.plane, rot: q.plane === 'boat' ? -0.1 : 0 }, RED, 1);
    return;
  }
  paintShip(ctx, { kind: q.ship, x: cx, y, len, dir: 1 }, RED, 0xffe9dd, 0.8);
  const g = ctx.createLinearGradient(cx - len * 0.6, 0, cx + len * 0.6, 0);
  g.addColorStop(0, rgba(BRF_WARN, 0));
  g.addColorStop(0.5, rgba(BRF_WARN, 0.75));
  g.addColorStop(1, rgba(BRF_WARN, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - len * 0.6, y + 1, len * 1.2, 1.5);
}
