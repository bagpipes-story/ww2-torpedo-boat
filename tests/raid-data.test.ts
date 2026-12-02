// 殴り込みモード（v0.10.0 S0）の data（data/raid.json）: Boot の検査 V-G1〜V-G6 が今の data で通り、壊した写しでは鍵を名指して止まる。設定（systems/raid-setup）は記録の値を読む。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { RAID_POLICY_AUTO, RAID_POLICY_ENVELOP, RAID_POLICY_IDS, raidPolicyIndex } from '../src/core/raid-data';
import { RAID_SEED_ALLY_GUN, RAID_SEED_BOAT_HIT, RAID_SEED_ENEMY_GUN, RAID_SEED_LOOKOUT, RAID_SEED_MAGAZINE, RAID_SEED_NIGHT, RAID_SEED_POLICY, RAID_SEED_TORPEDO } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, raidDataWith } from './raid-kit';

type Rec = Record<string, unknown>;
const at = (r: Rec, ...keys: string[]): Rec => keys.reduce((o, k) => o[k] as Rec, r);

describe('data/raid.json（殴り込みモード）', () => {
  it('今の data は V-G1〜V-G6 を通り、設計の既定（隊 4 × 3 隻・手持ち 1 隊・駆逐艦 2・方針 4 つ・包囲連携は予約）のとおり', () => {
    const r = validateRaid(gameData);
    expect([r.player.squadsMax, r.player.boatsPerSquad, r.player.squadsStart, r.allies.destroyersMax]).toEqual([4, 3, 1, 2]);
    expect(r.policies.enabled).toEqual(['assault', 'stealth', 'decoy', 'auto']);
    expect((gameData.raid.policies as unknown as Rec)['reserved']).toEqual(['envelop']);
    expect(r.player.boatId).toBe('us_elco80');
    expect(r.bands.map((b) => [b.squads, b.destroyers, b.winMinPct, b.winMaxPct])).toEqual([[1, 0, 0, 3], [2, 0, 10, 25], [3, 0, 30, 50], [4, 2, 65, 85]]);
  });

  it('方針の番号は enabled の語の順で、包囲連携（envelop）は v0.10.0 では選べない', () => {
    const r = RAID_SETUP.rules;
    expect(RAID_POLICY_IDS.map((id) => raidPolicyIndex(r, id))).toEqual([0, 1, 2, 3]);
    expect(RAID_POLICY_AUTO).toBe(3);
    expect(RAID_POLICY_ENVELOP).toBe(4);
    expect(() => raidPolicyIndex(r, 'envelop')).toThrow(/包囲連携は v0\.10\.1/);
    expect(() => raidForceOf(r, 1, 0, ['envelop'])).toThrow(/envelop/);
    expect(() => validateRaid(raidDataWith((d) => (at(d, 'policies')['enabled'] = ['assault', 'envelop'])))).toThrow(/V-G1.*policies\.enabled/);
  });

  it('乱数の系列は seed+51〜+58 の 8 つ（今までの +50 までと重ならない）', () => {
    const offs = [RAID_SEED_NIGHT, RAID_SEED_LOOKOUT, RAID_SEED_ENEMY_GUN, RAID_SEED_BOAT_HIT, RAID_SEED_TORPEDO, RAID_SEED_POLICY, RAID_SEED_ALLY_GUN, RAID_SEED_MAGAZINE];
    expect(offs).toEqual([51, 52, 53, 54, 55, 56, 57, 58]);
  });

  it('設定は記録の値を読む: 艇は Elco 80 の魚雷 4 本と煙幕・旗艦は扶桑型（弾薬庫の規則つき・沈む本数は殴り込みの上書き）・護衛は data の隻数・味方の駆逐艦は us_destroyer', () => {
    const s = RAID_SETUP;
    const fuso = gameData.enemies.enemies.find((e) => e.id === 'ijn_battleship_fuso') as unknown as { torpedo_hits_to_sink: number; hull_hp: number; magazine: { on_hits: number[] } };
    expect(s.torpedoCount).toBe(4);
    expect(s.smoke.durationS).toBe(5);
    expect(s.flagship.enemyId).toBe('ijn_battleship_fuso');
    expect(s.flagship.hitsToSink).toBe(s.rules.enemy.flagship.hitsToSink ?? fuso.torpedo_hits_to_sink);
    expect(s.flagship.magazine?.onHits).toEqual(fuso.magazine.on_hits);
    expect(s.escorts.length).toBe(s.rules.enemy.escorts.length);
    expect(s.ally.enemyId).toBe('us_destroyer');
    expect(s.ally.hullHp).toBe(300);
    expect(s.timeScale).toBe(gameData.hitRateModel.world.time_scale);
    // 上書きが null なら記録の値
    expect(buildRaidSetup(raidDataWith((d) => (at(d, 'enemy', 'flagship')['torpedo_hits_to_sink'] = null))).flagship.hitsToSink).toBe(fuso.torpedo_hits_to_sink);
  });
});

describe('壊した data は Boot で止まる（鍵を名指す）', () => {
  const cases: readonly [string, (d: Rec) => void, RegExp][] = [
    ['V-G1 知らない鍵', (d) => (at(d, 'sea')['extra'] = 1), /V-G1.*sea\.extra/],
    ['V-G1 鍵が無い', (d) => delete at(d, 'policies', 'stealth')['standoff_m'], /V-G1.*policies\.stealth\.standoff_m/],
    ['V-G1 source は design', (d) => (at(d, 'enemy')['source'] = 'historical'), /V-G1.*enemy\.source/],
    ['V-G1 数の範囲', (d) => (at(d, 'enemy', 'targeting')['retarget_ratio'] = 1.5), /V-G1.*retarget_ratio/],
    ['V-G2 艇が無い', (d) => (at(d, 'player')['boat_id'] = 'nope'), /nope/],
    ['V-G2 煙幕の無い艇', (d) => (at(d, 'player')['boat_id'] = 'jp_t38'), /V-G2.*煙幕/],
    ['V-G2 旗艦は戦艦か重巡', (d) => (at(d, 'enemy', 'flagship')['enemy_id'] = 'ijn_destroyer'), /V-G2.*ship_class/],
    ['V-G3 出発点の数', (d) => (at(d, 'player')['start_x_m'] = [6000]), /V-G3.*start_x_m/],
    ['V-G3 艦隊の出発が縁に近い', (d) => (at(d, 'enemy', 'start')['x_m'] = 1200), /V-G3.*余白/],
    ['V-G4 奇襲の距離の順', (d) => (at(d, 'policies', 'stealth')['blown_fire_range_m'] = 500), /V-G4.*stealth/],
    ['V-G4 陽動の輪は閃光の内', (d) => (at(d, 'policies', 'decoy')['flash_reveal_m'] = 3000), /V-G4.*decoy/],
    ['V-G5 円の上で見つかる', (d) => (at(d, 'policies', 'stealth')['standoff_m'] = 1600), /V-G[45]/],
    ['V-G5 艦隊が静音より速い', (d) => (at(d, 'enemy')['fleet_speed_kt'] = 18), /V-G5.*fleet_speed_kt/],
    ['V-G6 帯の編成が上限を超える', (d) => ((at(d, 'sim')['bands'] as Rec[])[0]!['squads'] = 9), /V-G6/],
  ];
  it.each(cases)('%s', (_name, f, re) => {
    expect(() => validateRaid(raidDataWith(f))).toThrow(re);
  });
});
