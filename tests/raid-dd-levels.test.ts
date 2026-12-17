// v0.13.0 IP2: 駆逐艦の応急修理 Lv1〜5 の説明の数（日本語の desc_ja と英語の表）が data から計算した数と同じか。
// 船体は hull_hp × factor（四捨五入。config/raid-loadout の applyRaidUpgrades）・戦艦の主砲（扶桑型の 35.6 cm・1 門の命中）で沈むまでの発は
// 最少＝主砲のほかの砲で下限（船体 × enemy.ship_fire.ally_floor_ratio）まで削れた船体から・最多＝満ちた船体から（config/raid-data の V-G8 と同じ数え方）。
// ユーザーの言葉（2026-12-17）「駆逐艦の応急修理は450, 600, 750, 900 and 1,050.という意味です」＝1 段ごとに元の船体の 0.5 倍を足す。
import { describe, expect, it } from 'vitest';
import { gameData, getEnemyShipGuns } from '../src/config/game-data';
import { getRaidRules, raidHullHp } from '../src/config/raid-data';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidUpgradeChains } from '../src/core/raid-allies';
import { RAID_ALLY_EN } from '../src/i18n/en/store';
import { formatPoints } from '../src/ui/store-texts';

const rules = getRaidRules(gameData);
const BASE = raidHullHp(gameData, rules.allies.enemyId);
const FLOOR = rules.enemy.shipFire.allyFloorRatio;
const MAIN = getEnemyShipGuns(gameData, 'ijn_battleship_fuso')[0]!.damage;
const allies = getRaidAllyCatalogue(gameData).allies;
const repairs = raidUpgradeChains(allies).find((c) => c[0]!.effect!.kind === 'ally_hull_factor')!;
const hullOf = (id: string): number => raidHullHp(applyRaidUpgrades(gameData, [id]), rules.allies.enemyId);
const hits = (hull: number): [number, number] => [Math.ceil((hull * FLOOR) / MAIN), Math.ceil(hull / MAIN)];

describe('駆逐艦の応急修理 Lv1〜5（v0.13.0 IP1・IP2）', () => {
  it('船体は 300 から 1 段ごとに 150（元の 0.5 倍）ずつ: 450・600・750・900・1,050（上限 Lv5）', () => {
    expect([BASE, FLOOR, MAIN]).toEqual([300, 0.6, 120]);
    expect(repairs.map((a) => a.id)).toEqual(['raid_dd_repair', 'raid_dd_repair_2', 'raid_dd_repair_3', 'raid_dd_repair_4', 'raid_dd_repair_5']);
    expect(repairs.map((a) => hullOf(a.id))).toEqual([450, 600, 750, 900, 1050]);
    expect(repairs.map((a) => a.price)).toEqual([10000, 13000, 16000, 19000, 22000]);
  });

  it('説明の数は data から計算した船体と主砲の発（日本語と英語）', () => {
    let prevHull = BASE;
    let prevHits = hits(BASE);
    repairs.forEach((a, k) => {
      const hull = hullOf(a.id);
      const h = hits(hull);
      const en = RAID_ALLY_EN[a.id]!.desc;
      expect(a.descJa, a.id).toContain(`${formatPoints(prevHull)} → ${formatPoints(hull)}`);
      expect(a.descJa, a.id).toContain(`戦艦の主砲 ${prevHits[0]}〜${prevHits[1]} 発 → ${h[0]}〜${h[1]} 発`);
      expect(en, a.id).toContain(`${formatPoints(prevHull)} → ${formatPoints(hull)}`);
      expect(en, a.id).toContain(`${prevHits[0]}-${prevHits[1]} → ${h[0]}-${h[1]}`);
      if (k > 0) {
        expect(a.descJa, a.id).toContain(`元の ${String(a.effect!.kind === 'ally_hull_factor' ? a.effect!.factor : 0)} 倍`);
        expect(en, a.id).toContain(`×${String(a.effect!.kind === 'ally_hull_factor' ? a.effect!.factor : 0)} of stock (Lv${k} `);
      }
      prevHull = hull;
      prevHits = h;
    });
    // Lv5 の駆逐艦は戦艦の主砲 6〜9 発で沈む（IP1 の掛け合わせの 12〜19 発から）
    expect(prevHits).toEqual([6, 9]);
  });

  it('駆逐艦 4 番艦（v0.13.0 IP2）: 上限 4・品は 4 つで 3 番艦の後・4 番艦の出発点は 1〜3 番艦と重ならない', () => {
    expect(rules.allies.destroyersMax).toBe(4);
    const dds = allies.filter((a) => a.kind === 'destroyer');
    expect(dds.map((a) => [a.id, a.price, a.requires])).toEqual([
      ['raid_destroyer_1', 12500, null], ['raid_destroyer_2', 15500, 'raid_destroyer_1'], ['raid_destroyer_3', 18500, 'raid_destroyer_2'], ['raid_destroyer_4', 21500, 'raid_destroyer_3'],
    ]);
    const xs = rules.allies.startXM;
    expect(new Set([...xs, ...rules.player.startXM]).size).toBe(xs.length + rules.player.startXM.length);
    expect(RAID_ALLY_EN['raid_destroyer_4']!.name).toBe('Destroyer 4');
  });
});
