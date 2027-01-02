// 殴り込みモード（v0.10.0 S0・S0b）の data（data/raid.json）: Boot の検査 V-G1〜V-G7 が今の data で通り、壊した写しでは鍵を名指して止まる。全体方針は 5 つ・面は手作りの 5 つと 6 面からの伸び。
// 設定（systems/raid-setup）は記録の値を読む。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { validateRaidFittings } from '../src/config/raid-fittings-data';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_IDS, RAID_HANDMADE_STAGES, raidDoctrineIndex, raidStageRule } from '../src/core/raid-data';
import {
  RAID_SEED_AIR, RAID_SEED_AIR_AA, RAID_SEED_AIR_DODGE, RAID_SEED_ALLY_AA, RAID_SEED_ALLY_BATTERY, RAID_SEED_BLACK_CAT,
  RAID_SEED_ALLY_GUN, RAID_SEED_BOAT_HIT, RAID_SEED_ENEMY_GUN, RAID_SEED_ENEMY_TORPEDO, RAID_SEED_LOOKOUT, RAID_SEED_MAGAZINE, RAID_SEED_NIGHT, RAID_SEED_POLICY, RAID_SEED_SHIP_GUN, RAID_SEED_TORPEDO,
} from '../src/core/raid-types';
import { ktToMps } from '../src/core/units';
import { TORPEDO_DEFENSE_SEED_OFFSET } from '../src/core/torpedo-defense';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, RAID_SETUP, raidDataWith, raidSetup } from './raid-kit';

type Rec = Record<string, unknown>;
const at = (r: Rec, ...keys: (string | number)[]): Rec => keys.reduce((o, k) => (o as Record<string | number, unknown>)[k] as Rec, r);

describe('data/raid.json（殴り込みモード）', () => {
  it('今の data は V-G1〜V-G7 を通り、設計の既定（隊 8 × 3 隻〔v0.10.3 IP1。v0.10.3 までは 4〕・手持ち 1 隊・駆逐艦 4〔v0.10.3 の U-A9 で 3・v0.13.0 IP2 で 4〕・全体方針 5 つ・手作りの 10 面〔v0.10.4 S0。v0.10.3 までは 5〕）のとおり', () => {
    const r = RAID_RULES;
    expect([r.player.squadsMax, r.player.boatsPerSquad, r.player.squadsStart, r.allies.destroyersMax]).toEqual([8, 3, 1, 4]);
    expect(r.allies.startXM).toEqual([7200, 8800, 10400, 12000]); // v0.13.0 IP2: 4 番艦は 1,600 m おきの続き（1〜3 番艦の夜は前と同じ出発）
    expect(r.player.startXM).toEqual([8000, 6400, 9600, 4800, 11200, 3200, 12800, 5600]); // 1〜4 隊は今までの点（1〜4 隊の夜は v0.10.3 と同じ出発）
    expect(r.simGear).toEqual(['raid_pt_engine', 'raid_pt_smoke', 'raid_pt_mk13']); // v0.10.3 U-A10: 帯は装備を持った艇で測る（IP1 で魚雷架台 6 基を外して 3 品。v0.14.0 から殴り込みの魚雷艇の補強の最初の段＝同じ効き）
    expect(r.doctrines.enabled).toEqual(['assault', 'decoy_stealth', 'envelop', 'waves', 'auto']);
    expect(r.stages.map((s) => s.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(RAID_HANDMADE_STAGES).toBe(10);
    expect(r.player.boatId).toBe('us_elco80');
    expect(r.bands.map((b) => [b.squads, b.destroyers, b.winMinPct, b.winMaxPct])).toEqual([[1, 0, 0, 3], [2, 0, 10, 25], [3, 0, 30, 50], [4, 2, 65, 85]]);
    // 面の狙い（全戦力の一番良い方針）は 2 面から下がり続ける（2〜5 面はユーザーの決め U-A5・6〜10 面は v0.10.4 S0 の設計の既定）
    expect(r.stages.slice(1).map((s) => [s.winMinPct, s.winMaxPct])).toEqual([[55, 70], [40, 55], [25, 40], [15, 30], [12, 27], [10, 24], [8, 21], [6, 18], [0, 8]]);
  });

  it('全体方針の番号は enabled の語の順（ユーザーの決め U-A3: 強襲・陽動＋奇襲・包囲連携・波状攻撃・自動）', () => {
    expect(RAID_DOCTRINE_IDS.map((id) => raidDoctrineIndex(id))).toEqual([0, 1, 2, 3, 4]);
    expect(RAID_DOCTRINE_AUTO).toBe(4);
    expect(raidForceOf(2, 1).doctrine).toBe(RAID_DOCTRINE_AUTO);
    expect(() => raidDoctrineIndex('stealth')).toThrow(/方針 stealth は無い/);
    expect(() => validateRaid(raidDataWith((d) => (at(d, 'doctrines')['enabled'] = ['assault', 'auto'])))).toThrow(/V-G1.*doctrines\.enabled/);
  });

  it('乱数の系列は seed+51〜+58 と、魚雷への射撃の +59、v0.10.1 IP2 の砲の組 +60・護衛の雷撃 +61（今までの +50 までと重ならない）', () => {
    const offs = [RAID_SEED_NIGHT, RAID_SEED_LOOKOUT, RAID_SEED_ENEMY_GUN, RAID_SEED_BOAT_HIT, RAID_SEED_TORPEDO, RAID_SEED_POLICY, RAID_SEED_ALLY_GUN, RAID_SEED_MAGAZINE, TORPEDO_DEFENSE_SEED_OFFSET, RAID_SEED_SHIP_GUN, RAID_SEED_ENEMY_TORPEDO];
    expect(offs).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61]);
    // その後: 水上機 +62〜+64・ブラックキャット +65・v0.13.9 の追加装備（VT 信管 +66・両用砲の別の組 +67）
    expect([RAID_SEED_AIR, RAID_SEED_AIR_DODGE, RAID_SEED_AIR_AA, RAID_SEED_BLACK_CAT, RAID_SEED_ALLY_AA, RAID_SEED_ALLY_BATTERY]).toEqual([62, 63, 64, 65, 66, 67]);
  });

  it('v0.13.9: 追加装備の値 allies.fittings は買っていない値（V-G12）で、壊れた形は鍵を名指して止まる（V-G1）', () => {
    const f = RAID_RULES.allies.fittings;
    expect(f).toEqual({
      sonarHearM: 0, sonarPassM: 160, sonarHoldS: 2, warheadFactor: 1, flashlessHitLength: 1, flashlessLengthGain: 1.4, star: { dispersionFactor: 1, rangeM: 6500, gapS: 25, durationS: 15 }, pumpHullPerS: 0,
      aaRangeM: 0, aaRatePerS: 0.05, batteryMounts: 0, batteryRangeM: 5000, batteryPool: 24, powerKeep: 0, flagCallS: 0,
    });
    expect(() => validateRaidFittings(gameData)).not.toThrow();
    // 買った値が base に残っていれば V-G12（出撃の写しでは見ない＝validateRaid は通る）
    const on: [string, (x: Rec) => void][] = [
      ['sonar_hear_m', (x) => (x['sonar_hear_m'] = 800)], ['warhead_factor', (x) => (x['warhead_factor'] = 1.25)], ['flashless_hit_length', (x) => (x['flashless_hit_length'] = 0.9)],
      ['star_shell\\.dispersion_factor', (x) => (at(x, 'star_shell')['dispersion_factor'] = 0.9)], ['pump_hull_per_min', (x) => (x['pump_hull_per_min'] = 8)], ['aa_range_m', (x) => (x['aa_range_m'] = 2500)],
      ['second_battery\\.mounts', (x) => (at(x, 'second_battery')['mounts'] = 2)], ['power_keep', (x) => (x['power_keep'] = 0.2)], ['flag_call_s', (x) => (x['flag_call_s'] = 100)],
    ];
    for (const [key, mut] of on) {
      const d = raidDataWith((r) => mut(at(r, 'allies', 'fittings')));
      expect(() => validateRaid(d), key).not.toThrow();
      expect(() => validateRaidFittings(d), key).toThrow(new RegExp(`V-G12.*allies\\.fittings\\.${key} は`));
    }
    const broken: [string, (x: Rec) => void][] = [
      ['sonar_pass_m', (x) => delete x['sonar_pass_m']], ['extra', (x) => (x['extra'] = 1)], ['warhead_factor', (x) => (x['warhead_factor'] = 0.5)], ['flashless_hit_length', (x) => (x['flashless_hit_length'] = 1.1)],
      ['flashless_length_gain', (x) => (x['flashless_length_gain'] = 0.9)], ['flashless_length_gain', (x) => Object.assign(x, { flashless_hit_length: 0.4, flashless_length_gain: 1.8 })], // 当たりの長さが無くなる組も止まる
      ['gap_s', (x) => (at(x, 'star_shell')['gap_s'] = 0)], ['duration_s', (x) => (at(x, 'star_shell')['duration_s'] = 26)], ['mounts', (x) => (at(x, 'second_battery')['mounts'] = 1.5)], ['power_keep', (x) => (x['power_keep'] = 1.5)],
    ];
    for (const [key, mut] of broken) expect(() => validateRaid(raidDataWith((r) => mut(at(r, 'allies', 'fittings')))), key).toThrow(new RegExp(`V-G1.*${key}`));
  });

  it('v0.10.1 IP2: 味方の駆逐艦は史実の Mk 15・舷側の発射管、護衛は九三式を 4 本ずつ 2 回、扶桑型・最上の主砲は記録の ship_guns（殴り込みだけ）', () => {
    const r = RAID_RULES;
    expect([r.allies.torpedoId, r.allies.torpedoRangeM, r.allies.litTorpedoRangeM, r.allies.tubeArcDeg, r.allies.tubePositions]).toEqual(['us_mk15', 3300, 3300, [60, 120], [0.56, 0.64]]);
    const ta = r.enemy.torpedoAttack;
    expect([ta.shipIds, ta.torpedoId, ta.torpedoes, ta.salvo, ta.salvoGapS, ta.fireRangeM, ta.spreadDeg, ta.aimErrorDeg, ta.tubeArcDeg, ta.tubePositions, ta.hitsToSinkAlly]).toEqual([
      ['ijn_destroyer'], 'jp_type93', 8, 4, 20, 5000, 3, 4, [60, 120], [0.45, 0.62], 1,
    ]);
    // v0.10.4 S0: 大和型の 15.5 cm と長良型の 14 cm も味方の駆逐艦を先に撃つ組に（1〜5 面の艦は持たない＝1〜5 面の夜は同じ）
    expect([r.enemy.shipFire.priorityGunIds, r.enemy.shipFire.shellPool]).toEqual([['sec_152mm', 'main_127mm', 'sec_155mm', 'main_140mm'], 12]);
    const s = RAID_SETUP;
    expect(s.allyTorpedo.speedMps).toBeCloseTo(ktToMps(45), 9);
    expect(s.enemyTorpedo.speedMps).toBeCloseTo(ktToMps(48), 9);
    expect(s.ally.torpedoTubes).toBe(10);
    expect(s.stage.kits.map((k) => k.torpedoTubes)).toEqual([0, 8, 8, 8, 8]);
    const flag = s.stage.kits[0]!;
    expect(flag.mainGunnery?.guns.map((g) => [g.id, g.count, g.effectiveM, g.roundsPerMinPerGun, g.damage])).toEqual([['main_356mm', 12, 6000, 1.5, 120]]);
    expect(raidSetup(3).stage.kits[0]!.mainGunnery?.guns.map((g) => [g.id, g.count, g.effectiveM, g.roundsPerMinPerGun, g.damage])).toEqual([['main_203mm', 6, 5500, 2, 100]]);
    // 記録の guns（13 任務が読む）は主砲を持たないまま
    for (const id of ['ijn_battleship_fuso', 'ijn_cruiser_mogami']) expect(((gameData.enemies.enemies.find((e) => e.id === id) as unknown as { guns: { id: string }[] }).guns).some((g) => g.id.startsWith('main_'))).toBe(false);
  });

  it('設定は記録の値を読む: 艇は Elco 80 の魚雷 4 本と煙幕・1 面の旗艦は扶桑型（弾薬庫の規則つき・沈む本数は面の上書き）・味方の駆逐艦は us_destroyer・魚雷への射撃の口は砲から', () => {
    const s = RAID_SETUP;
    const fuso = gameData.enemies.enemies.find((e) => e.id === 'ijn_battleship_fuso') as unknown as { torpedo_hits_to_sink: number; magazine: { on_hits: number[] } };
    const flag = s.stage.kits[0]!;
    expect(s.torpedoCount).toBe(4);
    expect(s.smoke.durationS).toBe(5);
    expect(s.torpedoWakeVisible).toBe(true);
    expect(flag.enemyId).toBe('ijn_battleship_fuso');
    expect(flag.hitsToSink).toBe(RAID_RULES.stages[0]!.flagship.hitsToSink ?? fuso.torpedo_hits_to_sink);
    expect(flag.magazine?.onHits).toEqual(fuso.magazine.on_hits);
    expect(s.stage.kits.length).toBe(1 + RAID_RULES.stages[0]!.escorts.length);
    expect(s.stage.engagements).toEqual([4, 2, 2, 2, 2]);
    expect(s.stage.durationS).toBe(RAID_RULES.sea.durationS);
    expect(s.ally.enemyId).toBe('us_destroyer');
    expect(s.ally.hullHp).toBe(300);
    // 上書きが null なら記録の値
    expect(buildRaidSetup(raidDataWith((d) => (at(d, 'stages', 0, 'flagship')['torpedo_hits_to_sink'] = null))).stage.kits[0]!.hitsToSink).toBe(fuso.torpedo_hits_to_sink);
  });
});

describe('面（ユーザーの決め U-A4）', () => {
  it('手作りの 5 面は敵の作りが違う: 厚い護衛・速い旗艦（重巡）・夜明けの近い夜とレーダー・決戦', () => {
    const st = [1, 2, 3, 4, 5].map((n) => raidSetup(n).stage);
    expect(st.map((s) => s.kits.length - 1)).toEqual([4, 6, 4, 4, 6]);
    expect(st.map((s) => s.kits[0]!.enemyId)).toEqual(['ijn_battleship_fuso', 'ijn_battleship_fuso', 'ijn_cruiser_mogami', 'ijn_battleship_fuso', 'ijn_battleship_fuso']);
    expect(st.map((s) => s.radarShip)).toEqual([-1, -1, -1, 0, 0]);
    expect(st[3]!.durationS).toBeLessThan(st[0]!.durationS);
    expect(st[2]!.fleetSpeedMps).toBeGreaterThan(st[0]!.fleetSpeedMps);
    expect(st[4]!.engagedLookoutFactor).toBe(1);
    // 決戦の本隊は 2〜4 面より魚雷をよく撃つ（v0.10.3: 1 面は装備込みの較正で倍率 12＝5 面の 8 より強い。1 隊の扇に強く効かせて帯 R1 を保つため）
    for (const k of [1, 2, 3]) expect(st[4]!.defense.killRatePerS).toBeGreaterThan(st[k]!.defense.killRatePerS);
  });

  it('11 面からは最後の手作りの面（10 面）に艦の変化（endless.steps）を 1 面に 1 つ当て、その後（尾）は旗艦の本数・速さ・之字が伸び続ける（v0.10.4 S3）', () => {
    const e = RAID_RULES.endless;
    const K = e.ships.steps.length;
    const s10 = raidStageRule(RAID_RULES, 10, 6);
    let prev = s10;
    for (let n = 11; n <= 10 + K + 30; n++) {
      const s = raidStageRule(RAID_RULES, n, 6);
      expect(s.id).toBe(n);
      expect(s.flagship.hitsToSink!).toBeGreaterThanOrEqual(prev.flagship.hitsToSink!);
      expect(s.escorts.length).toBeGreaterThanOrEqual(prev.escorts.length);
      expect(s.detectionMultiplier).toBeGreaterThanOrEqual(prev.detectionMultiplier);
      expect(s.defenseFactor).toBeGreaterThanOrEqual(prev.defenseFactor);
      expect(s.zigzagS).toBeLessThanOrEqual(prev.zigzagS);
      expect(s.fleetSpeedKt).toBeGreaterThanOrEqual(prev.fleetSpeedKt);
      expect(1 + s.escorts.length).toBeLessThanOrEqual(e.ships.shipsMax);
      // 10 面の護衛の位置は替わらない（替えるのは艦の種類だけ）・足した艦は後ろへ並ぶ
      s10.escorts.forEach((x, i) => expect(s.escorts[i]!.station).toEqual(x.station));
      if (n <= 10 + K) {
        // steps の間は艦隊が 1 つずつ変わる（足すか替える）・見張りと速さと之字は 10 面のまま
        expect(s.escorts.map((x) => x.enemyId)).not.toEqual(prev.escorts.map((x) => x.enemyId));
        expect([s.fleetSpeedKt, s.zigzagS, s.detectionMultiplier]).toEqual([s10.fleetSpeedKt, s10.zigzagS, s10.detectionMultiplier]);
      } else {
        expect(s.escorts).toEqual(raidStageRule(RAID_RULES, 10 + K, 6).escorts);
        expect(s.flagship.hitsToSink!).toBe(prev.flagship.hitsToSink! + e.hitsAdd);
      }
      prev = s;
    }
    expect(prev.fleetSpeedKt).toBe(e.fleetSpeedMaxKt);
    expect(prev.zigzagS).toBe(e.zigzagSMin);
    expect(() => raidStageRule(RAID_RULES, 0, 6)).toThrow(/面/);
    expect(raidSetup(12).stage.n).toBe(12);
  });
});

describe('壊した data は Boot で止まる（鍵を名指す）', () => {
  const cases: readonly [string, (d: Rec) => void, RegExp][] = [
    ['V-G1 知らない鍵', (d) => (at(d, 'sea')['extra'] = 1), /V-G1.*sea\.extra/],
    ['V-G1 鍵が無い', (d) => delete at(d, 'doctrines', 'stealth')['standoff_m'], /V-G1.*doctrines\.stealth\.standoff_m/],
    ['V-G1 source は design', (d) => (at(d, 'enemy')['source'] = 'historical'), /V-G1.*enemy\.source/],
    ['V-G1 数の範囲', (d) => (at(d, 'enemy')['retarget_ratio'] = 1.5), /V-G1.*retarget_ratio/],
    ['V-G1 面は 5 つ', (d) => (d['stages'] as unknown[]).pop(), /V-G1.*stages/],
    ['V-G1 面の id は並びの順', (d) => (at(d, 'stages', 1)['id'] = 7), /V-G1.*stages\[1\]\.id/],
    ['V-G1 自動の替える先', (d) => (at(d, 'doctrines', 'auto')['switch_to'] = 'auto'), /V-G1.*switch_to/],
    ['V-G2 艇が無い', (d) => (at(d, 'player')['boat_id'] = 'nope'), /nope/],
    ['V-G2 煙幕の無い艇', (d) => (at(d, 'player')['boat_id'] = 'jp_t38'), /V-G2.*煙幕/],
    ['V-G2 旗艦は戦艦か重巡', (d) => (at(d, 'stages', 2, 'flagship')['enemy_id'] = 'ijn_destroyer'), /V-G2.*stages\[2\].*ship_class/],
    ['V-G3 出発点の数', (d) => (at(d, 'player')['start_x_m'] = [6000]), /V-G3.*start_x_m/],
    ['V-G3 艦隊の出発が縁に近い', (d) => (at(d, 'enemy', 'start')['x_m'] = 1200), /V-G3.*余白/],
    ['V-G4 奇襲の距離の順', (d) => (at(d, 'doctrines', 'stealth')['blown_fire_range_m'] = 500), /V-G4.*stealth/],
    ['V-G4 陽動の輪は閃光の内', (d) => (at(d, 'doctrines', 'decoy')['flash_reveal_m'] = 3000), /V-G4.*decoy/],
    ['V-G4 着いた扱いの角は円を回らない角の内（v0.10.1 IP1）', (d) => (at(d, 'doctrines', 'stealth')['arrive_ahead_deg'] = 40), /V-G4.*arrive_ahead_deg/],
    ['V-G4 寄る時の転舵の許しは 90° 以上', (d) => (at(d, 'doctrines', 'stealth')['run_in_turn_deg'] = 80), /V-G4.*run_in_turn_deg/],
    ['V-G4 離れる距離は筋の間より短い（v0.10.3 IP2）', (d) => (at(d, 'doctrines', 'stealth')['separation_m'] = 400), /V-G4.*separation_m/],
    ['V-G4 筋の間は円の 1/4 以下（v0.10.3 IP2）', (d) => (at(d, 'doctrines', 'stealth')['lane_spacing_m'] = 900), /V-G4.*lane_spacing_m/],
    ['V-G1 待つ点の速度合わせの利き', (d) => (at(d, 'doctrines', 'stealth')['hold_gain_per_s'] = 0), /V-G1.*hold_gain_per_s/],
    ['V-G4 側面の円は旗艦が逃げる距離の外', (d) => (at(d, 'doctrines', 'flank')['standoff_m'] = 2000), /V-G4.*flank/],
    ['V-G5 1 面の円の上で見つかる', (d) => (at(d, 'doctrines', 'stealth')['standoff_m'] = 1600), /V-G[45]/],
    ['V-G5 1 面の艦隊が静音より速い', (d) => (at(d, 'stages', 0)['fleet_speed_kt'] = 18), /V-G5.*fleet_speed_kt/],
    ['V-G5 1 面にレーダーは置かない', (d) => (at(d, 'stages', 0)['radar_picket'] = { escort: 0, range_m: 3000 }), /V-G5.*レーダー/],
    ['V-G6 帯の編成が上限を超える', (d) => ((at(d, 'sim')['bands'] as Rec[])[0]!['squads'] = 9), /V-G6/],
    ['V-G6 面の狙いは下がり続ける', (d) => (at(d, 'stages', 3)['target_win_pct'] = { min: 60, max: 80 }), /V-G6.*stages\[3\]/],
    ['V-G7 伸びの上限が最後の面より低い', (d) => (at(d, 'endless')['detection_multiplier_max'] = 1), /V-G7/],
    ['V-G1 発射管の射界は正横を含む（v0.10.1 IP2）', (d) => (at(d, 'allies')['tube_arc_deg'] = [100, 135]), /V-G1.*allies\.tube_arc_deg/],
    ['V-G1 発射管の位置は艦首 0・艦尾 1 の間', (d) => (at(d, 'enemy', 'torpedo_attack')['tube_positions'] = [1.2]), /V-G1.*tube_positions/],
    ['V-G1 雷撃の本数は斉射の倍数', (d) => (at(d, 'enemy', 'torpedo_attack')['torpedoes'] = 6), /V-G1.*torpedoes は salvo の倍数/],
    ['V-G1 知らない鍵（ship_fire）', (d) => (at(d, 'enemy', 'ship_fire')['extra'] = 1), /V-G1.*enemy\.ship_fire\.extra/],
    ['V-G2 priority_gun_ids は面の艦の砲', (d) => (at(d, 'enemy', 'ship_fire')['priority_gun_ids'] = ['sec_999mm']), /V-G2.*priority_gun_ids/],
    ['V-G2 雷撃の艦は面の艦', (d) => (at(d, 'enemy', 'torpedo_attack')['ship_ids'] = ['ijn_transport']), /V-G2.*ship_ids/],
    ['V-G2 雷撃の魚雷が無い', (d) => (at(d, 'enemy', 'torpedo_attack')['torpedo_id'] = 'nope'), /nope/],
    ['V-G4 雷撃の距離は魚雷の射程の内', (d) => (at(d, 'enemy', 'torpedo_attack')['fire_range_m'] = 30000), /V-G4.*torpedo_attack/],
    ['V-G4 味方の駆逐艦の撃つ距離は Mk 15 の射程の内', (d) => (at(d, 'allies')['torpedo_range_m'] = 6000), /V-G4.*allies\.torpedo_range_m/],
    ['V-G4 照らされている時の撃つ距離は torpedo_range_m 以上（v0.10.3 IP1）', (d) => (at(d, 'allies')['lit_torpedo_range_m'] = 3000), /V-G4.*lit_torpedo_range_m/],
    ['V-G4 照らされている時の撃つ距離は Mk 15 の射程の内（v0.10.3 IP1）', (d) => (at(d, 'allies')['lit_torpedo_range_m'] = 6000), /V-G4.*lit_torpedo_range_m/],
  ];
  it.each(cases)('%s', (_name, f, re) => {
    expect(() => validateRaid(raidDataWith(f))).toThrow(re);
  });
});
