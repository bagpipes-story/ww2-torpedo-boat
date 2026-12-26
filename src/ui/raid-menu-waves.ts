// 殴り込みの編成の画面の「波状攻撃」の図の幾何（v0.13.13。純粋・Phaser なし＝tests が node で読む）: 夜の世界の縦深の波（core/raid-waves）と同じ形。味方の側（図の下）に波が前後に並んで待ち、
// 1 列目が遠め（front_fire_range_m）で撃って、そろって艦尾の側（右）の斜め手前へ煙の筋を引いて離れる → 後ろの波が煙の間を抜け、扇に開いて近く（fire_range_m）で撃つ。回り込む線は無い。
// 撃つ所は data の方位と距離を waves の縮尺（kx・ky）で置いた点（艦隊は図では艦の絵を大きく・左右を詰めて描くので、艦にかかる所だけ手前へ止める）。向こう側に線が無いので、艦隊を lift だけ上へ寄せて手前を広く使う。
import { RAID_MENU_SEA, RAID_MENU_WAVES as V, RAID_MENU_WAVE_MS as MS } from '../config/raid-menu-config';
import type { RaidLane } from '../core/raid-plan';
import { curveAt, type FleetPlan, type LaneCurve, type PlanPt } from './raid-menu-plan';

const isWave = (l: RaidLane): boolean => l.role === 'front' || l.role === 'fan';
/** 艦隊を上へ寄せる px（波の線の時だけ） */
export const raidPlanLift = (lanes: readonly RaidLane[]): number => (lanes.some(isWave) ? V.lift : 0);
export const raidPlanLifted = (p: FleetPlan, dy: number): FleetPlan => (dy === 0 ? p : { ...p, fy: p.fy - dy, y0: p.y0 - dy, y1: p.y1 - dy, ships: p.ships.map((s) => ({ ...s, y: s.y - dy })) });

const lerp = (a: PlanPt, b: PlanPt, t: number): PlanPt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** 波の線（lanes の順。plan は寄せた後） */
export function raidWaveCurves(plan: FleetPlan, lanes: readonly RaidLane[]): LaneCurve[] {
  const ranks = Math.max(...lanes.map((l) => l.order)) + 1;
  const gap = ranks > 2 ? V.rowGap : V.rowGap2;
  const at = (l: RaidLane): PlanPt => {
    const a = (l.offDeg * Math.PI) / 180;
    return [plan.fx + Math.sin(a) * l.rangeM * V.kx, Math.max(plan.y1 + V.clear, plan.fy + Math.cos(a) * l.rangeM * V.ky)];
  };
  return lanes.map((lane): LaneCurve => {
    const mates = lanes.filter((l) => l.order === lane.order);
    const e = at(lane);
    const y = RAID_MENU_SEA.bottom - V.rowBottom - (ranks - 1 - lane.order) * gap;
    if (lane.role === 'front') {
      // 平行に上がって撃ち、同じ向きの斜め手前へ離れる（横は隣の線の手前まで＝斜めの煙の筋が並ぶ）
      const next = mates[mates.indexOf(lane) + 1];
      const len = next ? at(next)[0] - e[0] - V.turnGap : V.turn;
      const s: PlanPt = [e[0], y];
      return { lane, p: [s, lerp(s, e, 0.33), lerp(s, e, 0.67), e], turn: [e, [e[0], e[1] - V.turnUp], [e[0] + len * 0.4, e[1] - V.turnUp * 0.4], [e[0] + len, e[1] + len * V.slant]] };
    }
    // 1 隊だけの後ろの波は、前の列の艇の間（開く側）で待つ
    const s: PlanPt = [plan.fx + (mates.length === 1 ? Math.sign(lane.offDeg) / 2 : mates.indexOf(lane) - (mates.length - 1) / 2) * V.colGap, y];
    const dx = e[0] - plan.fx;
    const dy = e[1] - plan.fy;
    const k = V.aim / Math.hypot(dx, dy);
    return { lane, p: [s, [s[0], s[1] - (s[1] - e[1]) * 0.45], [e[0] + dx * k, e[1] + dy * k], e] };
  });
}

/** 煙の筋（1 列目の隊ごとに 1 本。撃った所から斜めに離れた端まで。真ん中・長さ・傾き deg） */
export interface WaveSmoke { readonly x: number; readonly y: number; readonly w: number; readonly deg: number }
export function raidWaveSmokes(curves: readonly LaneCurve[]): WaveSmoke[] {
  return curves.filter((c) => c.turn).map((c): WaveSmoke => {
    const [a, b] = [c.p[3], c.turn![3]];
    return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, w: Math.hypot(b[0] - a[0], b[1] - a[1]) + 2 * V.bandPad, deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  });
}

/** 波の番号の印（1 列目の左の脇に縦にそろえる）と、番号から列の右の端の艇までの横の線の終わり x1 */
export function raidWaveBadges(curves: readonly LaneCurve[]): { n: number; x: number; y: number; x1: number }[] {
  const out: { n: number; x: number; y: number; x1: number }[] = [];
  const x = Math.min(...curves.map((c) => c.p[0][0])) - V.badgeDx;
  for (const c of curves) {
    if (!isWave(c.lane)) continue;
    const [bx, y] = c.p[0];
    const b = out[c.lane.order];
    if (b) b.x1 = Math.max(b.x1, bx);
    else out.push({ n: c.lane.order + 1, x, y, x1: bx });
  }
  return out;
}

// ---- 線の上の艇と煙の濃さ（毎フレーム。確保しない） ----
const FRONT = MS.front + MS.turn;
/** 1 回りの ms */
export const raidWaveCycle = (ranks: number): number => Math.max(FRONT, (ranks - 1) * MS.gap + MS.fan) + MS.rest;
/** 波の艇の置き場（out へ）と濃さ: 後ろの波は前の波が行くまで列で待つ → 走る → 終わりで薄れる */
export function raidWaveRunner(c: LaneCurve, ms: number, out: { x: number; y: number; deg: number }): number {
  const t = ms - c.lane.order * MS.gap;
  const dur = c.turn ? FRONT : MS.fan;
  if (t >= dur) return 0;
  if (t <= 0) curveAt(c.p, 0, out);
  else if (!c.turn) curveAt(c.p, (t / dur) * 0.96, out);
  else if (t < MS.front) curveAt(c.p, t / MS.front, out);
  else curveAt(c.turn, ((t - MS.front) / MS.turn) * 0.96, out);
  return Math.min(1, ms / MS.fade, (dur - t) / MS.fade);
}
/** 煙の濃さ: いつも base・1 列目が離れるにつれて濃くなり、1 回りの終わりに base へ戻る */
export function raidWaveSmoke(ms: number, cycle: number): number {
  const up = Math.min(1, Math.max(0, (ms - MS.front * 0.5) / MS.turn));
  const down = Math.min(1, Math.max(0, (cycle - ms) / MS.rest));
  return V.smokeA + (V.smokeMaxA - V.smokeA) * Math.min(up, down);
}
