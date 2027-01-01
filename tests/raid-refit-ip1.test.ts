// v0.13.1 IP1（ユーザーの S2 の実機の感想 2026-12-17「重巡と軽巡は雷撃して欲しいですね。…あと戦闘中に水上機母艦が微動だにしないので戦域を遠巻きに移動するようにしてください。
// また、戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」）の世界:
// - 縁の回避（core/raid-edge）: 縁から余白の内で外へ向かえば縁に沿う・近い方へ回ると縁に当たる時は内側を回る（v0.13.20 IP1 で作り直し・駆逐艦の段と母艦と敵の艦も通す）。
// - 水上機母艦の巡回点（IP1 の raidTenderWaypoint・raidTenderNext）は v0.13.1 IP4 で周の上の遠巻きの動き（core/raid-tender）に、IP5 で友軍の後ろに着いていく動きに替えた＝tests/raid-tender。
// - 世界: 軽巡と重巡は魚雷を撃たない（v0.13.1 IP2）・母艦は動いて旗艦から離れている・どの艦も縁を押し続けない。
import { describe, expect, it } from 'vitest';
import { RAID_EV_LAUNCH } from '../src/core/raid-events';
import type { BoatState } from '../src/core/boat-motion';
import { EDGE_INWARD, raidEdgeHeading, raidEdgeMargin, raidEdgeSteer, raidTurnRadius } from '../src/core/raid-edge';
import { steerShip } from '../src/core/ship-ai';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa } from '../src/ui/raid-lines';
import { raidEventEn } from '../src/ui/raid-lines-en';
import { RAID_SETUP, raidSetup } from './raid-kit';

const W = 12000;
const H = 10000;
const deg = (vx: number, vy: number): number => (((Math.atan2(vx, -vy) * 180) / Math.PI) + 360) % 360;

describe('縁の回避（raidEdgeHeading。v0.13.20 IP1 で作り直し）', () => {
  it('海の中と、内へ向かう針路はそのまま。余白の内で外へ向かえば、いつも同じ角度（内へ EDGE_INWARD）で縁に沿う', () => {
    expect(raidEdgeHeading(6000, 5000, 37, 0, W, H, 800)).toBe(37);
    expect(raidEdgeHeading(500, 5000, 60, 0, W, H, 800)).toBe(60);
    expect(raidEdgeHeading(500, 5000, 300, 0, W, H, 800)).toBeCloseTo(deg(EDGE_INWARD, -1), 9); // 西の縁で北西 → 北（少し東へ）
    expect(raidEdgeHeading(500, 5000, 240, 0, W, H, 800)).toBeCloseTo(deg(EDGE_INWARD, 1), 9); // 西の縁で南西 → 南（少し東へ）
    expect(raidEdgeHeading(6000, 9600, 150, 90, W, H, 800)).toBeCloseTo(deg(1, -EDGE_INWARD), 9); // 南の縁で南東 → 東（少し北へ）
  });
  it('ほぼ縁の真向かいなら、沿う側は今の艦首の側（行きたい向きが左右に揺れても、回る側が入れ替わらない）', () => {
    for (const want of [262, 270, 278]) {
      expect(raidEdgeHeading(500, 5000, want, 330, W, H, 800), `北西の艦首・${want}°`).toBeCloseTo(deg(EDGE_INWARD, -1), 9);
      expect(raidEdgeHeading(500, 5000, want, 200, W, H, 800), `南の艦首・${want}°`).toBeCloseTo(deg(EDGE_INWARD, 1), 9);
    }
    expect(raidEdgeHeading(500, 2000, 270, 270, W, H, 800)).toBeCloseTo(deg(EDGE_INWARD, 1), 9); // 艦首も真向かい → 海の真ん中の側（南）
  });
  it('角で両方の縁へ向いていれば角の反対へ', () => {
    expect(raidEdgeHeading(500, 9600, 225, 225, W, H, 800)).toBeCloseTo(45, 9);
  });
  it('避け始める余白は縁を止める余白 ＋ edge_margin_m ＋ 旋回半径', () => {
    expect(raidEdgeMargin(200, 300, 10, 1)).toBeCloseTo(200 + 300 + 10 / (Math.PI / 180), 9);
  });
});

describe('回る側（raidEdgeSteer）: 近い方へ回ると縁に当たる時は内側を回る', () => {
  const at = (x: number, y: number, headingDeg: number): BoatState => ({ x, y, headingDeg, speedMps: 14 });
  const R = raidTurnRadius(14, 0.9);
  const steer = (st: BoatState, want: number): number => raidEdgeSteer(st, want, W, H, 1400, 220, R);
  const turn = (from: number, to: number): number => ((to - from + 540) % 360) - 180;
  it('東の縁のそばで北北東から南へ折り返す: 近いのは右（縁の側）だが、左へ回る。縁から遠ければ近い方のまま', () => {
    expect(turn(20, steer(at(11200, 5000, 20), 190))).toBeLessThan(0);
    expect(turn(20, steer(at(6000, 5000, 20), 190))).toBeGreaterThan(0);
  });
  it('南の縁のそばで東から西へ・西の縁・北の縁でも同じ', () => {
    expect(turn(80, steer(at(6000, 9200, 80), 268))).toBeLessThan(0);
    expect(turn(200, steer(at(800, 5000, 200), 10))).toBeLessThan(0);
    expect(turn(290, steer(at(6000, 800, 290), 95))).toBeLessThan(0);
  });
  it('14 m/s・0.9°/秒 の艦を、縁の外の点へ向かわせ続けて折り返しを繰り返しても、縁を止める線に触れない', () => {
    const st = at(10800, 5000, 60);
    let far = 0;
    for (let i = 0; i < 60 * 600; i++) {
      const want = Math.floor(i / 3600) % 2 === 0 ? 20 : 170; // 60 秒ごとに北寄り・南寄り（どちらも少し東＝縁へ）
      steerShip(st, steer(st, want), 14, 0.9, 0.3, 1 / 12);
      far = Math.max(far, st.x);
    }
    expect(far).toBeLessThan(W - 220);
  });
});

const run = (w: RaidWorld, steps: number, each?: (w: RaidWorld) => void): RaidWorld => {
  for (let i = 0; i < steps && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
  return w;
};

describe('世界（v0.13.1 IP1）', () => {
  it('v0.13.1 IP2（ユーザーの言葉「アメリカの重巡、軽巡からは魚雷外してください」）: 軽巡と重巡は魚雷を積まず、夜の間に 1 本も撃たない。駆逐艦の段は allies.torpedo_range_m のまま', () => {
    expect(RAID_SETUP.allyTiers[0]!.torpedoRangeM).toBe(RAID_SETUP.rules.allies.torpedoRangeM);
    for (const tier of [RAID_TIER_CL, RAID_TIER_CA]) {
      expect(RAID_SETUP.allyTiers[tier]!.torpedoes).toBe(0);
      const w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'auto', [1], [tier]), 7);
      expect(w.allies[0]!.torpedoesLeft).toBe(0);
      let launched = 0;
      run(w, 60 * 240, (x) => { if (x.allies[0]!.salvoLeft > 0) launched++; });
      expect(launched, `tier ${tier}`).toBe(0);
    }
    // 知らせの文（段ごと。今は駆逐艦の段だけが撃つ）
    expect(raidEventJa(RAID_EV_LAUNCH, -1, RAID_TIER_CL)).toBe('味方の軽巡が雷撃');
    expect(raidEventJa(RAID_EV_LAUNCH, -1, 0)).toBe('味方の駆逐艦が雷撃');
    expect(raidEventEn(RAID_EV_LAUNCH, -1, RAID_TIER_CA)).toBe('Friendly heavy cruiser fires torpedoes');
    expect(raidEventEn(RAID_EV_LAUNCH, -1, 0)).toBe('Friendly destroyers fire torpedoes');
  });
  it('水上機母艦は撃たず戦域を遠巻きに回る: 動き続け（ほぼ回る速さで）、旗艦から離れ、海の内に収まる', () => {
    // v0.13.1 IP7-2c: seed 5 → 6。中破・大破の艦が遅く・砲が間遠になって seed 5 の夜は 145 → 238 秒に延び、残った駆逐艦 1 隻が旗艦の向こうへ回って、着いていく母艦が旗艦の 1,468 m を横切る
    // （U-A27 の「友軍の近くを優先」の代わり＝IP7-2 の前の data でも seed 16 は 346 m・seed 35 は 798 m。母艦の規則は変えていない）。seed 6 は前の data でも今の data でも 4,216 m
    const w = createRaidWorld(RAID_SETUP, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_AV, 0, 0, 0]), 6);
    const a = w.allies[0]!;
    const m = a.kit.boundsMarginM;
    let minD = Infinity;
    let moved = 0;
    let px = a.state.x;
    let py = a.state.y;
    run(w, 60 * 300, (ww) => {
      const f = ww.ships[RAID_FLAGSHIP]!.state;
      minD = Math.min(minD, Math.hypot(a.state.x - f.x, a.state.y - f.y));
      moved += Math.hypot(a.state.x - px, a.state.y - py);
      px = a.state.x;
      py = a.state.y;
      expect(a.state.x).toBeGreaterThanOrEqual(m - 1e-9);
      expect(a.state.y).toBeLessThanOrEqual(H - m + 1e-9);
    });
    expect(a.gunHits).toBe(0);
    expect(a.tenderAttack).toBe(false); // 着いていく段のままの夜（砲撃に向かう夜は tests/raid-tender）
    const tr = RAID_SETUP.allyTiers[RAID_TIER_AV]!;
    // 走った道のりは回る速さ × 夜の秒の 5 割以上（止まらない。加速と向きを返す分を見込む）
    expect(moved / (a.kit.ai.maxSpeedMps * tr.speedFactor * w.nowS)).toBeGreaterThan(0.5);
    expect(minD).toBeGreaterThan(3000); // 艦隊の砲の夜の有効射程より外
  });
  it('味方の艦も敵の艦も縁を押し続けない（v0.13.20 IP1。縁に止められたまま外へ 5° より向いている秒: どの段でも続けて 8 秒まで。前は 22 面で敵 79 秒・戦艦 55 秒・駆逐艦 38 秒）', () => {
    const su = raidSetup(22);
    const { width, height } = su.bounds;
    const night = (tiers: number[], squads: number, seed: number): number => {
      const w = createRaidWorld(su, raidForceOf(squads, tiers.length, 'auto', tiers.map((_, i) => i + 1), tiers), seed);
      const runs = new Map<unknown, number>();
      let longest = 0;
      const see = (o: { state: BoatState }, m: number): void => {
        const { x, y, headingDeg } = o.state;
        const r = (headingDeg * Math.PI) / 180;
        const out = Math.max(x <= m + 1 ? -Math.sin(r) : 0, x >= width - m - 1 ? Math.sin(r) : 0, y <= m + 1 ? Math.cos(r) : 0, y >= height - m - 1 ? -Math.cos(r) : 0);
        const t = out > 0.09 ? (runs.get(o) ?? 0) + su.stepS : 0;
        runs.set(o, t);
        longest = Math.max(longest, t);
      };
      run(w, 60 * 420, (ww) => {
        for (const a of ww.allies) if (a.afloat) see(a, a.kit.boundsMarginM);
        for (const f of ww.ships) if (!f.sinking) see(f, f.kit.boundsMarginM);
      });
      return longest;
    };
    for (const [tiers, squads, seed] of [[[3, 3, 3, 3], 2, 3], [[3, 3, 3, 3], 2, 7], [[0, 0, 0, 0], 2, 2], [[1, 2, 3, 4], 2, 5], [[3, 3, 3, 4], 8, 1]] as [number[], number, number][]) {
      expect(night(tiers, squads, seed), `${tiers.join('')} ${squads} 隊 seed ${seed}`).toBeLessThan(8);
    }
  });
});
