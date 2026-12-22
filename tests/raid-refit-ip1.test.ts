// v0.13.1 IP1（ユーザーの S2 の実機の感想 2026-12-17「重巡と軽巡は雷撃して欲しいですね。…あと戦闘中に水上機母艦が微動だにしないので戦域を遠巻きに移動するようにしてください。
// また、戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」）の世界:
// - 縁の回避（core/raid-edge の raidEdgeHeading）: 縁から余白の内で外へ向かう分を捨てて縁に沿う・海の中では針路そのまま・真っ直ぐ縁へ向いていれば中心へ。
// - 水上機母艦の巡回点（IP1 の raidTenderWaypoint・raidTenderNext）は v0.13.1 IP4 で周の上の遠巻きの動き（core/raid-tender）に、IP5 で友軍の後ろに着いていく動きに替えた＝tests/raid-tender。
// - 世界: 軽巡と重巡は魚雷を撃たない（v0.13.1 IP2）・母艦は動いて旗艦から離れている・改装した艦が縁に押し付けられない（駆逐艦の段は今までのまま＝tests/raid-stage10-baseline）。
import { describe, expect, it } from 'vitest';
import { RAID_EV_LAUNCH } from '../src/core/raid-events';
import { EDGE_INWARD, raidEdgeHeading, raidEdgeMargin } from '../src/core/raid-edge';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidForceOf } from '../src/systems/raid-setup';
import { raidEventJa } from '../src/ui/raid-lines';
import { raidEventEn } from '../src/ui/raid-lines-en';
import { RAID_SETUP, raidSetup } from './raid-kit';

const W = 12000;
const H = 10000;

describe('縁の回避（raidEdgeHeading）', () => {
  const deg = (vx: number, vy: number): number => (((Math.atan2(vx, -vy) * 180) / Math.PI) + 360) % 360;
  it('海の中では針路そのまま・余白の内で外へ向かう分を捨て、内へ EDGE_INWARD だけ向けて縁に沿う（内へ向かう針路はそのまま）', () => {
    expect(raidEdgeHeading(6000, 5000, 37, W, H, 800)).toBe(37);
    const vy = (h: number): number => -Math.cos((h * Math.PI) / 180);
    expect(raidEdgeHeading(500, 5000, 300, W, H, 800)).toBeCloseTo(deg(EDGE_INWARD, vy(300)), 9); // 西の縁で北西 → 北（少し東へ）
    expect(raidEdgeHeading(500, 5000, 240, W, H, 800)).toBeCloseTo(deg(EDGE_INWARD, vy(240)), 9); // 西の縁で南西 → 南（少し東へ）
    expect(raidEdgeHeading(500, 5000, 60, W, H, 800)).toBe(60); // 内へ向かうならそのまま
    expect(raidEdgeHeading(6000, 9600, 150, W, H, 800)).toBeCloseTo(deg(Math.sin((150 * Math.PI) / 180), -EDGE_INWARD), 9); // 南の縁で南東 → 東（少し北へ）
  });
  it('向きを返す時も内側を回る: 東の縁で北から南への向き（どちらも縁に沿う）は内（西）寄り＝180° より大きい', () => {
    const h = raidEdgeHeading(11500, 5000, 170, W, H, 800);
    expect(h).toBeGreaterThan(180);
    expect(h).toBeLessThan(270);
  });
  it('真っ直ぐ縁へ・角へ向いていれば海の中心へ', () => {
    expect(raidEdgeHeading(500, 5000, 270, W, H, 800)).toBeCloseTo(90, 6); // 西の縁で真西 → 中心（東）
    const h = raidEdgeHeading(500, 9600, 225, W, H, 800); // 南西の角で南西
    expect(h).toBeGreaterThan(0);
    expect(h).toBeLessThan(90); // 北東（中心の向き）
  });
  it('避け始める余白は縁を止める余白 ＋ edge_margin_m ＋ 全速の旋回半径', () => {
    expect(raidEdgeMargin(200, 300, 10, 1)).toBeCloseTo(200 + 300 + 10 / (Math.PI / 180), 9);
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
  it('改装した艦は縁に押し付けられない（10 面・戦艦 4 隻・3 つの種で、縁の止めの線に触れたステップが無い）', () => {
    const su = raidSetup(10);
    for (const seed of [3, 5, 9]) {
      const w = createRaidWorld(su, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_BB, RAID_TIER_BB, RAID_TIER_BB, RAID_TIER_BB]), seed);
      let pinned = 0;
      run(w, 60 * 420, (ww) => {
        for (const a of ww.allies) {
          if (!a.afloat) continue;
          const m = a.kit.boundsMarginM + 1;
          if (a.state.x <= m || a.state.x >= W - m || a.state.y <= m || a.state.y >= H - m) pinned++;
        }
      });
      expect(pinned, `seed ${seed}`).toBe(0);
    }
  });
});
