// 陸の絵がよける物の一覧（v0.13.17。Phaser に依らない・世界は読むだけ）: 砲台（絵の種類ごとの半径）・壕と斜路・崖の陰・揚陸の帯と字・陸の名の字。
// 読むのは: 川（近い川は描かない）・岬と波打ち際の揺れ（capWander）・草の開けた所・木と生け垣と岩（land-zones の blocked）・目印。場所の表の値が触れないことは tests/land-place が確かめる。
import { batteryLookOf } from '../config/battery-art-config';
import { CONVOY_LANDING_MARK_LABEL, CONVOY_LANDING_MARK_LABEL_OFFSET_M, CONVOY_LANDING_MARK_PAD_M } from '../config/convoy-config';
import { CAVE_ART_DOWN_M, CAVE_ART_HALF_W_M, COVER_ART_HALF_W_M, COVER_ART_LAND_M } from '../config/evac-art-config';
import { EVAC_CAVE_DEPTH_M, EVAC_ISLAND_LABEL_PX, EVAC_ISLAND_LAND_M, EVAC_RAMP_W_M } from '../config/evac-config';
import { COAST_LABEL_FONT_PX } from '../config/hunt-config';
import { LAND_CALM_WANDER_M, LAND_GUN_CLEAR_M, LAND_LANDING_PAD_M } from '../config/land-art-config';
import { LANDING_MARK_HALF_M } from '../config/landing-config';
import { convoyLandingMark } from '../core/convoy';
import { SHELTER_CAVE } from '../core/evac-data';
import { landingMarkX } from '../ui/ally-ship-view';
import { lerp, smooth, wrapDx } from './land-noise';
import type { LandSource } from './land-source';

/** gun 砲台・cave 壕の岩の絵・slip 斜路・cover 崖の陰の絵・landing 揚陸の帯・label 字 */
export type LandAvoidKind = 'gun' | 'cave' | 'slip' | 'cover' | 'landing' | 'label';
/** 中心 x・d（岸の線から陸の奥へ m）と半分の広さ。round は楕円（砲台） */
export interface LandAvoid { readonly kind: LandAvoidKind; readonly x: number; readonly d: number; readonly hw: number; readonly hd: number; readonly round: boolean }

const box = (kind: LandAvoidKind, x: number, hw: number, d0: number, d1: number): LandAvoid => ({ kind, x, d: (d0 + d1) / 2, hw, hd: (d1 - d0) / 2, round: false });
/** 字の半分の幅 m（全角 1 字 ＝ 字の大きさ） */
const half = (text: string, px: number): number => (text.length * px) / 2;

/** 南（北）の岸の、よける物 */
export function avoidList(s: LandSource, north: boolean): LandAvoid[] {
  const out: LandAvoid[] = [];
  const { bounds, coast } = s.mission;
  const { width: W, height: H } = bounds;
  const F = COAST_LABEL_FONT_PX;
  const side = s.shores?.[north ? 'north' : 'south'];
  if (side) for (const l of side.labels) out.push(box('label', l.x, half(l.labelJa, F) + 20, side.landM / 2 - 30, side.landM / 2 + 30));
  if (north) {
    if (!s.evac) return out;
    out.push(box('label', W / 2, half(s.evac.raid.northShoreLabelJa, EVAC_ISLAND_LABEL_PX) + 20, EVAC_ISLAND_LAND_M / 2 - 30, EVAC_ISLAND_LAND_M / 2 + 30));
    for (const q of s.evac.params.shelters) if (q.kind !== SHELTER_CAVE) out.push(box('cover', q.x, COVER_ART_HALF_W_M, -40, COVER_ART_LAND_M));
    return out;
  }
  if (coast) out.push(box('label', W / 2, half(coast.label, F) + 20, coast.landM / 2 - 30, coast.landM / 2 + 30));
  for (const b of s.shoreBatteries) {
    const r = LAND_GUN_CLEAR_M[batteryLookOf(b.gun.id).kind];
    out.push({ kind: 'gun', x: b.x, d: b.y - H, hw: r, hd: r, round: true });
  }
  if (s.evac) for (const q of s.evac.params.shelters) if (q.kind === SHELTER_CAVE) {
    out.push(box('cave', q.x, CAVE_ART_HALF_W_M, 0, EVAC_CAVE_DEPTH_M + CAVE_ART_DOWN_M));
    out.push(box('slip', q.x, EVAC_RAMP_W_M / 2 + 14, -40, EVAC_CAVE_DEPTH_M + 34));
  }
  const cv = s.convoy?.params;
  if (cv?.beach) {
    const m = convoyLandingMark(cv, cv.beach, CONVOY_LANDING_MARK_PAD_M, CONVOY_LANDING_MARK_LABEL_OFFSET_M);
    band(out, m.x0, m.x1, m.labelX, m.labelOriginX);
  }
  if (s.landing) {
    const x = landingMarkX(s.landing.params, H, W);
    band(out, x - LANDING_MARK_HALF_M, x + LANDING_MARK_HALF_M, x - LANDING_MARK_HALF_M, 1);
  }
  return out;
}
/** 揚陸の帯（岸の線の上）と、その端の外の字 */
function band(out: LandAvoid[], x0: number, x1: number, labelX: number, originX: number): void {
  const w = CONVOY_LANDING_MARK_LABEL.length * COAST_LABEL_FONT_PX;
  out.push(box('landing', (x0 + x1) / 2, (x1 - x0) / 2 + LAND_LANDING_PAD_M, -20, 60));
  out.push(box('label', labelX + (0.5 - originX) * w, w / 2 + 16, CONVOY_LANDING_MARK_LABEL_OFFSET_M - 12, CONVOY_LANDING_MARK_LABEL_OFFSET_M + COAST_LABEL_FONT_PX + 12));
}

/** 点 (x, d) からその物までの距離 m（中は 0 以下） */
export function avoidGap(a: LandAvoid, x: number, d: number, W: number): number {
  const dx = Math.abs(wrapDx(x - a.x, W)), dd = Math.abs(d - a.d);
  if (a.round) return Math.hypot(dx, dd) - a.hw;
  const [ex, ed] = [dx - a.hw, dd - a.hd];
  return ex > 0 && ed > 0 ? Math.hypot(ex, ed) : Math.max(ex, ed);
}

/** 波打ち際の揺れ w m を、砲台の前・揚陸の帯・斜路・崖の陰で上限まで抑える（縁の近くではなめらかに戻る） */
export function capWander(list: readonly LandAvoid[], x: number, w: number, W: number): number {
  for (const a of list) {
    if (a.kind === 'label' || a.kind === 'cave' || (a.kind === 'gun' && a.d - a.hd > 40)) continue;
    const cap = LAND_CALM_WANDER_M[a.kind];
    if (w > cap) w = lerp(cap, w, smooth(a.hw, a.hw + 110, Math.abs(wrapDx(x - a.x, W))));
  }
  return w;
}
/** 岬を出してよい x か（名の字のほかの、岸の際の物から 90 m より離れている） */
export const pointAllowed = (list: readonly LandAvoid[], x: number, halfM: number, W: number): boolean =>
  list.every((a) => a.kind === 'label' || a.d - a.hd > 60 || Math.abs(wrapDx(x - a.x, W)) > a.hw + halfM + 30);
