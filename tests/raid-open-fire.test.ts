// v0.13.1 IP4-4（ユーザーの問い 2026-12-20「現在開戦とともに砲撃が始まりますが、敵艦隊の出現位置を上にずらすなどして調整できますか？」・答え「推奨の方式でいいけど、開戦7秒は
// 撃たないに変更してください。」の後の「やっぱり開戦6秒は撃たないで進めてください」）: data/raid.json の enemy.open_fire_s（6 秒）までは敵の艦も味方の艦も撃たない
// （探照灯・星弾・砲・雷撃）。艇は撃てる・出現の位置は同じ。0 なら前の夜と 1 ビットも同じ（tests/raid-air-baseline・raid-stage10-baseline が S2・S3 の前の指紋で見る）。
import { describe, expect, it } from 'vitest';
import { validateRaid } from '../src/config/raid-data';
import { RAID_END_NONE, type RaidFx, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { gameData } from '../src/config/game-data';
import { RAID_RULES, raidDataWith } from './raid-kit';

const OPEN = RAID_RULES.enemy.openFireS;

/** 艦の撃った秒の記録（艇の魚雷は unit が艇の数より小さい＝数えない） */
interface Shots { ship: number[]; boatTorpedo: number[]; light: number[] }

function runOpening(stage: number, squads: number, tiers: readonly number[], seed: number, untilS: number): Shots {
  const setup = buildRaidSetup(gameData, stage, RAID_RULES);
  const force = raidForceOf(squads, tiers.length, 'auto', tiers.map((_, i) => i + 1), tiers);
  const out: Shots = { ship: [], boatTorpedo: [], light: [] };
  // 撃った秒はステップの中の w.nowS（core/raid-world が進めた後＝規則が比べる秒）
  let w: RaidWorld | null = null;
  const now = (): number => w!.nowS;
  let boats = 0;
  const fx: RaidFx = {
    onShellFire: () => out.ship.push(now()),
    onShellImpact: () => {},
    onTorpedoHit: () => {},
    onShipSinking: () => {},
    onUnitSunk: () => {},
    onTorpedoLaunch: (u) => (u >= boats ? out.ship : out.boatTorpedo).push(now()),
    onTorpedoShotDown: () => {},
    onGroupFire: () => out.ship.push(now()),
    onGroupImpact: () => {},
    onEnemyTorpedoLaunch: () => out.ship.push(now()),
    onAllyTorpedoed: () => {},
  };
  const world = createRaidWorld(setup, force, seed, fx);
  w = world;
  boats = world.boats.length;
  while (world.nowS < untilS) {
    if (stepRaidWorld(world) !== RAID_END_NONE) break;
    for (const s of world.ships) if (!s.sinking && (s.gunnery.light.on || s.gunnery.illuminated)) out.light.push(world.nowS);
    for (const a of world.allies) if (a.afloat && a.target >= 0) out.light.push(world.nowS);
  }
  return out;
}

describe('殴り込みの開戦（v0.13.1 IP4-4。ユーザーの決め: 開戦 6 秒は艦が撃たない）', () => {
  it('data の enemy.open_fire_s は 6 秒（ユーザーの決め）・負なら検査で止まる', () => {
    expect(OPEN).toBe(6);
    expect(() => validateRaid(raidDataWith((raid) => ((raid['enemy'] as Record<string, unknown>)['open_fire_s'] = -1)))).toThrow(/open_fire_s/);
    expect(validateRaid(raidDataWith((raid) => ((raid['enemy'] as Record<string, unknown>)['open_fire_s'] = 0))).enemy.openFireS).toBe(0);
  });
  it.each([
    [1, 4, [0, 0]],
    [10, 4, [0, 0]],
    [10, 8, [1, 2, 3, 4]],
    [18, 8, [0, 0, 0]],
  ] as const)('%i 面・%i 隊・ドックの段 %j: open_fire_s の前は艦が撃たず照らさず、後には撃つ', (stage, squads, tiers) => {
    for (const seed of [1, 2, 3]) {
      const o = runOpening(stage, squads, tiers, seed, 40);
      expect(o.ship.filter((t) => t < OPEN), `seed ${seed} の撃った秒`).toEqual([]);
      expect(o.light.filter((t) => t < OPEN), `seed ${seed} の照らした秒`).toEqual([]);
      expect(o.ship.length, `seed ${seed}: 40 秒までに艦が撃つ`).toBeGreaterThan(0);
    }
  });
  it('open_fire_s 0 の写しでは、1 面の 4 隊＋駆逐艦 2 の艦が開戦の 6 秒の内に撃つ（前の夜＝この規則が無かった）', () => {
    const data = raidDataWith((raid) => ((raid['enemy'] as Record<string, unknown>)['open_fire_s'] = 0));
    const rules = validateRaid(data);
    const setup = buildRaidSetup(data, 1, rules);
    let shots = 0;
    const fx: RaidFx = {
      onShellFire: () => shots++, onShellImpact: () => {}, onTorpedoHit: () => {}, onShipSinking: () => {}, onUnitSunk: () => {}, onTorpedoLaunch: () => {},
      onTorpedoShotDown: () => {}, onGroupFire: () => shots++, onGroupImpact: () => {}, onEnemyTorpedoLaunch: () => {}, onAllyTorpedoed: () => {},
    };
    const w = createRaidWorld(setup, raidForceOf(4, 2, 'auto'), 1, fx);
    while (w.nowS < OPEN - 1e-9) if (stepRaidWorld(w) !== RAID_END_NONE) break;
    expect(shots).toBeGreaterThan(0);
  });
});
