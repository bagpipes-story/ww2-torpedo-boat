// 殴り込みの水上機母艦の動き（v0.13.1 IP4。Phaser 非依存・乱数なし・毎ステップ確保しない）。
// ユーザーの要望（2026-12-20）「水上機母艦の挙動ですが、ブラックキャットが一度爆撃し終わったタイミングくらいで敵艦隊に突っ込んでいくようです。あくまで遠巻きに動くように見直してください。」:
//   v0.13.1 IP1 の巡回点（旗艦から遠い角と辺の中点を巡る）は旗艦からの距離だけで点を選び、護衛（旗艦から 2.8 km まで・九三式を積む）と艦隊の向きを見ず、点へ真っ直ぐ向かった。
//   鏡の夜は艦隊と並んで同じ向きに南の縁を走って護衛の九三式の内へ入り（40 秒ほど＝最初の爆撃の頃）、点を替える時は対角に艦隊の中を横切った。
//   母艦は海の縁の内の長方形（縁を避け始める余白 core/raid-edge の raidEdgeMargin の内）の周の上を動き、毎ステップ 3 つ（周を時計回り・反時計回り・とどまる）を、
//   先の standoff_lookahead_s 実秒の間に敵の艦（沈み始めていない全部）へ一番近づく距離で比べ、今の選びより standoff_hysteresis_m 以上遠い選びがある時だけ替える。
//   艦の先の位置は今の速さと向きのまま（世界と同じ秒＝実秒 × time_scale の世界の秒で進む）・母艦は周の上を最大速力 × speed_factor で進む。
//   周の上の lead_m 先の点へ向かい、repel_m の内の艦から離れる向き（重み ((repel − d) ÷ repel)²）へ逆らう分を捨てて repel_weight 倍を足す（core/raid-edge の縁の回避はその後）。
//   とどまる時は hold_speed_factor の速さ（艦が repel_m の内にいれば全速）。出発の向きは艇と同じ（艦隊から離れる向きで出す案は、鏡の夜に南東の角へ入って
//   角で追い詰められ、18 面で母艦の沈む夜が 25 → 36%・勝ちが 29 → 19% に悪くなったのでやめた。N 100 の探り）。
import { clampToBounds } from './boat-motion';
import { raidEdgeHeading, raidEdgeMargin } from './raid-edge';
import type { RaidTenderRule } from './raid-refit';
import type { BoatState } from './boat-motion';
import type { RaidAlly, RaidAllyTier, RaidWorld } from './raid-types';
import { steerShip } from './ship-ai';

/** 周の向き: −1 反時計回り・0 とどまる・+1 時計回り（画面は y が下＝北の辺を東へ・東の辺を南へ・南の辺を西へ・西の辺を北へが時計回り） */
export const TENDER_DIRS = 3;
/** とどまる時に周の上の点からこれより近ければ今の向きのまま進む m（周の点へ向かい直して回らない） */
export const TENDER_HOLD_NEAR_M = 300;

/** 縁から m の内の長方形（幅 w・高さ h）の周の長さ */
export function raidPerimLength(w: number, h: number, m: number): number {
  return 2 * (w - 2 * m + (h - 2 * m));
}

/** 周の上の弧長 s（北西の角から時計回り。周の長さで回る）の点を out へ */
export function raidPerimPoint(s: number, w: number, h: number, m: number, out: { x: number; y: number }): void {
  const W = w - 2 * m;
  const H = h - 2 * m;
  const L = 2 * (W + H);
  let r = s % L;
  if (r < 0) r += L;
  if (r < W) {
    out.x = m + r;
    out.y = m;
    return;
  }
  r -= W;
  if (r < H) {
    out.x = w - m;
    out.y = m + r;
    return;
  }
  r -= H;
  if (r < W) {
    out.x = w - m - r;
    out.y = h - m;
    return;
  }
  r -= W;
  out.x = m;
  out.y = h - m - r;
}

/** (x, y) を長方形へ寄せ、一番近い辺の上の点の弧長（raidPerimPoint の s） */
export function raidPerimS(x: number, y: number, w: number, h: number, m: number): number {
  const W = w - 2 * m;
  const H = h - 2 * m;
  const cx = Math.min(Math.max(x, m), w - m);
  const cy = Math.min(Math.max(y, m), h - m);
  const dT = cy - m;
  const dR = w - m - cx;
  const dB = h - m - cy;
  const dL = cx - m;
  const mn = Math.min(dT, dR, dB, dL);
  if (mn === dT) return cx - m;
  if (mn === dR) return W + (cy - m);
  if (mn === dB) return W + H + (w - m - cx);
  return 2 * W + H + (h - m - cy);
}

/** 艦 st の tS 実秒先の位置（今の速さと向きのまま。世界の秒は実秒 × timeScale＝core/raid-world と同じ）を out へ */
export function raidShipAhead(st: BoatState, tS: number, timeScale: number, out: { x: number; y: number }): void {
  const r = (st.headingDeg * Math.PI) / 180;
  const d = st.speedMps * tS * timeScale;
  out.x = st.x + Math.sin(r) * d;
  out.y = st.y - Math.cos(r) * d;
}

/**
 * 3 つの選び（反時計回り・とどまる・時計回り）の先の一番近づく距離 m から選ぶ。今の選び prev より hystM 以上遠い選びがある時だけ替える（同じ距離なら並びの前＝反時計回り）
 */
export function raidTenderPick(prev: number, ccwM: number, holdM: number, cwM: number, hystM: number): number {
  let best = -1;
  let bestM = ccwM;
  if (holdM > bestM) {
    best = 0;
    bestM = holdM;
  }
  if (cwM > bestM) {
    best = 1;
    bestM = cwM;
  }
  const prevM = prev < 0 ? ccwM : prev === 0 ? holdM : cwM;
  return prevM >= bestM - hystM ? prev : best;
}

/**
 * 向かう向き (ux, uy)（単位）に、艦から離れる向き (rx, ry) を混ぜた向きを out へ: 離れる向きに逆らう分を捨て、離れる向きの weight 倍を足す（長さは 1 でない）
 */
export function raidRepelSteer(ux: number, uy: number, rx: number, ry: number, weight: number, out: { x: number; y: number }): void {
  const dot = ux * rx + uy * ry;
  const r2 = rx * rx + ry * ry;
  if (dot < 0 && r2 > 0) {
    ux -= (dot / r2) * rx;
    uy -= (dot / r2) * ry;
  }
  out.x = ux + rx * weight;
  out.y = uy + ry * weight;
}

/**
 * 3 つの選びの先の一番近づく距離 m を out[0..2]（反時計回り・とどまる・時計回り）へ。pts は母艦の先の点（選び × samples × 2）の作業用。
 * 艦の速度は艦ごとに 1 回（三角関数）
 */
export function raidTenderScores(
  w: RaidWorld, x: number, y: number, s0: number, speedMps: number, margin: number, rule: RaidTenderRule, pts: Float64Array, out: Float64Array,
): void {
  const su = w.setup;
  const bw = su.bounds.width;
  const bh = su.bounds.height;
  const ts = su.timeScale;
  const n = rule.standoffSamples;
  const pt = w.scratch.pt;
  for (let d = 0; d < TENDER_DIRS; d++) {
    out[d] = Infinity;
    for (let j = 1; j <= n; j++) {
      const k = 2 * (d * n + j - 1);
      if (d === 1) {
        pts[k] = x;
        pts[k + 1] = y;
        continue;
      }
      const t = (rule.standoffLookaheadS * j) / n;
      raidPerimPoint(s0 + (d - 1) * speedMps * t * ts, bw, bh, margin, pt);
      pts[k] = pt.x;
      pts[k + 1] = pt.y;
    }
  }
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking) continue;
    const r = (s.state.headingDeg * Math.PI) / 180;
    const vx = Math.sin(r) * s.state.speedMps * ts;
    const vy = -Math.cos(r) * s.state.speedMps * ts;
    for (let d = 0; d < TENDER_DIRS; d++) {
      let m2 = out[d]!;
      for (let j = 1; j <= n; j++) {
        const t = (rule.standoffLookaheadS * j) / n;
        const k = 2 * (d * n + j - 1);
        const dx = s.state.x + vx * t - pts[k]!;
        const dy = s.state.y + vy * t - pts[k + 1]!;
        const d2 = dx * dx + dy * dy;
        if (d2 < m2) m2 = d2;
      }
      out[d] = m2;
    }
  }
  for (let d = 0; d < TENDER_DIRS; d++) out[d] = Math.sqrt(out[d]!);
}

/** 水上機母艦の 1 ステップ（撃たない。core/raid-ally の stayBack の段） */
export function stepRaidTender(w: RaidWorld, a: RaidAlly, tr: RaidAllyTier, dt: number): void {
  const su = w.setup;
  const kit = a.kit;
  const rule = su.rules.allies.refits.av;
  const bw = su.bounds.width;
  const bh = su.bounds.height;
  const v = kit.ai.maxSpeedMps * tr.speedFactor;
  const margin = raidEdgeMargin(kit.boundsMarginM, tr.edgeMarginM, v, kit.ai.turnRateDegS);
  const st = a.state;
  const s0 = raidPerimS(st.x, st.y, bw, bh, margin);
  const sc = w.scratch.tenderScore;
  raidTenderScores(w, st.x, st.y, s0, v, margin, rule, w.scratch.tenderPts, sc);
  a.tenderDir = raidTenderPick(a.tenderDir, sc[0]!, sc[1]!, sc[2]!, rule.standoffHysteresisM);
  // 周の上の lead_m 先の点（とどまる時は周の上の今の点）へ
  const pt = w.scratch.pt;
  raidPerimPoint(s0 + a.tenderDir * rule.leadM, bw, bh, margin, pt);
  let ux = pt.x - st.x;
  let uy = pt.y - st.y;
  const dl = Math.sqrt(ux * ux + uy * uy);
  if (a.tenderDir === 0 && dl < TENDER_HOLD_NEAR_M) {
    const h = (st.headingDeg * Math.PI) / 180;
    ux = Math.sin(h);
    uy = -Math.cos(h);
  } else if (dl > 1e-6) {
    ux /= dl;
    uy /= dl;
  }
  // repel_m の内の艦から離れる
  let rx = 0;
  let ry = 0;
  const R = rule.repelM;
  for (let i = 0; i < w.ships.length; i++) {
    const s = w.ships[i]!;
    if (s.sinking) continue;
    const ex = st.x - s.state.x;
    const ey = st.y - s.state.y;
    const d = Math.sqrt(ex * ex + ey * ey);
    if (d >= R || d < 1) continue;
    const k = ((R - d) / R) * ((R - d) / R);
    rx += (ex / d) * k;
    ry += (ey / d) * k;
  }
  const near = rx !== 0 || ry !== 0;
  raidRepelSteer(ux, uy, rx, ry, rule.repelWeight, pt);
  let heading = Math.abs(pt.x) + Math.abs(pt.y) < 1e-6 ? st.headingDeg : (Math.atan2(pt.x, -pt.y) * 180) / Math.PI;
  heading = raidEdgeHeading(st.x, st.y, heading, bw, bh, margin);
  const speed = a.tenderDir === 0 && !near ? v * rule.holdSpeedFactor : v;
  steerShip(st, heading, speed, kit.ai.turnRateDegS, kit.ai.accelMps2, dt);
  clampToBounds(st, su.bounds, kit.boundsMarginM);
}
