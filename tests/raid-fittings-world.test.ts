// 殴り込みの友軍艦の追加装備（v0.13.9）の夜の同一: ① 新しい品を 1 つも持っていない夜は、追加装備の前（v0.13.7 IP1＝551a156）の世界と 1 ビットも同じ（下の指紋は 551a156 の世界で取った値）。
// 6 隊以上の自動は v0.13.13 から波状攻撃＝指紋は raidBeforeWaves の写しで見る。
// ② どの艦級の品も、その艦級の艦がいない夜には何も変えない（15 本の鎖の一番上の段）。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { applyRaidGear, applyRaidUpgrades, raidSimGear } from '../src/config/raid-loadout';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { RAID_END_NONE, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { ALLIES, isFit } from './raid-class-kit';
import { fitWorld } from './raid-fittings-kit';
import { raidBeforeWaves, raidDataWith } from './raid-kit';

const r6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/** 夜の跡（60 ステップおきの位置・船体・本数）と結末・数え・乱数の系列の次の数の指紋 */
function digest(w: RaidWorld): string {
  const h = createHash('sha256');
  while (stepRaidWorld(w) === RAID_END_NONE) {
    if (w.steps % 60 !== 0) continue;
    h.update(JSON.stringify([...w.boats, ...w.allies, ...w.ships].map((x) => [r6(x.state.x), r6(x.state.y), r6(x.state.headingDeg)])));
    h.update(JSON.stringify([w.boats.map((b) => r6(b.damage.hp)), w.allies.map((a) => [r6(a.hp), a.torpedoHitsTaken, a.gunHits]), w.ships.map((x) => [r6(x.hullHp), x.hitsTaken])]));
  }
  h.update(JSON.stringify([w.end, w.steps, w.torpedoesFired, w.torpedoHits, w.escortsSunk, w.flagGunTorpedoes, w.allyTorpedoHits, w.air?.downed ?? -1, w.air?.flares ?? -1, w.cats?.runs ?? -1, w.cats?.bombHits ?? -1]));
  h.update(JSON.stringify([w.rng.lookout, w.rng.enemyGun, w.rng.boatHit, w.rng.torpedo, w.rng.allyGun, w.rng.magazine, w.rng.defense, w.rng.shipGun, w.rng.enemyTorpedo].map((x) => x.next())));
  return h.digest('hex').slice(0, 16);
}

/** 追加装備の前からある補強 40 品 */
const OLD_UPS = ALLIES.filter((a) => a.kind === 'upgrade' && !isFit(a)).map((a) => a.id);
/** v0.13.13: 指紋は自動が波状攻撃を選ばず、11 面からの旗艦の本数も前の値の写しで見る（tests/raid-kit の raidBeforeWaves） */
const BEFORE = raidDataWith(raidBeforeWaves);
const GEARED = applyRaidGear(BEFORE, raidSimGear(BEFORE));

describe('追加装備を持っていない夜は 551a156 と 1 ビットも同じ', () => {
  it.each([
    [10, [0, 1, 2, 3], false, 6, 4, '4aa51bca586c0279'],
    [14, [0, 0, 4, 2], true, 8, 5, 'e1b23b4ed963a4a9'],
    [18, [3, 3, 4, 1], true, 8, 6, '0ff540ba28488fe3'],
    [24, [1, 2, 3, 4], true, 8, 7, 'd73a5158aa7ac159'],
  ] as const)('%i 面・段 %j・前の補強 %s・%i 隊・seed %i', (stage, tiers, ups, squads, seed, want) => {
    expect(OLD_UPS.length).toBe(40);
    const s = buildRaidSetup(ups ? applyRaidUpgrades(GEARED, OLD_UPS) : GEARED, stage);
    const w = createRaidWorld(s, raidForceOf(squads, tiers.length, 'auto', tiers.map((_, i) => i + 1), tiers), seed);
    expect(digest(w)).toBe(want);
    expect([w.sonarTurns, w.starShells, w.shipAaDowned, w.flagWarheadExtra, w.cats?.flagCalls ?? 0]).toEqual([0, 0, 0, 0, 0]);
  }, 120_000);
});

describe('その艦級の艦がいない夜には何も変えない', () => {
  it.each(RAID_TIER_IDS.map((t, i) => [t, i] as const))('%s の 3 本の鎖の一番上の段（ほかの 4 つの艦級の 4 隻・10 面＝水上機もいる）', (tier, index) => {
    const mine = ALLIES.filter((a) => isFit(a) && a.tier === tier).map((a) => a.id);
    expect(mine.length).toBe(tier === 'bb' ? 8 : 9);
    const fleet = [0, 1, 2, 3, 4].filter((k) => k !== index);
    const night = (ids: readonly string[]): string => digest(fitWorld(10, ids, fleet, 11, 3));
    expect(night(mine)).toBe(night([]));
  }, 120_000);
});
