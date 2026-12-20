// v0.13.1 IP4（ユーザーの要望 2026-12-20「水上機母艦の挙動ですが、ブラックキャットが一度爆撃し終わったタイミングくらいで敵艦隊に突っ込んでいくようです。
// あくまで遠巻きに動くように見直してください。」）: 水上機母艦は海の縁の内の周の上を、先の敵の艦への一番近づく距離で向きを選んで動く（core/raid-tender）。
// - 周の点と弧長・向かう点は縁の余白の内
// - 艦の先の位置は世界と同じ秒（実秒 × time_scale）で進む＝standoff_lookahead_s 実秒の後の本当の位置（前の探りでは time_scale を掛け忘れて 12 実秒しか見ていなかった）
// - 向きの選びの粘り（standoff_hysteresis_m）・repel_m の内の艦へ向かわない
// - 10 面・8 隊（帯を測る装備）・駆逐艦 3 隻 ＋ 母艦・seed 1〜16: 母艦が敵の艦へ 2 km の内まで寄らない夜が 12 以上・沈む夜は 4 以下
// - 見直しの指摘（とどまる時に艦が repel_m の内にいると、今の向き ＋ 離れる向き ＋ 縁の内寄せで全速で回り続け、角の近くで離れるはずの艦へ向いた）:
//   とどまる時に艦が近ければ離れる向きだけ（縁の外へ向かう分を捨てる）へ全速（艦首が艦の側の間は遅く小さく回る）・角で追い詰められたら止まる。
//   縁の回避の後の針路で、世界のどの状態でも確かめる
import { describe, expect, it } from 'vitest';
import type { BoatState } from '../src/core/boat-motion';
import { raidEdgeMargin } from '../src/core/raid-edge';
import { RAID_TIER_AV, RAID_TIER_DD } from '../src/core/raid-refit';
import {
  raidPerimLength, raidPerimPoint, raidPerimS, raidRepelSteer, raidShipAhead, raidTenderCommand, raidTenderFleeDeg, raidTenderPick, stepRaidTender, TENDER_HOLD_NEAR_M,
  type RaidTenderCmd,
} from '../src/core/raid-tender';
import { RAID_END_NONE } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { steerShip } from '../src/core/ship-ai';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, RAID_SETUP, raidSetup, raidSimSetup } from './raid-kit';

const AV = RAID_RULES.allies.refits.av;
const W = RAID_SETUP.bounds.width;
const H = RAID_SETUP.bounds.height;

describe('周の上の点（raidPerimPoint・raidPerimS）', () => {
  const m = 900;
  const out = { x: 0, y: 0 };
  it('弧長 0 は北西の角・時計回りに北の辺 → 東の辺 → 南の辺 → 西の辺・周の長さで回る', () => {
    const L = raidPerimLength(W, H, m);
    expect(L).toBe(2 * (W - 2 * m + (H - 2 * m)));
    const at = (s: number): number[] => (raidPerimPoint(s, W, H, m, out), [Math.round(out.x), Math.round(out.y)]);
    expect(at(0)).toEqual([m, m]);
    expect(at(W - 2 * m)).toEqual([W - m, m]);
    expect(at(W - 2 * m + (H - 2 * m))).toEqual([W - m, H - m]);
    expect(at(2 * (W - 2 * m) + (H - 2 * m))).toEqual([m, H - m]);
    expect(at(L)).toEqual(at(0));
    expect(at(-100)).toEqual([m, m + 100]);
  });
  it('向かう点（どの弧長でも）は縁の余白の内・周の上の点の弧長は元へ戻る', () => {
    const L = raidPerimLength(W, H, m);
    for (let s = -3 * L; s < 3 * L; s += 377) {
      raidPerimPoint(s, W, H, m, out);
      expect(out.x).toBeGreaterThanOrEqual(m - 1e-9);
      expect(out.x).toBeLessThanOrEqual(W - m + 1e-9);
      expect(out.y).toBeGreaterThanOrEqual(m - 1e-9);
      expect(out.y).toBeLessThanOrEqual(H - m + 1e-9);
      const s1 = raidPerimS(out.x, out.y, W, H, m);
      const r = ((s % L) + L) % L;
      // 角は 2 つの辺の両方の弧長（0 と L）になりうる
      expect(Math.min(Math.abs(s1 - r), L - Math.abs(s1 - r))).toBeLessThan(1e-6);
    }
    // 長方形の外の点は一番近い辺へ寄せる（南の縁の外 → 南の辺）
    raidPerimPoint(raidPerimS(6000, 9800, W, H, m), W, H, m, out);
    expect([out.x, out.y]).toEqual([6000, H - m]);
  });
});

describe('艦の先の位置（raidShipAhead）', () => {
  it('今の速さと向きのまま進む艦は standoff_lookahead_s 実秒の後に予測の位置にいる（世界の秒＝実秒 × time_scale）', () => {
    const su = RAID_SETUP;
    const st: BoatState = { x: 3000, y: 4000, headingDeg: 117, speedMps: su.stage.fleetSpeedMps };
    const pred = { x: 0, y: 0 };
    raidShipAhead(st, AV.standoffLookaheadS, su.timeScale, pred);
    const steps = Math.round(AV.standoffLookaheadS / su.stepS);
    for (let i = 0; i < steps; i++) steerShip(st, st.headingDeg, st.speedMps, 1, 1, su.stepS * su.timeScale);
    expect(Math.hypot(st.x - pred.x, st.y - pred.y)).toBeLessThan(1e-6);
    // time_scale を掛け忘れた予測は 12 実秒先（60 ÷ 5）にしか届かない
    const wrong = { x: 0, y: 0 };
    raidShipAhead({ x: 3000, y: 4000, headingDeg: 117, speedMps: su.stage.fleetSpeedMps }, AV.standoffLookaheadS, 1, wrong);
    expect(Math.hypot(st.x - wrong.x, st.y - wrong.y)).toBeGreaterThan(1000);
  });
});

describe('向きの選び（raidTenderPick）と離れる向き（raidRepelSteer）', () => {
  const hy = AV.standoffHysteresisM;
  it('今の選びより standoff_hysteresis_m 以上遠い選びがある時だけ替える（299 m では替えず 301 m で替える）', () => {
    expect(hy).toBe(300);
    expect(raidTenderPick(1, 3299, 1000, 3000, hy)).toBe(1);
    expect(raidTenderPick(1, 3301, 1000, 3000, hy)).toBe(-1);
    expect(raidTenderPick(0, 1000, 2500, 2799, hy)).toBe(0);
    expect(raidTenderPick(0, 1000, 2500, 2801, hy)).toBe(1);
    expect(raidTenderPick(-1, 2000, 2301, 1000, hy)).toBe(0);
  });
  it('repel_m の内の艦 1 隻へは向かわない（向かう点がどの向きでも、離れる向きに逆らう分を捨てて足す）', () => {
    const out = { x: 0, y: 0 };
    for (let sd = 0; sd < 360; sd += 15) {
      for (const d of [200, 1500, 3000, AV.repelM - 1]) {
        // 母艦は原点・艦は方位 sd の d m
        const sx = Math.sin((sd * Math.PI) / 180) * d;
        const sy = -Math.cos((sd * Math.PI) / 180) * d;
        const k = ((AV.repelM - d) / AV.repelM) ** 2;
        const rx = (-sx / d) * k;
        const ry = (-sy / d) * k;
        for (let ud = 0; ud < 360; ud += 10) {
          raidRepelSteer(Math.sin((ud * Math.PI) / 180), -Math.cos((ud * Math.PI) / 180), rx, ry, AV.repelWeight, out);
          expect(out.x * sx + out.y * sy, `ship ${sd}° ${d} m · carrot ${ud}°`).toBeLessThan(0);
        }
      }
    }
  });
  it('とどまる時に周の点の近くなら今の向きのまま（向かい直して回らない）の距離', () => {
    expect(TENDER_HOLD_NEAR_M).toBeGreaterThan(0);
  });
});

describe('世界（v0.13.1 IP4）', () => {
  it('母艦の出発の向きは艇と同じ・周の向きは「とどまる」から（艦隊から離れる向きで出す案は 18 面で悪くなったのでやめた）', () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = createRaidWorld(RAID_SETUP, raidForceOf(2, 2, 'auto', [1, 4], [RAID_TIER_DD, RAID_TIER_AV]), seed);
      expect(w.allies.map((a) => a.state.headingDeg)).toEqual([RAID_RULES.player.startHeadingDeg, RAID_RULES.player.startHeadingDeg]);
      expect(w.allies[1]!.tenderDir).toBe(0);
    }
  });
  it('10 面・8 隊（帯を測る装備）・駆逐艦 3 隻 ＋ 母艦・seed 1〜16: 敵の艦へ 2 km の内まで寄らない夜が 12 以上・沈む夜が 4 以下・いつも縁の余白の近くの内', () => {
    const su = raidSimSetup(10); // 帯を測る艇の装備（data の sim.gear）
    let clear = 0;
    let sunk = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV]), seed);
      const a = w.allies[3]!;
      const tr = su.allyTiers[RAID_TIER_AV]!;
      const m = a.kit.boundsMarginM;
      let near = Infinity;
      while (stepRaidWorld(w) === RAID_END_NONE) {
        if (!a.afloat) continue;
        for (const s of w.ships) if (!s.sinking) near = Math.min(near, Math.hypot(s.state.x - a.state.x, s.state.y - a.state.y));
        expect(a.state.x).toBeGreaterThanOrEqual(m - 1e-9);
        expect(a.state.x).toBeLessThanOrEqual(W - m + 1e-9);
        expect(a.state.y).toBeGreaterThanOrEqual(m - 1e-9);
        expect(a.state.y).toBeLessThanOrEqual(H - m + 1e-9);
      }
      expect(raidEdgeMargin(a.kit.boundsMarginM, tr.edgeMarginM, a.kit.ai.maxSpeedMps * tr.speedFactor, a.kit.ai.turnRateDegS)).toBeGreaterThan(m);
      if (near >= 2000) clear++;
      if (!a.afloat) sunk++;
    }
    expect(clear).toBeGreaterThanOrEqual(12);
    expect(sunk).toBeLessThanOrEqual(4);
  });
});

/** 針路 deg の向き（単位）と (vx, vy) の内積 */
const dotDeg = (deg: number, vx: number, vy: number): number => Math.sin((deg * Math.PI) / 180) * vx - Math.cos((deg * Math.PI) / 180) * vy;

describe('とどまる時に艦が近い（見直しの指摘: とどまるは今の向きで回らず、離れるか止まる）', () => {
  it('raidTenderFleeDeg: 艦 1 隻が海のどこにいても（縁・角・中）、向きは艦へ寄らない（内積 ≤ 0）か NaN（止まる）・縁の外へ向かわない', () => {
    const m = 991;
    const spots: [number, number][] = [[6000, 5000], [m - 100, 5000], [W - m + 100, 5000], [6000, m - 100], [6000, H - m + 100], [m - 100, m - 100], [W - m + 100, m - 100], [m - 100, H - m + 100], [W - m + 100, H - m + 100]];
    let stops = 0;
    for (const [x, y] of spots) {
      for (let sd = 0; sd < 360; sd += 5) {
        const bx = Math.sin((sd * Math.PI) / 180);
        const by = -Math.cos((sd * Math.PI) / 180);
        // 離れる向きは艦の方位の逆（重みは向きを変えない）
        const deg = raidTenderFleeDeg(x, y, -bx * 0.3, -by * 0.3, W, H, m);
        if (Number.isNaN(deg)) {
          stops++;
          continue;
        }
        expect(dotDeg(deg, bx, by), `at ${x},${y} ship ${sd}°`).toBeLessThanOrEqual(1e-9);
        const ux = Math.sin((deg * Math.PI) / 180);
        const uy = -Math.cos((deg * Math.PI) / 180);
        if (x < m) expect(ux).toBeGreaterThanOrEqual(-1e-9);
        if (x > W - m) expect(ux).toBeLessThanOrEqual(1e-9);
        if (y < m) expect(uy).toBeGreaterThanOrEqual(-1e-9);
        if (y > H - m) expect(uy).toBeLessThanOrEqual(1e-9);
      }
    }
    // 止まるのは角で艦が内側の四分円にいる時だけ（北西の角で艦が南東＝どの向きも寄る）
    expect(stops).toBeGreaterThan(0);
    expect(Number.isNaN(raidTenderFleeDeg(m - 100, m - 100, -0.2, -0.2, W, H, m))).toBe(true);
    expect(raidTenderFleeDeg(6000, 5000, 0, -0.2, W, H, m)).toBe(0);
  });

  it('角の近くで艦が 1 隻だけ内側の対角に止まっている: とどまるのまま向きを回して艦へ寄らない（前は 2,970 → 1,909 m まで寄った）', () => {
    const su = raidSetup(10);
    for (const h0 of [315, 45, 135, 225]) {
      const w = createRaidWorld(su, raidForceOf(8, 2, 'auto', [1, 4], [RAID_TIER_DD, RAID_TIER_AV]), 1);
      const a = w.allies[1]!;
      const tr = su.allyTiers[RAID_TIER_AV]!;
      const v = a.kit.ai.maxSpeedMps * tr.speedFactor;
      const m = raidEdgeMargin(a.kit.boundsMarginM, tr.edgeMarginM, v, a.kit.ai.turnRateDegS);
      a.state.x = m - 100;
      a.state.y = m - 100;
      a.state.headingDeg = h0;
      a.state.speedMps = v;
      a.tenderDir = 0;
      for (let i = 0; i < w.ships.length; i++) w.ships[i]!.sinking = i !== 0;
      const s = w.ships[0]!.state;
      s.x = a.state.x + 2100;
      s.y = a.state.y + 2100;
      s.speedMps = 0;
      const d0 = Math.hypot(s.x - a.state.x, s.y - a.state.y);
      let dmin = d0;
      for (let k = 0; k < 3000; k++) {
        stepRaidTender(w, a, tr, su.stepS * su.timeScale);
        dmin = Math.min(dmin, Math.hypot(s.x - a.state.x, s.y - a.state.y));
      }
      // 縁に沿う向き（指摘の例 045°）と縁の外の向きは寄らない。艦へ真っ直ぐ向いていた時（135°）は回り切るまでの寄りだけ（遅く小さく回る。全速の輪では 600 m 寄った）
      expect(dmin, `heading ${h0}`).toBeGreaterThan(h0 === 135 ? d0 - 400 : d0 - 1);
    }
  });

  it('世界（10 面・駆逐艦 3 隻 ＋ 母艦・seed 1〜8）: とどまる時に艦が repel_m の内にいれば、縁の回避の後の針路は艦から離れる向き（重みの和）へ寄らないか止まる', () => {
    const su = raidSimSetup(10);
    const cmd: RaidTenderCmd = { headingDeg: 0, speedMps: 0 };
    let checked = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_DD, RAID_TIER_AV]), seed);
      const a = w.allies[3]!;
      const tr = su.allyTiers[RAID_TIER_AV]!;
      while (stepRaidWorld(w) === RAID_END_NONE) {
        if (!a.afloat || a.tenderDir !== 0) continue;
        let rx = 0;
        let ry = 0;
        for (const s of w.ships) {
          if (s.sinking) continue;
          const d = Math.hypot(a.state.x - s.state.x, a.state.y - s.state.y);
          if (d >= AV.repelM || d < 1) continue;
          const k = ((AV.repelM - d) / AV.repelM) ** 2;
          rx += ((a.state.x - s.state.x) / d) * k;
          ry += ((a.state.y - s.state.y) / d) * k;
        }
        if (rx === 0 && ry === 0) continue;
        raidTenderCommand(w, a, tr, cmd);
        checked++;
        if (cmd.speedMps === 0) continue;
        expect(dotDeg(cmd.headingDeg, rx, ry), `seed ${seed} t ${w.nowS}`).toBeGreaterThanOrEqual(-1e-9);
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });
});
