// v0.13.1 IP1（ユーザーの S2 の実機の感想 2026-12-17「重巡と軽巡は雷撃して欲しいですね。…あと戦闘中に水上機母艦が微動だにしないので戦域を遠巻きに移動するようにしてください。
// また、戦艦が隅っこを船首こすりながら進んでいるのは挙動としてしょうがないのかな？」）の世界:
// - 縁の回避（core/raid-edge の raidEdgeHeading）: 縁から余白の内で外へ向かう分を捨てて縁に沿う・海の中では針路そのまま・真っ直ぐ縁へ向いていれば中心へ。
// - 水上機母艦の巡回点（raidTenderWaypoint・raidTenderNext）: 縁の内の角と辺の中点のうち旗艦から遠い点を巡る（v0.13.1 IP1 の見直しで standoff の輪から替えた）。
// - 世界: 軽巡と重巡が段の輪の上から魚雷を撃つ（知らせは艦級）・母艦は動いて旗艦から離れている・改装した艦が縁に押し付けられない（駆逐艦の段は今までのまま＝tests/raid-stage10-baseline）。
import { describe, expect, it } from 'vitest';
import { createRaidEventLog, RAID_EV_LAUNCH } from '../src/core/raid-events';
import { EDGE_INWARD, raidEdgeHeading, raidEdgeMargin, raidTenderNext, raidTenderWaypoint, TENDER_WAYPOINTS } from '../src/core/raid-edge';
import { RAID_TIER_AV, RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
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

describe('母艦の巡回点（raidTenderWaypoint・raidTenderNext）', () => {
  const out = { x: 0, y: 0 };
  it('8 つの巡回点は縁から margin の内の長方形の角と辺の中点（0 北西 → 時計回り → 7 西）', () => {
    const pts = Array.from({ length: TENDER_WAYPOINTS }, (_, k) => (raidTenderWaypoint(k, W, H, 500, out), [out.x, out.y]));
    expect(pts).toEqual([[500, 500], [6000, 500], [11500, 500], [11500, 5000], [11500, 9500], [6000, 9500], [500, 9500], [500, 5000]]);
  });
  it('決めていなければ旗艦から一番遠い点・走っている間は 1.25 倍より遠い点が出るまで替えない・着けば今の点を除いて一番遠い点へ', () => {
    // 旗艦が西の中ほど → 一番遠いのは東の角（北東か南東）
    const k0 = raidTenderNext(-1, 2000, 4000, 6000, 9000, W, H, 500, out);
    expect([2, 4]).toContain(k0);
    // 旗艦が少し動いても（ほかの点が 1.25 倍遠くならない）今の点のまま
    expect(raidTenderNext(k0, 2600, 4200, 6000, 9000, W, H, 500, out)).toBe(k0);
    // 今の点に着けば、今の点を除いて一番遠い点（同じ東の辺の隣）
    raidTenderWaypoint(k0, W, H, 500, out);
    const k1 = raidTenderNext(k0, 2000, 4000, out.x, out.y, W, H, 500, { x: 0, y: 0 });
    expect(k1).not.toBe(k0);
    expect([2, 3, 4]).toContain(k1);
    // 旗艦が東の端へ渡れば西の点へ替える
    expect([0, 6, 7]).toContain(raidTenderNext(k0, 11000, 5000, 6000, 9000, W, H, 500, out));
  });
});

const run = (w: RaidWorld, steps: number, each?: (w: RaidWorld) => void): RaidWorld => {
  for (let i = 0; i < steps && stepRaidWorld(w) === RAID_END_NONE; i++) each?.(w);
  return w;
};

describe('世界（v0.13.1 IP1）', () => {
  it('軽巡と重巡は魚雷を段の輪の上から段の torpedo_range_m で撃つ（駆逐艦の輪まで寄らない）。駆逐艦の段は allies.torpedo_range_m のまま。知らせは「味方の軽巡が雷撃」', () => {
    const rf = RAID_SETUP.rules.allies.refits;
    expect([RAID_SETUP.allyTiers[0]!.torpedoRangeM, RAID_SETUP.allyTiers[RAID_TIER_CL]!.torpedoRangeM, RAID_SETUP.allyTiers[RAID_TIER_CA]!.torpedoRangeM]).toEqual([RAID_SETUP.rules.allies.torpedoRangeM, rf.cl.torpedoRangeM, rf.ca.torpedoRangeM]);
    for (const t of [rf.cl, rf.ca]) expect(t.torpedoRangeM).toBeGreaterThan(t.holdRangeM); // 輪の上で届く
    for (const tier of [RAID_TIER_CL, RAID_TIER_CA]) {
      const w = createRaidWorld(RAID_SETUP, raidForceOf(1, 1, 'auto', [1], [tier]), 7);
      const left0 = w.allies[0]!.torpedoesLeft;
      expect(left0).toBe(RAID_SETUP.allyTiers[tier]!.torpedoes);
      run(w, 60 * 240);
      expect(w.allies[0]!.torpedoesLeft, `tier ${tier}`).toBeLessThan(left0);
      // 知らせ: 味方の艦の雷撃は b に段
      const log = createRaidEventLog(8);
      const fx = new RaidFxBridge(log, 1);
      fx.w = w;
      fx.onTorpedoLaunch(w.allies[0]!.unit);
      expect([log.kind[0], log.a[0], log.b[0]], `tier ${tier}`).toEqual([RAID_EV_LAUNCH, -1, tier]);
    }
    expect(raidEventJa(RAID_EV_LAUNCH, -1, RAID_TIER_CL)).toBe('味方の軽巡が雷撃');
    expect(raidEventJa(RAID_EV_LAUNCH, -1, 0)).toBe('味方の駆逐艦が雷撃');
    expect(raidEventEn(RAID_EV_LAUNCH, -1, RAID_TIER_CA)).toBe('Friendly heavy cruiser fires torpedoes');
    expect(raidEventEn(RAID_EV_LAUNCH, -1, 0)).toBe('Friendly destroyers fire torpedoes');
  });
  it('水上機母艦は撃たず戦域を遠巻きに回る: 動き続け（ほぼ回る速さで）、旗艦から離れ、海の内に収まる', () => {
    const w = createRaidWorld(RAID_SETUP, raidForceOf(8, 4, 'auto', [1, 2, 3, 4], [RAID_TIER_AV, 0, 0, 0]), 5);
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
