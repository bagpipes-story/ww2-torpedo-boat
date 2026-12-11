// v0.10.4 S0（ユーザーの要望 2026-12-08「ステージをクリアしていっても敵旗艦の耐久力が増えるだけなので、敵艦数が増えたり、戦艦の数が増えたりして欲しいです。また、戦艦も扶桑型だけではなくて
// 金剛型や大和型もステージが進むと出るようにしましょう。重巡も最上以外にもう一種があってもいいし、軽巡洋艦もあってもいいと思う。」・ユーザーの決め U-A11（2026-12-09）「旗艦だけ（推奨）」＝
// 戦艦が複数の面も勝ちは旗艦の撃沈だけ）: 新しい 4 記録（金剛型・大和型・妙高型・長良型）・手作りの 6〜10 面の艦隊・重い護衛は体当たりせず位置を保つ・護衛の知らせの艦種
import { describe, expect, it } from 'vitest';
import { shipClassOf } from '../src/config/column-mission-data';
import { gameData, getEnemyRecord, getEnemyShipGuns } from '../src/config/game-data';
import { magazineRuleOf } from '../src/config/magazine-data';
import { RAID_FLAGSHIP_CLASSES, raidHullHp } from '../src/config/raid-data';
import { createRaidEventLog, raidEventIndex, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_SUNK, RAID_SHIP_CLASS_IDS } from '../src/core/raid-events';
import { RAID_END_NONE } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { degToRad } from '../src/core/units';
import { RaidFxBridge } from '../src/systems/raid-fx-bridge';
import { raidEventJa } from '../src/ui/raid-lines';
import { RAID_RULES, raidLightCells, raidSetup, raidWorld } from './raid-kit';

const KONGO = 'ijn_battleship_kongo';
const YAMATO = 'ijn_battleship_yamato';
const MYOKO = 'ijn_cruiser_myoko';
const NAGARA = 'ijn_cruiser_nagara';
const FUSO = 'ijn_battleship_fuso';
const MOGAMI = 'ijn_cruiser_mogami';
const DD = 'ijn_destroyer';
const NISSHIN = 'ijn_seaplane_tender_nisshin';

describe('新しい 4 記録（v0.10.4 S0。13 任務は使わない）', () => {
  it('艦種・速さ・護衛のときの沈む本数・弾薬庫（金剛型は扶桑型と同じ規則〔ユーザーの決め U1・U-Q1〕・大和型は無い〔U1 の例外〕）', () => {
    expect([KONGO, YAMATO, MYOKO, NAGARA].map((id) => shipClassOf(gameData, id))).toEqual(['battleship', 'battleship', 'heavy_cruiser', 'light_cruiser']);
    expect([KONGO, YAMATO, MYOKO, NAGARA].map((id) => getEnemyRecord(gameData, id).speed_max_kt)).toEqual([30, 27, 34, 36]);
    expect([KONGO, YAMATO, MYOKO, NAGARA].map((id) => getEnemyRecord(gameData, id).torpedo_hits_to_sink)).toEqual([5, 10, 4, 2]);
    expect(magazineRuleOf(gameData, KONGO)).toEqual(magazineRuleOf(gameData, FUSO));
    expect([YAMATO, MYOKO, NAGARA].map((id) => magazineRuleOf(gameData, id))).toEqual([null, null, null]);
    for (const id of [KONGO, YAMATO, MYOKO, NAGARA]) expect(raidHullHp(gameData, id)).toBeGreaterThan(0);
    // 旗艦になれるのは戦艦と重巡だけ（長良型は護衛だけ）
    expect(RAID_FLAGSHIP_CLASSES).toEqual(['battleship', 'heavy_cruiser']);
  });

  it('主砲: 金剛型の 35.6 cm と妙高型の 20.3 cm は扶桑型・最上の 1 門の値で門数だけ違う。大和型の 46 cm は味方の駆逐艦をどこからでも 2 発で沈める（V-G8 の 2〜3 発の内）。長良型は主砲の組を持たない', () => {
    const [k] = getEnemyShipGuns(gameData, KONGO);
    const [f] = getEnemyShipGuns(gameData, FUSO);
    expect({ ...k!, count: 0 }).toEqual({ ...f!, count: 0 });
    expect([k!.count, f!.count]).toEqual([8, 12]);
    const [my] = getEnemyShipGuns(gameData, MYOKO);
    const [mo] = getEnemyShipGuns(gameData, MOGAMI);
    expect({ ...my!, count: 0 }).toEqual({ ...mo!, count: 0 });
    expect([my!.count, mo!.count]).toEqual([10, 6]);
    const [y] = getEnemyShipGuns(gameData, YAMATO);
    const sf = RAID_RULES.enemy.shipFire;
    const hull = raidHullHp(gameData, RAID_RULES.allies.enemyId);
    expect([y!.id, y!.count, y!.damage]).toEqual(['main_460mm', 9, 160]);
    expect([Math.ceil((hull * sf.allyFloorRatio) / y!.damage), Math.ceil(hull / y!.damage)]).toEqual([2, 2]);
    expect(getEnemyShipGuns(gameData, NAGARA)).toEqual([]);
  });
});

describe('手作りの 6〜10 面（v0.10.4 S0）', () => {
  const stages = [6, 7, 8, 9, 10].map((n) => raidSetup(n).stage);
  const ids = stages.map((s) => s.kits.map((k) => k.enemyId));
  const count = (list: readonly string[], id: string): number => list.filter((x) => x === id).length;

  it('艦の数が増え、戦艦が複数の面がある。旗艦は面ごとに違う（金剛型・扶桑型・妙高型・金剛型・大和型。7・8 面はスリガオの夜の順＝西村艦隊 → 志摩艦隊）', () => {
    expect(stages.map((s) => s.kits.length)).toEqual([9, 7, 7, 9, 11]); // 10 面は v0.10.4 S2c で水上機母艦 日進を足して 11 隻
    expect(ids.map((l) => l[0])).toEqual([KONGO, FUSO, MYOKO, KONGO, YAMATO]);
    expect(stages.map((s) => s.kits.filter((k) => k.classCode === 3).length)).toEqual([2, 2, 0, 2, 3]);
    expect(ids.map((l) => [count(l, KONGO), count(l, MYOKO), count(l, NAGARA), count(l, DD)])).toEqual([
      [2, 0, 1, 6],
      [0, 0, 0, 4],
      [0, 2, 1, 4],
      [2, 2, 1, 4],
      [2, 2, 1, 4],
    ]);
    expect([count(ids[1]!, FUSO), count(ids[1]!, MOGAMI), count(ids[4]!, YAMATO)]).toEqual([2, 1, 1]);
    // v0.10.4 S2c: 水上機母艦 日進は 10 面だけ（護衛の最後＝前の護衛の番号は同じ）
    expect(ids.map((l) => count(l, NISSHIN))).toEqual([0, 0, 0, 0, 1]);
    expect(ids[4]![10]).toBe(NISSHIN);
    // 1〜5 面は今のまま（旗艦と駆逐艦だけ）
    for (const n of [1, 2, 3, 4, 5]) expect(raidSetup(n).stage.kits.slice(1).every((k) => k.enemyId === DD)).toBe(true);
  });

  it('艦種の番号（護衛の知らせの名詞）・護衛の沈む本数は記録の値（旗艦だけが面の本数）・味方の駆逐艦を先に撃つ組に大和型の 15.5 cm と長良型の 14 cm', () => {
    expect(RAID_SHIP_CLASS_IDS).toEqual(['destroyer', 'light_cruiser', 'heavy_cruiser', 'battleship', 'seaplane_tender']);
    expect(stages[4]!.kits.map((k) => k.classCode)).toEqual([3, 3, 3, 2, 2, 1, 0, 0, 0, 0, 4]);
    for (const s of stages) {
      expect(s.kits[0]!.hitsToSink).toBe(RAID_RULES.stages[s.n - 1]!.flagship.hitsToSink);
      for (const k of s.kits.slice(1)) expect(k.hitsToSink).toBe(getEnemyRecord(gameData, k.enemyId).torpedo_hits_to_sink);
    }
    const prio = (n: number, i: number): string[] => (raidSetup(n).stage.kits[i]!.priorityGunnery?.guns ?? []).map((g) => g.id);
    expect(prio(10, 0)).toEqual(['sec_155mm']);
    expect(prio(10, 5)).toEqual(['main_140mm']);
    expect(prio(10, 10)).toEqual(['main_140mm']); // v0.10.4 S2c: 日進の 14 cm も長良型と同じ組
    expect(prio(6, 0)).toEqual(['sec_152mm']);
    // 味方の駆逐艦の砲は護衛の駆逐艦だけを撃つ（v0.10.3 IP3。重い護衛と旗艦は撃たない）
    expect(stages[4]!.allyGunTargets).toEqual([false, false, false, false, false, false, true, true, true, true, false]);
  });

  it('6 面から旗艦の沈む本数は面の値（伸びは 11 面から）・面の狙いは下がり続ける', () => {
    const r = RAID_RULES.stages;
    for (let i = 5; i < 10; i++) {
      expect(r[i]!.winMaxPct!).toBeLessThan(r[i - 1]!.winMaxPct!);
      expect(r[i]!.winMinPct!).toBeLessThan(r[i - 1]!.winMinPct!);
    }
    // v0.10.4 S3: 11 面は 10 面の艦隊に endless.steps の最初の変化（扶桑の合流）を足した物
    expect(raidSetup(11).stage.kits.map((k) => k.enemyId)).toEqual([...raidSetup(10).stage.kits.map((k) => k.enemyId), 'ijn_battleship_fuso']);
  });
});

describe('6〜10 面の狙い（軽い組 N 40・標準の戦力＝4 隊＋駆逐艦 2・表で一番だった包囲連携）', () => {
  // 表（scripts/raid-sim.ts・N 400・装備 3 品）: 包囲連携＝自動 6 面 21.3・7 面 16.5・8 面 13.3・9 面 8.8・10 面 0.0%（5 面 25.8% から下がり続ける。10 面「大和の艦隊」は
  // 標準の戦力の魚雷では届かない＝買い足しが要る面）。全戦力（8 隊＋駆逐艦 3・自動・N 200）は 5 面 86.0 → 68.0・67.5・55.5・45.0・42.5%
  it('どの面も狙いの帯 ± 12 の内で、10 面は 6 面より難しい', () => {
    const ids = [6, 7, 8, 9, 10].map((n) => `S${n}:envelop×4+DD2`);
    const cells = raidLightCells(ids, Array.from({ length: 40 }, (_, i) => 1 + i));
    const wins = ids.map((id) => cells.get(id)!.winPct);
    const miss: string[] = [];
    wins.forEach((w, i) => {
      const sg = RAID_RULES.stages[5 + i]!;
      if (!(w >= sg.winMinPct! - 12 && w <= sg.winMaxPct! + 12)) miss.push(`${ids[i]} ${w.toFixed(1)}%（狙い ${sg.winMinPct}〜${sg.winMaxPct}% ± 12）`);
    });
    expect(miss).toEqual([]);
    expect(wins[4]!).toBeLessThan(wins[0]!);
  }, 240_000);
});

describe('重い護衛の動き（v0.10.4 S0）', () => {
  it('体当たりをせず（記録の ram は無効）、艇が寄る前の 60 秒は旗艦の周りの位置を 100 m の内で保つ', () => {
    for (const n of [6, 7, 8, 9, 10]) {
      const st = raidSetup(n).stage;
      for (const k of st.kits) if (k.classCode >= 1) expect(k.ai.ramEnabled).toBe(false);
      const w = raidWorld(1, 0, 'assault', 1, raidSetup(n));
      let worst = 0;
      while (w.end === RAID_END_NONE && w.nowS < 60) {
        stepRaidWorld(w);
        const f = w.ships[0]!;
        for (let i = 1; i < w.ships.length; i++) {
          const s = w.ships[i]!;
          expect(s.aiState.mode).not.toBe('ram');
          if (s.kit.classCode < 1) continue;
          const a = degToRad(f.aiState.patrolHeadingDeg + s.stationBearingDeg);
          worst = Math.max(worst, Math.hypot(f.state.x + Math.sin(a) * s.stationRangeM - s.state.x, f.state.y - Math.cos(a) * s.stationRangeM - s.state.y));
        }
      }
      expect(worst, `${n} 面`).toBeLessThan(100);
    }
  });
});

describe('護衛の知らせの艦種（v0.10.4 S0。駆逐艦は今までと同じ文・同じ値）', () => {
  it('文: 命中・不発・撃沈（撃沈の a は弾薬庫の誘爆 1 ＋ 艦種 × 2）', () => {
    expect(raidEventJa(RAID_EV_ESCORT_HIT, 3, 0)).toBe('護衛の駆逐艦に命中');
    expect(raidEventJa(RAID_EV_ESCORT_HIT, 5, 1)).toBe('護衛の軽巡に命中');
    expect(raidEventJa(RAID_EV_ESCORT_DUD, 3, 2)).toBe('護衛の重巡に命中（不発）');
    expect(raidEventJa(RAID_EV_ESCORT_HIT, 1, 3)).toBe('護衛の戦艦に命中');
    expect(raidEventJa(RAID_EV_ESCORT_SUNK, 0, 3)).toBe('護衛の駆逐艦を撃沈');
    expect(raidEventJa(RAID_EV_ESCORT_SUNK, 6, 1)).toBe('護衛の戦艦を撃沈');
    expect(raidEventJa(RAID_EV_ESCORT_SUNK, 7, 1)).toBe('弾薬庫が誘爆！ 護衛の戦艦を撃沈');
    expect(raidEventJa(RAID_EV_ESCORT_SUNK, 4, 3)).toBe('護衛の重巡を撃沈');
    expect(raidEventJa(RAID_EV_ESCORT_HIT, 1, 9)).toBe('護衛の駆逐艦に命中');
    // v0.10.4 S2c: 水上機母艦（艦種の番号 4）。名詞の表は RAID_SHIP_CLASS_IDS の番号と同じ並び
    expect(raidEventJa(RAID_EV_ESCORT_HIT, 10, 4)).toBe('護衛の水上機母艦に命中');
    expect(raidEventJa(RAID_EV_ESCORT_SUNK, 4 * 2, 10)).toBe('護衛の水上機母艦を撃沈');
    const nouns = RAID_SHIP_CLASS_IDS.map((_, c) => raidEventJa(RAID_EV_ESCORT_HIT, 0, c));
    expect(new Set(nouns).size).toBe(RAID_SHIP_CLASS_IDS.length); // どの艦種の番号にも名詞がある（駆逐艦への落ちは知らない番号だけ）
  });

  it('出来事の口は艦の記録の艦種を積む（10 面: 1 番は金剛型・5 番は長良型・6 番は駆逐艦。旗艦は今までの値）', () => {
    const log = createRaidEventLog(16);
    const fx = new RaidFxBridge(log, 4);
    fx.w = raidWorld(4, 2, 'auto', 1, raidSetup(10));
    const last = (): [number, number, number] => {
      const i = raidEventIndex(log, log.seq);
      return [log.kind[i]!, log.a[i]!, log.b[i]!];
    };
    fx.onTorpedoHit(1, 0, 0, false);
    expect(last()).toEqual([RAID_EV_ESCORT_HIT, 1, 3]);
    fx.onTorpedoHit(5, 0, 0, true);
    expect(last()).toEqual([RAID_EV_ESCORT_DUD, 5, 1]);
    fx.onTorpedoHit(6, 0, 0, false);
    expect(last()).toEqual([RAID_EV_ESCORT_HIT, 6, 0]);
    fx.onShipSinking(1, true);
    expect(last()).toEqual([RAID_EV_ESCORT_SUNK, 7, 1]);
    fx.onShipSinking(3, false);
    expect(last()).toEqual([RAID_EV_ESCORT_SUNK, 4, 3]);
    fx.onShipSinking(6, false);
    expect(last()).toEqual([RAID_EV_ESCORT_SUNK, 0, 6]);
    fx.onShipSinking(0, true);
    expect(last()).toEqual([RAID_EV_FLAG_SUNK, 1, 0]);
  });
});
