// 殴り込みの編成の画面の海の図の幾何（v0.13.11。純粋・Phaser なし＝tests が node で読む）: 敵の艦隊を位置（旗艦からの方位と距離）から上から見た図へ置き、方針の線（core/raid-plan）を
// 隊の札の上から艦隊へ伸びる曲線にする。艦首は左。右舷が図の上（向こう側）・左舷が下（手前＝味方の側）。確保は面・方針・隊の数を替えた時だけ。
import { RAID_MENU_FLEET as F, RAID_MENU_SEA, raidMenuFieldRect, raidMenuShipK, raidMenuSquadRects } from '../config/raid-menu-config';
import type { RaidLane } from '../core/raid-plan';

export interface FleetShip {
  /** 艦の番号（0 は旗艦） */
  readonly ship: number;
  readonly x: number;
  readonly y: number;
  readonly len: number;
  readonly beam: number;
}
export interface FleetPlan {
  readonly ships: readonly FleetShip[];
  /** 艦の絵を縮める倍率（1 は raidMenuShipK の大きさ） */
  readonly shrink: number;
  /** 旗艦の点と、艦隊の外の枠（艦の長さ込み） */
  readonly fx: number;
  readonly fy: number;
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}
/** 艦隊を図に置く（lengthM・beamM は艦の寸法。並びは kits と同じ）。大きさは、どの 2 隻も前後か左右のどちらかで間が空く一番大きい物 */
export function raidFleetPlan(W: number, bearingDeg: readonly number[], rangeM: readonly number[], lengthM: readonly number[], beamM: readonly number[]): FleetPlan {
  const field = raidMenuFieldRect(W);
  const most = raidMenuShipK(W);
  const ahead = bearingDeg.map((b, i) => rangeM[i]! * Math.cos((b * Math.PI) / 180));
  const right = bearingDeg.map((b, i) => rangeM[i]! * Math.sin((b * Math.PI) / 180));
  const lo = Math.min(...ahead);
  const hi = Math.max(...ahead);
  const ky = Math.min(F.kyK, F.halfH / Math.max(1, ...right.map(Math.abs)));
  const room = field.w - F.padL - F.padR;
  const kxOf = (k: number): number => Math.min(F.maxK, (room - Math.max(...lengthM) * k) / Math.max(1, hi - lo));
  // 艦を大きくすると前後の縮尺が詰まる＝大きい方から順に試す（艦は 16 隻まで・面を替えた時だけ）
  let k: number = most;
  const clear = (): boolean => {
    const kx = kxOf(k);
    for (let i = 0; i < ahead.length; i++) {
      for (let j = i + 1; j < ahead.length; j++) {
        const dx = Math.abs(ahead[i]! - ahead[j]!) * kx - ((lengthM[i]! + lengthM[j]!) / 2) * k;
        const dy = Math.abs(right[i]! - right[j]!) * ky - ((beamM[i]! + beamM[j]!) / 2) * k;
        if (dx < F.gapX && dy < F.gapY) return false;
      }
    }
    return true;
  };
  while (k > most * 0.4 && !clear()) k -= most * 0.02;
  const kx = kxOf(k);
  const fx = field.x + F.padL + room / 2 + ((hi + lo) / 2) * kx;
  const ships = ahead.map((a, i): FleetShip => ({ ship: i, x: fx - a * kx, y: F.cy - right[i]! * ky, len: lengthM[i]! * k, beam: beamM[i]! * k }));
  return {
    ships, shrink: k / most, fx, fy: F.cy,
    x0: Math.min(...ships.map((s) => s.x - s.len / 2)), x1: Math.max(...ships.map((s) => s.x + s.len / 2)),
    y0: Math.min(...ships.map((s) => s.y - s.beam / 2)) - 5, y1: Math.max(...ships.map((s) => s.y + s.beam / 2)) + 5,
  };
}

export type PlanPt = readonly [x: number, y: number];
export interface LaneCurve {
  readonly lane: RaidLane;
  /** 3 次の曲線の 4 点（始点は隊の札の上・終点は撃つ所） */
  readonly p: readonly [PlanPt, PlanPt, PlanPt, PlanPt];
  /** 波状攻撃の 1 列目だけ: 撃った後に横へ曲がる続きの曲線（ui/raid-menu-waves） */
  readonly turn?: readonly [PlanPt, PlanPt, PlanPt, PlanPt];
}
/** 曲線の上の点と向き（度。右が 0） */
export function curveAt(p: LaneCurve['p'], t: number, out: { x: number; y: number; deg: number }): void {
  const u = 1 - t;
  const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  out.x = a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0];
  out.y = a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1];
  const dx = u * u * (p[1][0] - p[0][0]) + 2 * u * t * (p[2][0] - p[1][0]) + t * t * (p[3][0] - p[2][0]);
  const dy = u * u * (p[1][1] - p[0][1]) + 2 * u * t * (p[2][1] - p[1][1]) + t * t * (p[3][1] - p[2][1]);
  out.deg = (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** 撃つ所の並びの間（px）と、艦隊の枠からの離れ */
const SPREAD = 62;
const STAND = 20;
/** 同じ側の n 本のうち i 本目の終点の x（旗艦を真ん中に） */
const spread = (fx: number, i: number, n: number, gap = SPREAD): number => fx + (i - (n - 1) / 2) * gap;

/** 線の形: 手前の線は札からまっすぐ上がって寄り、向こう側の線は艦隊の艦尾（右）を回る。陽動は艦首（左）の前へ */
export function raidLaneCurves(W: number, squadsMax: number, plan: FleetPlan, lanes: readonly RaidLane[]): LaneCurve[] {
  const berths = raidMenuSquadRects(W, squadsMax).berths;
  const field = raidMenuFieldRect(W);
  const bottom = RAID_MENU_SEA.bottom - 2;
  const near = lanes.filter((l) => !l.far && l.role !== 'decoy');
  const far = lanes.filter((l) => l.far);
  const right = field.x + field.w;
  return lanes.map((lane): LaneCurve => {
    const b = berths[lane.squad]!;
    const s: PlanPt = [b.x + b.w / 2, bottom];
    if (lane.role === 'decoy') {
      const e: PlanPt = [Math.max(field.x + 34, plan.x0 - 24), Math.min(plan.y1 + 34, bottom - 60)];
      return { lane, p: [s, [s[0], bottom - 46], [e[0] + 130, e[1] + 40], e] };
    }
    if (!lane.far) {
      const i = near.indexOf(lane);
      const e: PlanPt = [spread(plan.fx, i, near.length), plan.y1 + STAND];
      return { lane, p: [s, [s[0], bottom - 44], [e[0] + (s[0] - e[0]) * 0.18, e[1] + 52], e] };
    }
    // 札の右の隊ほど外を回る＝線どうしが交わらない。終点は回って先に着く順に艦首の側から
    const j = far.indexOf(lane);
    const out = right + 26 - (far.length - 1 - j) * 11;
    const e: PlanPt = [spread(plan.fx, far.length - 1 - j, far.length), plan.y0 - STAND];
    return { lane, p: [s, [Math.max(s[0], out), bottom - 30], [out + 26, RAID_MENU_SEA.top - 34 - j * 3], e] };
  });
}
