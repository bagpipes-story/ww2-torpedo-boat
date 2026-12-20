// 殴り込みモード（v0.10.3 IP3）: 味方の駆逐艦は敵の主砲 2〜3 発で沈む（主砲のほかの砲は船体の半分より下へ削れない＝core/raid-enemy・config/raid-data の V-G8）と、
// 味方の駆逐艦の砲は護衛の駆逐艦だけを撃つ（旗艦は撃たない＝core/raid-ally・raid.json の allies.gun_target_ids）。
// ユーザーの要望（2026-12-08）「味方の駆逐艦が敵の主砲1発で沈むのが理不尽なので2,3発で沈むようにしてください。また味方駆逐艦は雷撃後は主砲で攻撃しますが、
// 主砲での攻撃対象は敵駆逐艦（旗艦以外）としてください」
import { describe, expect, it } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { validateRaid, validateRaidAllyHits } from '../src/config/raid-data';
import { raidSimData, raidSortieData } from '../src/config/raid-loadout';
import { stepRaidAllies } from '../src/core/raid-ally';
import { RAID_END_NONE, RAID_FLAGSHIP, type RaidFx, type RaidSetup, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_RULES, raidDataWith, raidSetup } from './raid-kit';

type Rec = Record<string, unknown>;
const shipFire = (d: Rec): Rec => (d['enemy'] as Rec)['ship_fire'] as Rec;
const allies = (d: Rec): Rec => d['allies'] as Rec;

/** enemies.json の最上の主砲の命中を dmg にした写し */
function withMogamiDamage(dmg: number): GameData {
  const enemies = gameData.enemies.enemies.map((e) => (e.id === 'ijn_cruiser_mogami' ? ({ ...e, ship_guns: (e as unknown as { ship_guns: Rec[] }).ship_guns.map((g) => ({ ...g, damage: dmg })) } as unknown as typeof e) : e));
  return { ...gameData, enemies: { ...gameData.enemies, enemies } } as GameData;
}

/** 1 隊＋駆逐艦 1 隻の世界（砲の着弾を直に起こす・味方の駆逐艦だけを進める） */
function allyWorld(setup: RaidSetup): RaidWorld {
  const w = createRaidWorld(setup, raidForceOf(1, 1, 'assault'), 1);
  // v0.13.1 IP4-4（ユーザーの決め: 開戦 6 秒は艦が撃たない）: 場面は開戦の enemy.open_fire_s 秒の後（その前は味方の艦も撃たない＝tests/raid-open-fire）
  w.nowS = setup.rules.enemy.openFireS;
  return w;
}

/** 艦 ship の組（0 light・1 priority・2 main）の当たりを味方の駆逐艦 0 番艦へ最多 n 発。沈んだ発（1〜）か、沈まなければ 0 */
function hitAlly(w: RaidWorld, ship: number, group: 0 | 1 | 2, n: number): number {
  const s = w.ships[ship]!;
  const a = w.allies[0]!;
  for (let k = 1; k <= n; k++) {
    if (group === 0) {
      s.target = a.unit;
      s.events.onImpact(0, a.state.x, a.state.y, true);
    } else {
      const gr = group === 1 ? s.priority! : s.main!;
      gr.target = a.unit;
      gr.events.onImpact(0, a.state.x, a.state.y, true);
    }
    if (!a.afloat) return k;
  }
  return 0;
}

const quietFx = (over: Partial<RaidFx> = {}): RaidFx => ({
  onShellFire: () => {}, onShellImpact: () => {}, onTorpedoHit: () => {}, onShipSinking: () => {}, onUnitSunk: () => {}, onTorpedoLaunch: () => {}, onTorpedoShotDown: () => {},
  onGroupFire: () => {}, onGroupImpact: () => {}, onEnemyTorpedoLaunch: () => {}, onAllyTorpedoed: () => {}, ...over,
});

describe('data（raid.json・enemies.json）', () => {
  it('主砲のほかの砲の下限は船体の 6 割・主砲で沈むのは 2〜3 発・味方の砲が撃つのは護衛の駆逐艦（面の設定は旗艦が偽・護衛がみな真）', () => {
    expect(RAID_RULES.enemy.shipFire.allyFloorRatio).toBe(0.6);
    expect(RAID_RULES.enemy.shipFire.allyMainHits).toEqual([2, 3]);
    expect(RAID_RULES.allies.gunTargetIds).toEqual(['ijn_destroyer']);
    // v0.10.4 S0: 6 面から護衛に戦艦・重巡・軽巡がいる＝撃つのは護衛の駆逐艦だけ（1〜5 面の護衛はみな駆逐艦）
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      const sg = raidSetup(n).stage;
      expect(sg.allyGunTargets.length).toBe(sg.kits.length);
      expect(sg.allyGunTargets[RAID_FLAGSHIP]).toBe(false);
      expect(sg.allyGunTargets.slice(1)).toEqual(sg.kits.slice(1).map((k) => k.enemyId === 'ijn_destroyer'));
      if (n <= 5) expect(sg.allyGunTargets.slice(1).every((x) => x)).toBe(true);
    }
    // 最上の 20.3 cm は 100（80 では満ちた船体 300 から 4 発）・扶桑型の 35.6 cm は 120 のまま
    expect(raidSetup(3).stage.kits[0]!.mainGunnery!.guns.map((g) => [g.id, g.damage])).toEqual([['main_203mm', 100]]);
    expect(raidSetup(1).stage.kits[0]!.mainGunnery!.guns.map((g) => [g.id, g.damage])).toEqual([['main_356mm', 120]]);
  });
});

describe('V-G8（config/raid-data の validateRaidAllyHits）', () => {
  it('base の data は通る（35.6 cm 120・20.3 cm 100 は、船体 300 の下限 180 から 2 発・満ちた船体から 3 発）', () => {
    expect(() => validateRaidAllyHits(gameData)).not.toThrow();
  });

  it('下限から 1 発で沈む主砲・満ちた船体から最多の発を超える主砲は止まる', () => {
    expect(() => validateRaidAllyHits(raidDataWith((d) => (shipFire(d)['ally_floor_ratio'] = 0.3)))).toThrow(/V-G8.*main_356mm.*1〜3 発/);
    expect(() => validateRaidAllyHits(raidDataWith((d) => (shipFire(d)['ally_main_hits'] = [2, 2])))).toThrow(/V-G8.*main_356mm/);
    expect(() => validateRaidAllyHits(withMogamiDamage(80))).toThrow(/V-G8.*main_203mm.*3〜4 発/);
  });

  it('補強「応急修理」の写し（船体 450）は V-G8 の外＝買い足しで強くなる側（出撃の写しの検査 validateRaid は通る）', () => {
    const d = raidSortieData(gameData, [], ['raid_dd_repair']);
    expect(() => validateRaid(d)).not.toThrow();
    expect(() => validateRaidAllyHits(d)).toThrow(/V-G8.*船体 450/);
  });

  it('形: ally_main_hits は [最少, 最多] の整数・ally_floor_ratio は 0〜1・gun_target_ids は面の護衛（旗艦の id・面に無い id・無い鍵は止まる）', () => {
    expect(() => validateRaid(raidDataWith((d) => (shipFire(d)['ally_main_hits'] = [3, 2])))).toThrow(/V-G1.*ally_main_hits/);
    expect(() => validateRaid(raidDataWith((d) => (shipFire(d)['ally_main_hits'] = [0, 3])))).toThrow(/V-G1.*ally_main_hits/);
    expect(() => validateRaid(raidDataWith((d) => (shipFire(d)['ally_floor_ratio'] = 1.5)))).toThrow(/V-G1.*ally_floor_ratio/);
    expect(() => validateRaid(raidDataWith((d) => (allies(d)['gun_target_ids'] = ['ijn_destroyer', 'ijn_battleship_fuso'])))).toThrow(/V-G2.*gun_target_ids.*旗艦/);
    expect(() => validateRaid(raidDataWith((d) => (allies(d)['gun_target_ids'] = ['ijn_light_cruiser'])))).toThrow(/V-G2.*gun_target_ids.*面の艦に無い/);
    expect(() => validateRaid(raidDataWith((d) => delete allies(d)['gun_target_ids']))).toThrow(/V-G1.*gun_target_ids/);
  });
});

describe('味方の駆逐艦は敵の主砲 2〜3 発で沈む（core/raid-enemy）', () => {
  it('副砲・護衛の主砲・高角砲の命中は船体の 6 割（180）より下へ削れない（何発でも沈まない）', () => {
    const w = allyWorld(raidSetup(1));
    const a = w.allies[0]!;
    expect(hitAlly(w, RAID_FLAGSHIP, 1, 2)).toBe(0); // 扶桑型の 15.2 cm（40）× 2
    expect(a.hp).toBe(220);
    expect(hitAlly(w, RAID_FLAGSHIP, 1, 100)).toBe(0);
    expect(hitAlly(w, 1, 1, 100)).toBe(0); // 護衛の 12.7 cm
    expect(hitAlly(w, RAID_FLAGSHIP, 0, 100)).toBe(0); // 高角砲と 25 mm（light の組）
    expect([a.hp, a.afloat]).toEqual([180, true]);
  });

  it('35.6 cm（120）: 満ちた船体から 3 発目・下限まで削れた船体から 2 発目で沈む（1 発では沈まない）', () => {
    expect(hitAlly(allyWorld(raidSetup(1)), RAID_FLAGSHIP, 2, 10)).toBe(3);
    const w = allyWorld(raidSetup(1));
    hitAlly(w, RAID_FLAGSHIP, 1, 100);
    expect(hitAlly(w, RAID_FLAGSHIP, 2, 10)).toBe(2);
  });

  it('主砲の後の下限より下は、ほかの砲では何も引かない（残りを削るのは主砲だけ）', () => {
    const w = allyWorld(raidSetup(1));
    const a = w.allies[0]!;
    hitAlly(w, RAID_FLAGSHIP, 2, 2); // 300 → 60
    expect(a.hp).toBe(60);
    hitAlly(w, RAID_FLAGSHIP, 1, 50);
    hitAlly(w, 1, 1, 50);
    expect([a.hp, a.afloat]).toEqual([60, true]);
    expect(hitAlly(w, RAID_FLAGSHIP, 2, 1)).toBe(1);
  });

  it('20.3 cm（最上・100）: 満ちた船体から 3 発目・下限から 2 発目', () => {
    expect(hitAlly(allyWorld(raidSetup(3)), RAID_FLAGSHIP, 2, 10)).toBe(3);
    const w = allyWorld(raidSetup(3));
    hitAlly(w, 1, 1, 100);
    expect(w.allies[0]!.hp).toBe(180);
    expect(hitAlly(w, RAID_FLAGSHIP, 2, 10)).toBe(2);
  });

  it('補強「応急修理」（船体 450・下限 270）: 35.6 cm で満ちた船体から 4 発目・下限から 3 発目（補強の無い船体より 1 発多い）', () => {
    const su = buildRaidSetup(raidSortieData(gameData, [], ['raid_dd_repair']), 1);
    expect(hitAlly(allyWorld(su), RAID_FLAGSHIP, 2, 10)).toBe(4);
    const w = allyWorld(su);
    hitAlly(w, RAID_FLAGSHIP, 1, 100);
    expect(w.allies[0]!.hp).toBe(270);
    expect(hitAlly(w, RAID_FLAGSHIP, 2, 10)).toBe(3);
  });

  it('本物の夜（1 面・4 隊＋駆逐艦 2・自動・帯の装備）: 主砲の当たっていない駆逐艦は下限より下にならない・魚雷の無いまま沈んだ駆逐艦は主砲 2〜3 発目で沈んだ', () => {
    const su = buildRaidSetup(raidSimData(gameData), 1);
    const floor = su.ally.hullHp * su.rules.enemy.shipFire.allyFloorRatio;
    let gunSunk = 0;
    for (let seed = 1; seed <= 8; seed++) {
      let w: RaidWorld | null = null;
      const mainHits = [0, 0];
      const fx = quietFx({
        onGroupImpact: (ship: number, group: number, _gun: number, _x: number, _y: number, hit: boolean) => {
          const ww = w!;
          const t = ww.ships[ship]!.main?.target ?? -1;
          if (group !== 2 || !hit || t < ww.boats.length) return;
          const a = ww.allies[t - ww.boats.length]!;
          if (a.afloat && !a.gone) mainHits[t - ww.boats.length]!++;
        },
      });
      w = createRaidWorld(su, raidForceOf(4, 2, 'auto'), seed, fx);
      while (stepRaidWorld(w) === RAID_END_NONE) {
        for (let i = 0; i < w.allies.length; i++) {
          const a = w.allies[i]!;
          if (a.afloat && mainHits[i] === 0) expect(a.hp).toBeGreaterThanOrEqual(floor);
        }
      }
      for (let i = 0; i < w.allies.length; i++) {
        const a = w.allies[i]!;
        if (a.afloat || a.torpedoHitsTaken > 0) continue;
        gunSunk++;
        expect(mainHits[i]).toBeGreaterThanOrEqual(2);
        expect(mainHits[i]).toBeLessThanOrEqual(3);
      }
    }
    expect(gunSunk).toBeGreaterThan(0);
  }, 120_000);
});

describe('味方の駆逐艦の砲は護衛の駆逐艦だけを撃つ（core/raid-ally）', () => {
  /** 味方の駆逐艦だけを 1 ステップ */
  const stepAlly1 = (w: RaidWorld): void => stepRaidAllies(w, w.setup.stepS * w.setup.timeScale, w.setup.stepS);

  it('旗艦が sight_m の内で探照灯を点けていても撃たない・護衛が sight_m の内に来れば撃つ', () => {
    const w = allyWorld(raidSetup(1));
    const a = w.allies[0]!;
    const f = w.ships[RAID_FLAGSHIP]!;
    for (let i = 1; i < w.ships.length; i++) {
      w.ships[i]!.state.x = f.state.x;
      w.ships[i]!.state.y = f.state.y - 8000; // 護衛は gun_range_m の外
    }
    a.state.x = f.state.x + 1000; // 旗艦から 1,000 m（sight_m 2,000 の内）
    a.state.y = f.state.y;
    f.gunnery.light.on = true;
    stepAlly1(w);
    expect(a.target).toBe(-1);
    const e = w.ships[2]!.state;
    e.x = a.state.x;
    e.y = a.state.y + 1500;
    stepAlly1(w);
    expect(a.target).toBe(2);
  });

  it('本物の夜（1 面と 3 面・4 隊＋駆逐艦 2・自動）: 旗艦を目標にせず船体の HP も減らない・護衛には当たる', () => {
    let escortHit = 0;
    for (const n of [1, 3]) {
      const su = buildRaidSetup(raidSimData(gameData), n);
      for (const seed of [1, 2, 3]) {
        const w = createRaidWorld(su, raidForceOf(4, 2, 'auto'), seed);
        while (stepRaidWorld(w) === RAID_END_NONE) for (const a of w.allies) expect(a.target).not.toBe(RAID_FLAGSHIP);
        const flag = w.ships[RAID_FLAGSHIP]!;
        expect(flag.hullHp).toBe(flag.kit.hullHp);
        for (let i = 1; i < w.ships.length; i++) if (w.ships[i]!.hullHp < w.ships[i]!.kit.hullHp) escortHit++;
      }
    }
    expect(escortHit).toBeGreaterThan(0);
  }, 120_000);
});
