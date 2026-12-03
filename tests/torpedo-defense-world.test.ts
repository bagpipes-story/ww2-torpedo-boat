// v0.10.0 S0b Part B（ユーザーの決め U-T1。CLAUDE.md §2「殴り込みモード」）: 魚雷への射撃の 13 任務の世界の側 systems/torpedo-defense（史実モードだけ）。
// - 口の数は艦の記録の砲から（輸送船の近くの機銃 close_guns は数えない＝輸送船 0）: 駆逐艦 2・戦艦と重巡 4・駆潜艇 1（us_01・us_02・us_04・us_05・us_06・jp_06 × ノーマル・ハード）。
// - 撃つのは気づいている（艇を見つけているか雷跡に気づいている）出ていない艦だけ。撃てる魚雷は雷跡の見える・走っていて決着していない魚雷（命中・外れ・狙う艦の無い魚雷は撃たない）。
// - 壊した魚雷は active を落として resolved を立てる（記録の口は呼ばない）。数と枠ごとの位置を残す。乱数は seed+59 の 1 系列（同じ seed なら同じ）。Result の鍵は 1 本以上の夜だけ。
// - 配線: world-enemies は史実モード・艦の隊・data・nodefense でない世界だけ作る。destroyer-step は魚雷のプールを進める直前に呼ぶ。setup の鍵 torpedoDefenseOff は ?debug&nodefense の時だけ。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getTransportCloseGuns, withCloseGuns } from '../src/config/transport-mg-data';
import type { GunParams } from '../src/core/gunnery';
import { directSortie } from '../src/core/sortie';
import { createTorpedoState, launchTorpedo, type TorpedoState } from '../src/core/torpedo';
import { TORPEDO_DEFENSE_SEED_OFFSET } from '../src/core/torpedo-defense';
import { columnShipKit } from '../src/systems/column-kits';
import { ShipTorpedoDefense, defenseGuns, torpedoDefenseResultPart, type DefenseShips } from '../src/systems/torpedo-defense';
import { buildWorldSetup, type WorldSetup } from '../src/systems/world-setup';
import { code } from './core-rules-kit';

type Ship = { out: boolean; state: { x: number; y: number }; ai: { playerDetected: boolean; wakeSpotted: boolean } };
const setupOf = (id: string, hard: boolean, historical = true): WorldSetup => buildWorldSetup(gameData, id, { sortie: directSortie(id, 1, 'none', hard, historical), hard });

/** 隊の並び（護衛 → 列 → 輸送船 → 駆潜艇。systems/destroyer-group と同じ）の艦ごとの砲と種類 */
function groupOf(s: WorldSetup): { g: DefenseShips & { ships: Ship[] }; kinds: string[] } {
  const guns: (readonly GunParams[])[] = [];
  const kinds: string[] = [];
  const ds = s.destroyer!;
  for (let i = 0; i < ds.starts.length; i++) { guns.push(ds.gunnery.guns); kinds.push('destroyer'); }
  for (let i = 0; s.transit && i < s.transit.ships; i++) {
    guns.push(columnShipKit(ds, s.transit.shipAi, s.transit.column, i, 'tex-destroyer').gunnery.guns);
    kinds.push(s.transit.column ? s.transit.column[i]!.shipClass : 'destroyer');
  }
  if (s.transport) { guns.push(withCloseGuns(s.transport, getTransportCloseGuns(gameData, s.transport.enemyId)).gunnery.guns); kinds.push('transport'); }
  for (let i = 0; s.pickets && i < s.pickets.starts.length; i++) { guns.push(s.pickets.gunnery.guns); kinds.push('picket'); }
  const ships = guns.map((): Ship => ({ out: false, state: { x: 0, y: 0 }, ai: { playerDetected: true, wakeSpotted: false } }));
  return { g: { ships, gunneryAt: (i) => ({ guns: guns[i]! }) }, kinds };
}

describe('口の数（艦の記録の砲。輸送船の近くの機銃は数えない）', () => {
  const MISSIONS = ['us_01', 'us_02', 'us_04', 'us_05', 'us_06', 'jp_06'];
  it.each(MISSIONS.flatMap((m) => [false, true].map((h) => [m, h] as const)))('%s ハード %s: 駆逐艦 2・戦艦と重巡 4・輸送船 0・駆潜艇 1', (id, hard) => {
    const s = setupOf(id, hard);
    const { g, kinds } = groupOf(s);
    const d = ShipTorpedoDefense.of(gameData, s.mission, g, 1);
    const want: Record<string, number> = { destroyer: 2, battleship: 4, heavy_cruiser: 4, transport: 0, picket: 1 };
    expect(Array.from(d.engagements)).toEqual(kinds.map((k) => want[k]));
  });
  it('輸送船の近くの機銃（13mm × 2・300 m）を数えれば口 1 になる＝数えない規則がそれを 0 にしている', () => {
    const s = setupOf('us_02', false);
    const tr = withCloseGuns(s.transport!, getTransportCloseGuns(gameData, s.transport!.enemyId)).gunnery.guns;
    expect(tr.some((x) => x.firesWhenSighted === true)).toBe(true);
    expect(defenseGuns(tr).reduce((a, x) => a + (x.effectiveM <= 1200 ? x.count : 0), 0)).toBe(0);
  });
  it('プールの長さは世界の魚雷のプールと同じ式（艇の積む本数。mission-world と同じ getBoatTorpedoCount）', () => {
    expect(code('src/systems/mission-world.ts')).toContain('new TorpedoPool(scene, s.torpedoParams, getBoatTorpedoCount(data, mission.playerBoatId), mission.bounds)');
    expect(code('src/systems/torpedo-defense.ts')).toContain('getBoatTorpedoCount(data, mission.playerBoatId)');
    const s = setupOf('us_02', false);
    expect(ShipTorpedoDefense.of(gameData, s.mission, groupOf(s).g, 1).st.eligible.length).toBe(4);
  });
});

/** 艦 1 隻（原点）へ南 rangeM から北へ向かう魚雷 n 本 */
function torps(n: number, rangeM: number): TorpedoState[] {
  return Array.from({ length: n }, (_, i) => {
    const t = createTorpedoState();
    launchTorpedo(t, i * 30, rangeM, 0, false, false, 0, rangeM, 0);
    return t;
  });
}
function oneShip(): DefenseShips & { ships: Ship[] } {
  const ships: Ship[] = [{ out: false, state: { x: 0, y: 0 }, ai: { playerDetected: false, wakeSpotted: false } }];
  const g = groupOf(setupOf('us_02', false)).g;
  return { ships, gunneryAt: (i) => g.gunneryAt(i) };
}
/** 速い率（1 ステップで必ず壊す）の射撃 */
function quick(seed = 1): ShipTorpedoDefense {
  const s = setupOf('us_02', false);
  const d = ShipTorpedoDefense.of(gameData, s.mission, groupOf(s).g, seed);
  return new ShipTorpedoDefense({ ...d.p, killRatePerS: 1e9 }, oneShip(), 4, true, seed);
}
const DT = 1 / 60;

describe('撃つ艦・撃てる魚雷・壊した魚雷', () => {
  it('気づいていない艦・出た艦は撃たない。艇を見つけているか雷跡に気づいていれば準備の後に壊す', () => {
    for (const [detected, wake, out, killed] of [[false, false, false, 0], [true, false, true, 0], [true, false, false, 1], [false, true, false, 1]] as const) {
      const d = quick();
      const g = oneShip();
      g.ships[0]!.ai.playerDetected = detected;
      g.ships[0]!.ai.wakeSpotted = wake;
      g.ships[0]!.out = out;
      const t = torps(1, 500);
      for (let k = 0; k < 600; k++) d.step(g, t, DT);
      expect(d.destroyed, `${detected} ${wake} ${out}`).toBe(killed);
    }
  });
  it('決着した魚雷（命中・外れ・狙う艦の無い魚雷）と雷跡の見えない魚雷は撃たない', () => {
    const g = oneShip();
    g.ships[0]!.ai.playerDetected = true;
    const d = quick();
    const t = torps(2, 500);
    t[0]!.resolved = true;
    for (let k = 0; k < 600; k++) d.step(g, t, DT);
    expect([d.destroyed, d.killed[0], d.killed[1]]).toEqual([1, 0, 1]);
    const s = setupOf('us_02', false);
    const unseen = new ShipTorpedoDefense({ ...ShipTorpedoDefense.of(gameData, s.mission, g, 1).p, killRatePerS: 1e9 }, g, 4, false, 1);
    const t2 = torps(1, 500);
    for (let k = 0; k < 600; k++) unseen.step(g, t2, DT);
    expect(unseen.destroyed).toBe(0);
  });
  it('壊した魚雷は active を落として resolved を立てる（命中でも外れでもない）。数と位置を枠ごとに残す。Result の鍵は 1 本以上の夜だけ', () => {
    const g = oneShip();
    g.ships[0]!.ai.playerDetected = true;
    const d = quick();
    const t = torps(1, 500);
    let k = 0;
    for (; k < 600 && d.destroyed === 0; k++) d.step(g, t, DT);
    expect(d.p.reactionS).toBeGreaterThan(0);
    expect(k * DT).toBeGreaterThanOrEqual(d.p.reactionS - 1e-9); // 準備の秒の後
    expect([t[0]!.active, t[0]!.resolved, d.killed[0], d.killX[0], d.killY[0]]).toEqual([false, true, 1, t[0]!.x, t[0]!.y]);
    expect(torpedoDefenseResultPart({ destroyers: null })).toEqual({});
    expect(torpedoDefenseResultPart({ destroyers: { torpedoDefense: null } })).toEqual({});
    expect(torpedoDefenseResultPart({ destroyers: { torpedoDefense: d } })).toEqual({ torpedoDefense: { destroyed: 1 } });
  });
  it('乱数は seed+59 の 1 系列: data の率で同じ seed なら同じ秒に壊す・別の seed では違いうる', () => {
    expect(TORPEDO_DEFENSE_SEED_OFFSET).toBe(59);
    expect(code('src/systems/torpedo-defense.ts')).toContain('new SeededRng((seed + TORPEDO_DEFENSE_SEED_OFFSET) >>> 0)');
    const run = (seed: number): number[] => {
      const s = setupOf('us_02', false);
      const g = oneShip();
      g.ships[0]!.ai.playerDetected = true;
      const d = new ShipTorpedoDefense({ ...ShipTorpedoDefense.of(gameData, s.mission, g, seed).p, killRatePerS: 0.5 }, g, 4, true, seed);
      const t = torps(4, 900);
      const at: number[] = [];
      for (let k = 0; k < 1200; k++) {
        const before = d.destroyed;
        d.step(g, t, DT);
        if (d.destroyed > before) at.push(k);
      }
      return at;
    };
    expect(run(7)).toEqual(run(7));
    expect([1, 2, 3, 4, 5].map(run).some((a) => JSON.stringify(a) !== JSON.stringify(run(7)))).toBe(true);
  });
});

describe('配線（史実モードだけ・?debug&nodefense で切れる）', () => {
  it('world-enemies は史実モード・艦の隊・data・nodefense でない世界だけ作る。destroyer-step は魚雷のプールを進める直前に呼ぶ', () => {
    expect(code('src/systems/world-enemies.ts')).toContain('if (destroyers && data && s.historical && !s.torpedoDefenseOff) destroyers.torpedoDefense = ShipTorpedoDefense.of(data, mission, destroyers, seed);');
    const st = code('src/systems/destroyer-step.ts');
    const at = st.indexOf('g.torpedoDefense?.step(g, w.torpedoes.states, feelDt);');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(st.indexOf('w.torpedoes.step(dt, feelDt, g.ships'));
    expect(at).toBeGreaterThan(st.indexOf('g.anchors?.step(w, feelDt);'));
  });
  it('setup の鍵 torpedoDefenseOff は ?debug&nodefense の時だけ（ふだんの setup の snapshot は変わらない）', () => {
    expect('torpedoDefenseOff' in setupOf('us_02', false)).toBe(false);
    const s = buildWorldSetup(gameData, 'us_02', { sortie: directSortie('us_02', 1, 'none', false, true), torpedoDefenseOff: true });
    expect(s.torpedoDefenseOff).toBe(true);
    expect(code('src/config/game-config.ts')).toContain("has('nodefense')");
    expect(code('src/config/debug-setup.ts')).toContain('torpedoDefenseOff: DEBUG_TORPEDO_DEFENSE_OFF,');
  });
});
