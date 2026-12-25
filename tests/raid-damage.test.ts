// v0.13.1 IP7-2（ユーザーの要望 2026-12-22「中破と大破は速力と砲撃力に影響あっていいと思います」・範囲の答え「殴り込みだけ（推奨）」）: 殴り込みの艦の傷みの効きの data・検査・段。
// - data/raid.json の damage の形（V-G1）と、絵の境との一致・大破の艦が艦隊に付いて行ける・大破の護衛が位置の遊びの内に落ち着ける（V-G11。最後の 1 つは v0.13.1 IP7-2d）
// - 段は絵と同じ割合（中破 ⇔ 絵の中破・大破 ⇔ 絵の大破。小破は段 0）
// - source の pin: 乱数なし・確保なし・Phaser なし・掛ける所と掛けない所
// 世界の動き（速さ・砲の時計・変わらない時計・水上機母艦・最初の中破までの同一）は tests/raid-damage-world、掛からない所の動き（旋回・加速・AI と見張りの時計・弾の飛ぶ秒・縁の余白）は tests/raid-damage-unchanged。倍率は写し（tests/raid-damage-kit）で見る＝今の data の値に依らない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { SHIP_DAMAGE_HEAVY_FROM, SHIP_DAMAGE_MEDIUM_FROM } from '../src/config/ship-damage-art-config';
import { RAID_DAMAGE_HEAVY, RAID_DAMAGE_KEYS, RAID_DAMAGE_MEDIUM, RAID_DAMAGE_NONE, RAID_DAMAGE_SIDE_KEYS, raidAllyDamageLevel, raidDamageLevel, raidShipDamageLevel } from '../src/core/raid-damage';
import { RAID_TIER_BB, RAID_TIER_CA, RAID_TIER_CL, RAID_TIER_DD } from '../src/core/raid-refit';
import { RAID_FLAGSHIP } from '../src/core/raid-types';
import { SHIP_DAMAGE_HEAVY, SHIP_DAMAGE_MEDIUM, lostShare, shipDamageStage } from '../src/core/ship-damage';
import { DATA_OFF, DATA_ON, DESIGN_SIDE, RULES_OFF, RULES_ON, damageDataWith, damageWorld, hitsFor } from './raid-damage-kit';
import { RAID_RULES, raidDamageOff, raidDataWith } from './raid-kit';

type Rec = Record<string, unknown>;
const bad = (f: (d: Rec) => void): (() => unknown) => () => validateRaid(damageDataWith(f));
const side = (d: Rec, k: 'enemy' | 'allies'): Rec => d[k] as Rec;

describe('殴り込みの艦の傷みの効きの data（data/raid.json の damage。V-G1）', () => {
  it('今の data: 鍵はちょうど表のとおり・境は 1/2 と 3/4・倍率は 0 より大きく 1 以下で大破は中破より軽くない・並びは [1, 中破, 大破]', () => {
    const d = (gameData.raid as unknown as Rec)['damage'] as Rec;
    expect(Object.keys(d)).toEqual([...RAID_DAMAGE_KEYS]);
    expect(String(d['source']).startsWith('design')).toBe(true);
    expect([d['medium_from'], d['heavy_from']]).toEqual([0.5, 0.75]);
    for (const k of ['enemy', 'allies'] as const) {
      expect(Object.keys(side(d, k))).toEqual([...RAID_DAMAGE_SIDE_KEYS]);
      const s = RAID_RULES.damage[k];
      for (const row of [s.speed, s.gunRate]) {
        expect(row.length).toBe(3);
        expect(row[RAID_DAMAGE_NONE]).toBe(1);
        expect(row[RAID_DAMAGE_HEAVY]!).toBeGreaterThan(0);
        expect(row[RAID_DAMAGE_HEAVY]!).toBeLessThanOrEqual(row[RAID_DAMAGE_MEDIUM]!);
        expect(row[RAID_DAMAGE_MEDIUM]!).toBeLessThanOrEqual(1);
      }
    }
    expect([RAID_RULES.damage.mediumFrom, RAID_RULES.damage.heavyFrom]).toEqual([0.5, 0.75]);
  });
  it('今の data は効きを入れている（ユーザーの決め U-A28「中破と大破は速力と砲撃力に影響あっていい」）: 敵も味方も速さと砲の時計の中破・大破の倍率は 1 より小さい', () => {
    for (const k of ['enemy', 'allies'] as const) {
      for (const row of [RAID_RULES.damage[k].speed, RAID_RULES.damage[k].gunRate]) {
        expect(row[RAID_DAMAGE_MEDIUM]!, k).toBeLessThan(1);
        expect(row[RAID_DAMAGE_HEAVY]!, k).toBeLessThan(1);
      }
    }
  });
  it('写し: 敵は設計の値 [1, 0.8, 0.65]・[1, 0.7, 0.4]、味方は別の値 [1, 0.85, 0.7]・[1, 0.75, 0.5]（取り違えを見分ける）・8 つとも 1 の写しは [1, 1, 1]', () => {
    for (const k of ['enemy', 'allies'] as const) {
      expect([RULES_ON.damage[k].speed, RULES_ON.damage[k].gunRate]).toEqual(k === 'enemy' ? [[1, 0.8, 0.65], [1, 0.7, 0.4]] : [[1, 0.85, 0.7], [1, 0.75, 0.5]]);
      expect([RULES_OFF.damage[k].speed, RULES_OFF.damage[k].gunRate]).toEqual([[1, 1, 1], [1, 1, 1]]);
    }
  });
  it('形が違えば V-G1 で止まる: 知らない鍵・無い鍵・0・1 より大きい・大破が中破より軽い・境の順', () => {
    expect(bad((d) => (d['extra'] = 1))).toThrow(/V-G1: damage\.extra は知らない鍵/);
    expect(bad((d) => delete d['heavy_from'])).toThrow(/V-G1: damage\.heavy_from が無い/);
    expect(bad((d) => delete d['allies'])).toThrow(/V-G1: damage\.allies が無い/);
    expect(bad((d) => (side(d, 'enemy')['turn'] = 1))).toThrow(/V-G1: damage\.enemy\.turn は知らない鍵/);
    expect(bad((d) => delete side(d, 'allies')['medium_gun_rate'])).toThrow(/V-G1: damage\.allies\.medium_gun_rate が無い/);
    expect(bad((d) => (d['source'] = 'historical'))).toThrow(/damage\.source は design/);
    for (const k of ['enemy', 'allies'] as const) {
      for (const [m, h] of [['medium_speed', 'heavy_speed'], ['medium_gun_rate', 'heavy_gun_rate']] as const) {
        // 0 は置けない（艦が止まる・砲の時計が進まない）
        expect(bad((d) => (side(d, k)[h] = 0)), `${k}.${h} 0`).toThrow(new RegExp(`V-G1: damage\\.${k} は 0 < ${h} ≤ ${m} ≤ 1`));
        expect(bad((d) => Object.assign(side(d, k), { [m]: 0, [h]: 0 })), `${k}.${m} 0`).toThrow(/V-G1/);
        expect(bad((d) => (side(d, k)[m] = 1.01)), `${k}.${m} 1.01`).toThrow(new RegExp(`V-G1: damage\\.${k}\\.${m}（1\\.01）`));
        expect(bad((d) => (side(d, k)[h] = -0.1)), `${k}.${h} 負`).toThrow(/V-G1/);
        expect(bad((d) => Object.assign(side(d, k), { [m]: 0.7, [h]: 0.71 })), `${k}: 大破 > 中破`).toThrow(new RegExp(`0 < ${h} ≤ ${m} ≤ 1`));
        expect(bad((d) => (side(d, k)[m] = '0.8')), `${k}.${m} 文字`).toThrow(/V-G1/);
        // 大破 = 中破・1 はよい
        expect(bad((d) => Object.assign(side(d, k), { [m]: 0.9, [h]: 0.9 }))).not.toThrow();
      }
    }
    expect(bad((d) => (d['medium_from'] = 0))).toThrow(/V-G1: damage は 0 < medium_from < heavy_from < 1/);
    expect(bad((d) => (d['heavy_from'] = 1))).toThrow(/0 < medium_from < heavy_from < 1/);
    expect(bad((d) => Object.assign(d, { medium_from: 0.75, heavy_from: 0.5 }))).toThrow(/0 < medium_from < heavy_from < 1/);
    expect(bad((d) => Object.assign(d, { medium_from: 0.6, heavy_from: 0.6 }))).toThrow(/0 < medium_from < heavy_from < 1/);
  });
});

describe('Boot の検査 V-G11（config/raid-damage-data）', () => {
  it('今の data・設計の値の写し・8 つとも 1 の写しは通る', () => {
    expect(() => validateRaid(gameData)).not.toThrow();
    expect(() => validateRaid(DATA_ON)).not.toThrow();
    expect(() => validateRaid(DATA_OFF)).not.toThrow();
  });
  it('(a) 境が絵の境（中破 1/2・大破 3/4）と違えば止まる', () => {
    expect([SHIP_DAMAGE_MEDIUM_FROM, SHIP_DAMAGE_HEAVY_FROM]).toEqual([RAID_RULES.damage.mediumFrom, RAID_RULES.damage.heavyFrom]);
    expect(bad((d) => (d['medium_from'] = 0.4))).toThrow(/V-G11: damage\.medium_from（0\.4）は絵の中破の境（0\.5）と同じ値/);
    expect(bad((d) => (d['heavy_from'] = 0.8))).toThrow(/V-G11: damage\.heavy_from（0\.8）は絵の大破の境（0\.75）と同じ値/);
  });
  it('(b) 大破の護衛が艦隊に付いて行けなければ止まる: 敵の大破の速力 0.6 は 11 面の扶桑型（24.7 kt）が 16 kt に届かない・0.65 は届く', () => {
    const at = (v: number): (() => unknown) => bad((d) => (d['enemy'] = { ...DESIGN_SIDE, heavy_speed: v }));
    expect(at(0.6)).toThrow(/V-G11: 11 面の護衛 ijn_battleship_fuso（最大 24\.7 kt）は大破（× damage\.enemy\.heavy_speed 0\.6）で艦隊の 16 kt に付いて行けない/);
    expect(at(0.65)).not.toThrow();
    // 手作りの面も見る: 9 面（16 kt）の金剛型 30 kt は 0.53 では届かない（11 面の前に 9 面で止まる）
    expect(at(0.53)).toThrow(/V-G11: 9 面の護衛 ijn_battleship_kongo/);
  });
  it('(c) 大破の味方の艦が一番速い手作りの面の艦隊（8 面 18 kt）に付いて行けなければ止まる: 味方の大破の速力 0.6 は戦艦（28 kt）が届かない・0.65 は届く', () => {
    const fastest = Math.max(...RAID_RULES.stages.map((sg) => sg.fleetSpeedKt));
    expect(fastest).toBe(18);
    const at = (v: number): (() => unknown) => bad((d) => (d['allies'] = { ...DESIGN_SIDE, heavy_speed: v }));
    expect(at(0.6)).toThrow(/V-G11: 味方の艦 us_battleship_\w+（最大 28 kt）は大破（× damage\.allies\.heavy_speed 0\.6）で手作りの面の一番速い艦隊の 18 kt に付いて行けない/);
    expect(at(0.65)).not.toThrow();
    // 水上機母艦（20 kt）は見ない＝0.65 × 20 = 13 kt でも通る（着いていく間は遅くしない）
    expect(RULES_ON.allies.refits.av.enemyId).toMatch(/tender/);
  });
  it('(d) 大破の護衛が位置の遊びの内に落ち着けなければ止まる: 一番速い 8 面（18 kt）の落ち着く遅れ 約 100 m は遊び 120 m の内・遊びを 90 m に狭めるか戻る強さを 0.04 に弱めると 8 面で止まる', () => {
    const en = RAID_RULES.enemy;
    const lag = (kt: number): number => (((kt * 1852) / 3600) * (1 / RAID_RULES.damage.enemy.speed[RAID_DAMAGE_HEAVY]! - 1)) / en.stationGainPerS;
    expect(Math.round(lag(18))).toBe(100);
    expect(lag(18)).toBeLessThanOrEqual(en.stationSlackM);
    const enemyWith = (k: string, v: number): (() => unknown) => () => validateRaid(raidDataWith((raid) => ((raid['enemy'] as Rec)[k] = v)));
    expect(enemyWith('station_slack_m', 90)).toThrow(/V-G11: 8 面: 大破の護衛が位置の遊びの内に落ち着けない（落ち着く遅れ 100 m ＝ 艦隊の 18 kt × \(1 ÷ damage\.enemy\.heavy_speed 0\.65 − 1\) ÷ enemy\.station_gain_per_s 0\.05 が enemy\.station_slack_m 90 m を超える）/);
    expect(enemyWith('station_slack_m', 100)).not.toThrow();
    expect(enemyWith('station_gain_per_s', 0.04)).toThrow(/V-G11: 8 面: 大破の護衛が位置の遊びの内に落ち着けない（落ち着く遅れ 125 m/);
    // 倍率が 1（効きを切った写し）なら遅れは 0＝遊びが狭くても通る
    expect(() => validateRaid(raidDataWith((raid) => { raidDamageOff(raid); (raid['enemy'] as Rec)['station_slack_m'] = 5; }))).not.toThrow();
    // 11 面からの尾（艦隊の上限 16 kt＝遅れ 約 89 m）も見る: 手作りの面をみな 14 kt 以下（遅れ 約 78 m）にして遊びを 85 m にした写しは「11 面+」（11 面からの尾）で止まる
    const tail = (slack: number): (() => unknown) => () =>
      validateRaid(raidDataWith((raid) => {
        (raid['enemy'] as Rec)['station_slack_m'] = slack;
        for (const sg of raid['stages'] as Rec[]) if ((sg['fleet_speed_kt'] as number) > 14) sg['fleet_speed_kt'] = 14;
      }));
    expect(RAID_RULES.endless.fleetSpeedMaxKt).toBe(16);
    expect(tail(85)).toThrow(/V-G11: 11 面\+: 大破の護衛が位置の遊びの内に落ち着けない（落ち着く遅れ 89 m ＝ 艦隊の 16 kt/);
    expect(tail(90)).not.toThrow();
  });
});

describe('段は絵と同じ割合（core/raid-damage の raidDamageLevel）', () => {
  const D = RULES_ON.damage;
  it('格子: 段 1 ⇔ 絵の中破・段 2 ⇔ 絵の大破・ほか（傷みなし・小破）は段 0', () => {
    let n = 0;
    const seen = new Set<number>();
    for (const sink of [1, 2, 3, 4, 5, 6, 7, 10, 12, 13, 24, 36]) {
      for (let hits = 0; hits <= sink; hits++) {
        for (const max of [300, 450, 1050, 1800]) {
          for (let i = 0; i <= 40; i++) {
            const hp = (max * (40 - i)) / 40;
            const stage = shipDamageStage(hits, sink, lostShare(hp, max));
            const want = stage === SHIP_DAMAGE_HEAVY ? RAID_DAMAGE_HEAVY : stage === SHIP_DAMAGE_MEDIUM ? RAID_DAMAGE_MEDIUM : RAID_DAMAGE_NONE;
            const got = raidDamageLevel(D, hits, sink, hp, max);
            if (got !== want) throw new Error(`hits ${hits}/${sink}・hp ${hp}/${max}: 段 ${got}（絵 ${stage}）`);
            seen.add(got);
            n++;
          }
        }
      }
    }
    expect(n).toBeGreaterThan(20000);
    expect([...seen].sort()).toEqual([RAID_DAMAGE_NONE, RAID_DAMAGE_MEDIUM, RAID_DAMAGE_HEAVY]);
    // 端: 満ちた値が 0 の艦は船体では進まない・負の hp は大破
    expect(raidDamageLevel(D, 0, 2, 0, 0)).toBe(RAID_DAMAGE_NONE);
    expect(raidDamageLevel(D, 0, 2, -5, 300)).toBe(RAID_DAMAGE_HEAVY);
  });
  it('敵の艦: 旗艦は沈む本数の半分で中破・3/4 で大破（1 本足りなければ前の段）・2 本で沈む護衛の駆逐艦は 1 本で中破・船体の半分でも中破', () => {
    const w = damageWorld(1, true, 1, [RAID_TIER_DD], 1);
    const f = w.ships[RAID_FLAGSHIP]!;
    const n = f.kit.hitsToSink;
    expect(n).toBeGreaterThanOrEqual(8);
    const level = (hits: number): number => {
      f.hitsTaken = hits;
      return raidShipDamageLevel(D, f);
    };
    expect([level(0), level(hitsFor(n, 0.5) - 1), level(hitsFor(n, 0.5)), level(hitsFor(n, 0.75) - 1), level(hitsFor(n, 0.75)), level(n - 1)]).toEqual([0, 0, 1, 1, 2, 2]);
    // 12 本で沈む艦の名指しの例（面の本数に依らない）: 5 本は段 0・6 本で中破・8 本は中破・9 本で大破
    expect([5, 6, 8, 9].map((h) => raidDamageLevel(D, h, 12, 1, 1))).toEqual([0, 1, 1, 2]);
    const e = w.ships.find((s) => s.index !== RAID_FLAGSHIP && s.kit.hitsToSink === 2)!;
    expect(raidShipDamageLevel(D, e)).toBe(RAID_DAMAGE_NONE);
    e.hitsTaken = 1;
    expect(raidShipDamageLevel(D, e)).toBe(RAID_DAMAGE_MEDIUM);
    e.hitsTaken = 0;
    e.hullHp = e.kit.hullHp * 0.51;
    expect(raidShipDamageLevel(D, e)).toBe(RAID_DAMAGE_NONE);
    e.hullHp = e.kit.hullHp * 0.5;
    expect(raidShipDamageLevel(D, e)).toBe(RAID_DAMAGE_MEDIUM);
    e.hullHp = e.kit.hullHp * 0.25;
    expect(raidShipDamageLevel(D, e)).toBe(RAID_DAMAGE_HEAVY);
  });
  it('味方の艦: 主砲のほかの砲が削れる下限（船体の 6 割＝4 割を失う）は段 0・九三式 1 本の軽巡（2 本で沈む）は中破・2 本の戦艦（3 本で沈む）は中破・船体の 1/4 は大破', () => {
    const w = damageWorld(1, true, 1, [RAID_TIER_DD, RAID_TIER_CL, RAID_TIER_CA, RAID_TIER_BB], 1);
    const tiers = w.setup.allyTiers;
    const of = (tier: number): (typeof w.allies)[number] => w.allies.find((a) => a.tier === tier)!;
    const level = (a: (typeof w.allies)[number]): number => raidAllyDamageLevel(D, a, tiers[a.tier]!.torpedoHitsToSink);
    const floor = w.setup.rules.enemy.shipFire.allyFloorRatio;
    expect(floor).toBeGreaterThan(0.5);
    for (const a of w.allies) {
      expect(level(a)).toBe(RAID_DAMAGE_NONE);
      a.hp = a.maxHp * floor;
      expect(level(a), `段 ${a.tier} の下限`).toBe(RAID_DAMAGE_NONE);
      a.hp = a.maxHp * 0.5;
      expect(level(a)).toBe(RAID_DAMAGE_MEDIUM);
      a.hp = a.maxHp * 0.25;
      expect(level(a)).toBe(RAID_DAMAGE_HEAVY);
      a.hp = a.maxHp;
    }
    const cl = of(RAID_TIER_CL);
    const bb = of(RAID_TIER_BB);
    expect([tiers[RAID_TIER_CL]!.torpedoHitsToSink, tiers[RAID_TIER_BB]!.torpedoHitsToSink]).toEqual([2, 3]);
    cl.torpedoHitsTaken = 1;
    expect(level(cl)).toBe(RAID_DAMAGE_MEDIUM);
    bb.torpedoHitsTaken = 1;
    expect(level(bb)).toBe(RAID_DAMAGE_NONE);
    bb.torpedoHitsTaken = 2;
    expect(level(bb)).toBe(RAID_DAMAGE_MEDIUM);
  });
});

describe('source の pin', () => {
  const read = (p: string): string => readFileSync(p, 'utf8');
  const code = (p: string): string => read(p).split('\n').filter((l) => !l.trimStart().startsWith('//') && !l.trimStart().startsWith('*') && !l.trimStart().startsWith('/*')).join('\n');
  it('core/raid-damage: 乱数なし・Phaser なし・段の関数は確保しない（配列・object・new・map/filter なし）・300 行以下', () => {
    const src = code('src/core/raid-damage.ts');
    expect(src).not.toMatch(/Math\.random|SeededRng|rng\b|from 'phaser'|import Phaser/);
    expect(src).toMatch(/import type \{ RaidAlly, RaidShip \} from '\.\/raid-types'/);
    const at = src.indexOf('export function raidDamageLevel');
    expect(at).toBeGreaterThan(0);
    const levels = src.slice(at);
    expect(levels).toMatch(/export function raidShipDamageLevel/);
    expect(levels).toMatch(/export function raidAllyDamageLevel/);
    expect(levels).not.toMatch(/\bnew\b|\[|=>|\.map\(|\.filter\(|\{\s*\w+\s*:/);
    for (const p of ['src/core/raid-damage.ts', 'src/config/raid-damage-data.ts', 'src/core/raid-enemy.ts', 'src/core/raid-ally.ts', 'src/config/raid-data.ts']) expect(read(p).split('\n').length, p).toBeLessThanOrEqual(301);
  });
  it('core/raid-enemy: 命じた速さに掛けるだけで aiState に書き戻さない・砲の 3 つの組は砲の時計・探照灯・魚雷への射撃・雷撃は本当の実秒', () => {
    const src = code('src/core/raid-enemy.ts');
    expect(src).toContain('steerShip(s.state, s.aiState.desiredHeadingDeg, s.aiState.desiredSpeedMps * dm.enemy.speed[dk]!, turnRateFor(s.aiState.mode, s.ai), s.ai.accelMps2, dt);');
    expect(src).toContain('s.ai, su.bounds, realDt, w.rng.lookout);');
    expect(src).not.toMatch(/desiredSpeedMps\s*\*=/);
    expect(src.match(/updateGuns\([^\n]*\bgunDt, dt, s\.events\)/g)?.length).toBe(2);
    expect(src).not.toMatch(/updateGuns\([^\n]*\brealDt, dt/);
    expect(src).toContain('stepRaidShipGroups(w, s, dt, realDt * dm.enemy.gunRate[raidShipDamageLevel(dm, s)]!)');
    expect(src).toMatch(/stepTorpedoDefenseShip\([^\n]*w\.torpedoes, realDt, w\.rng\.defense/);
    expect(src.match(/updateIllumination\(g, s\.state, (far|tgt), (false|true), gp, realDt/g)?.length).toBe(2);
    expect(src).toContain('g.light.onDelayLeftS = Math.max(delayLeftS - realDt, 0)');
    expect(src).toContain('raidEnemyTorpedoAttack(w, s, realDt)');
    expect(src).toContain('lookAndChoose(w, s, realDt)');
  });
  it('core/raid-ally: 着いていく水上機母艦の戻りの後で段を決める・走る速さと砲の時計に掛ける・斉射の間隔と縁の余白は掛けない', () => {
    const src = code('src/core/raid-ally.ts');
    const tender = src.indexOf('stepRaidTender(w, a, index, tr, dt);');
    const level = src.indexOf('raidAllyDamageLevel(dm, a, tr.torpedoHitsToSink)');
    expect(tender).toBeGreaterThan(0);
    expect(level).toBeGreaterThan(tender);
    expect(src.slice(tender, level)).toMatch(/return;\n\s*\}/);
    // v0.13.9: 倍率は段の表（setup.allyTiers の damageSpeed・damageGunRate）から＝応急電源を買っていなければ damage.allies そのもの（同じ物。tests/raid-fittings-store）
    expect(src).toContain('steerShip(a.state, heading, kit.ai.maxSpeedMps * tr.damageSpeed[dk]!, kit.ai.turnRateDegS, kit.ai.accelMps2, dt)');
    expect(src).toContain('const gunDt = realDt * tr.damageGunRate[dk]!;');
    expect(src.match(/updateGuns\([^\n]*\bgunDt, dt, a\.events\)/g)?.length).toBe(2);
    expect(src).not.toMatch(/updateGuns\([^\n]*\brealDt, dt/);
    expect(src).toContain('a.salvoTimerS -= realDt;');
    expect(src).toContain('raidEdgeMargin(kit.boundsMarginM, tr.edgeMarginM, kit.ai.maxSpeedMps, kit.ai.turnRateDegS)');
  });
  it('世界の型と凍結の core は触らない: RaidShipKit・RaidShip・RaidAlly に傷みの欄は無い・core/gunnery と core/ship-ai は raid-damage を読まない', () => {
    expect(read('src/core/raid-types.ts')).not.toMatch(/raid-damage|damageLevel/);
    for (const p of ['src/core/gunnery.ts', 'src/core/ship-ai.ts', 'src/core/raid-tender.ts', 'src/core/raid-world.ts']) expect(read(p), p).not.toMatch(/raid-damage/);
  });
});
