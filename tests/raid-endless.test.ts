// 殴り込みの 11 面からの伸び（v0.10.4 S3。ユーザーの感想 2026-12-08「敵艦数が増えたり、戦艦の数が増えたり」・ユーザーの決め U-A16〔2026-12-11〕「捷一号の艦＋武蔵」）の試験:
// 艦の変化（endless.steps）の当て方・面の名・旗艦の本数と速さの伸び・魚雷への射撃の艦隊の上限・位置の間隔と奇襲の道の余白（V-G10）・1 夜の確保と再現・旗艦の札・壊した data の検査。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getTorpedoDefenseParams, validateRaid } from '../src/config/raid-data';
import { raidCorridorArcs, raidStageCorridorMargin, raidStageSpacing } from '../src/config/raid-endless-data';
import { raidFloatplanesGrow } from '../src/core/raid-air-data';
import { raidStageNameJa, raidStageRule } from '../src/core/raid-data';
import { raidCorridorMargin, raidEndlessDefenseFactor, raidEndlessEscorts, raidEndlessNameJa, raidFlagLabelOn, raidStationClearance } from '../src/core/raid-endless';
import type { RaidCell } from '../src/core/raid-sim-cell';
import { RAID_END_NONE } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { raidEndlessChecks, raidEndlessRow } from '../src/systems/raid-calibration';
import { buildRaidSetup, raidForceOf, raidStageSetup } from '../src/systems/raid-setup';
import { RAID_RULES, raidDataWith } from './raid-kit';

type Rec = Record<string, unknown>;
const H = RAID_RULES.stages.length;
const E = RAID_RULES.endless;
const K = E.ships.steps.length;
const ids = (n: number): string[] => raidStageSetup(gameData, RAID_RULES, n).kits.map((k) => k.enemyId);
const count = (xs: readonly string[], id: string): number => xs.filter((x) => x === id).length;
const BB = ['ijn_battleship_yamato', 'ijn_battleship_kongo', 'ijn_battleship_fuso'];
const escortBattleships = (n: number): number => ids(n).slice(1).filter((x) => BB.includes(x)).length;
const mouths = (n: number): number => raidStageSetup(gameData, RAID_RULES, n).engagements.reduce((a, b) => a + b, 0);
const killRate = (n: number): number => raidStageSetup(gameData, RAID_RULES, n).defense.killRatePerS;

describe('11 面からの艦隊（endless.steps。ユーザーの決め U-A16＝捷一号作戦の艦＋武蔵）', () => {
  it('1〜10 面は手作りの面そのまま（同じ物・同じ名）', () => {
    for (let n = 1; n <= H; n++) {
      expect(raidStageRule(RAID_RULES, n, 6)).toBe(RAID_RULES.stages[n - 1]);
      expect(raidStageNameJa(RAID_RULES, n)).toBe(RAID_RULES.stages[n - 1]!.nameJa);
    }
  });
  it('11〜18 面: 扶桑・駆逐艦・山城・駆逐艦・最上を足し、足した駆逐艦 2 隻を那智・足柄（妙高型）に、前の軽巡を武蔵（大和型）に替える', () => {
    const base = ids(10);
    const want: string[][] = [];
    let cur = base.slice();
    for (const step of E.ships.steps) {
      if (step.add !== null) cur = [...cur, step.add.enemyId];
      else cur = cur.map((x, i) => (i === step.replace!.escort ? step.replace!.enemyId : x));
      want.push(cur.slice());
    }
    for (let k = 1; k <= K; k++) expect(ids(10 + k)).toEqual(want[k - 1]);
    expect(want.map((w) => w.length)).toEqual([12, 13, 14, 15, 16, 16, 16, 16]);
    expect([11, 12, 13, 14, 15, 16, 17, 18].map(escortBattleships)).toEqual([3, 3, 4, 4, 4, 4, 4, 5]);
    const last = ids(10 + K);
    expect(count(last, 'ijn_battleship_yamato')).toBe(2); // 大和（旗艦）と武蔵
    expect(count(last, 'ijn_battleship_fuso')).toBe(2);
    expect(count(last, 'ijn_cruiser_myoko')).toBe(4); // 妙高・羽黒・那智・足柄
    expect(count(last, 'ijn_cruiser_mogami')).toBe(1);
    expect(count(last, 'ijn_cruiser_nagara')).toBe(0); // 前の軽巡が武蔵に替わる（軽巡は 6・8〜10 面にいる）
    expect(last[0]).toBe('ijn_battleship_yamato');
    // 尾は最後の艦隊のまま
    for (const n of [10 + K + 1, 10 + K + 7, 60]) expect(ids(n)).toEqual(last);
  });
  it('水上機を積む艦（10 面の 3・4・10 番）とレーダーの艦は替えない・替えた艦は位置を保つ・足した艦は後ろへ並ぶ', () => {
    const s10 = raidStageRule(RAID_RULES, 10, 6);
    const keep = new Set([...s10.floatplanes!.sources.map((s) => s.escort), s10.radarPicket!.escort]);
    for (let n = 11; n <= 10 + K + 2; n++) {
      const s = raidStageRule(RAID_RULES, n, 6);
      for (const x of keep) if (x >= 1) expect(s.escorts[x - 1]).toEqual(s10.escorts[x - 1]);
      s10.escorts.forEach((e, i) => expect(s.escorts[i]!.station).toEqual(e.station));
      expect(s.radarPicket).toEqual(s10.radarPicket);
    }
    expect(() => raidEndlessEscorts(s10.escorts, [{ nameJa: 'x', add: null, replace: { escort: 99, enemyId: 'ijn_destroyer' }, hitsAdd: 0 }], 1)).toThrow(/護衛/);
  });
  it('面の名: 11 面「扶桑の合流」〜 18 面「武蔵の合流」、19 面から「大艦隊 +1」', () => {
    expect([11, 12, 13, 14, 15, 16, 17, 18].map((n) => raidStageNameJa(RAID_RULES, n))).toEqual(['扶桑の合流', '前衛の駆逐艦', '山城の合流', '後衛の駆逐艦', '最上の合流', '那智の合流', '足柄の合流', '武蔵の合流']);
    expect(raidStageNameJa(RAID_RULES, 19)).toBe('大艦隊 +1');
    expect(raidStageNameJa(RAID_RULES, 25)).toBe('大艦隊 +7');
    expect(raidEndlessNameJa(E.ships, K + 3)).toBe('大艦隊 +3');
    expect(raidStageSetup(gameData, RAID_RULES, 11).n).toBe(11);
  });
  it('旗艦の本数は steps の hitsAdd の和（減らない）・steps の間は見張り・速さ・之字が 10 面のまま・尾で本数 +2・速さ・之字が伸びる', () => {
    const hits = (n: number): number => raidStageSetup(gameData, RAID_RULES, n).kits[0]!.hitsToSink;
    expect([10, 11, 12, 13, 14, 15, 16, 17, 18].map(hits)).toEqual([36, 37, 38, 39, 40, 40, 40, 41, 41]); // v0.13.13 で和を 3 → 5 本に（自動の 8 隊が波状攻撃）
    expect([19, 20, 24].map(hits)).toEqual([43, 45, 53]);
    for (let n = 11; n <= 10 + K; n++) {
      const s = raidStageRule(RAID_RULES, n, 6);
      expect([s.fleetSpeedKt, s.zigzagS, s.detectionMultiplier]).toEqual([14, 8, 1.3]);
    }
    const s19 = raidStageRule(RAID_RULES, 19, 6);
    expect(s19.fleetSpeedKt).toBeCloseTo(14.5, 9);
    expect(s19.zigzagS).toBeCloseTo(7.6, 9);
    expect(raidStageRule(RAID_RULES, 30, 6).detectionMultiplier).toBe(1.3); // v0.10.4 S3: 見張りの伸びは 0（奇襲の道の余白 165 m を守る）
  });
  it('水上機は今までどおり 11 面から k で伸びる（ユーザーの決め U-A13）', () => {
    const s10 = raidStageRule(RAID_RULES, 10, 6);
    for (let k = 1; k <= 20; k++) expect(raidStageRule(RAID_RULES, 10 + k, 6).floatplanes).toEqual(raidFloatplanesGrow(s10.floatplanes, k, E.floatplanes));
    expect(buildRaidSetup(gameData, 11).air!.sortieShips).toEqual([10, 3, 4, 10, 10, 10, 10]);
  });
  it('どの面でも艦の数・護衛の戦艦・本数・速さは減らず、之字は延びない・艦は ships_max・同じ艦は class_max まで', () => {
    let prev = raidStageRule(RAID_RULES, 10, 6);
    for (let n = 11; n <= 120; n++) {
      const s = raidStageRule(RAID_RULES, n, 6);
      expect(s.escorts.length).toBeGreaterThanOrEqual(prev.escorts.length);
      expect(s.flagship.hitsToSink!).toBeGreaterThanOrEqual(prev.flagship.hitsToSink!);
      expect(s.fleetSpeedKt).toBeGreaterThanOrEqual(prev.fleetSpeedKt);
      expect(s.zigzagS).toBeLessThanOrEqual(prev.zigzagS);
      expect(1 + s.escorts.length).toBeLessThanOrEqual(E.ships.shipsMax);
      const all = [s.flagship.enemyId, ...s.escorts.map((x) => x.enemyId)];
      for (const [id, max] of E.ships.classMax) expect(count(all, id)).toBeLessThanOrEqual(max);
      prev = s;
    }
    for (let n = 11; n < 10 + K; n++) expect(escortBattleships(n + 1)).toBeGreaterThanOrEqual(escortBattleships(n));
  });
});

describe('魚雷への射撃の艦隊の上限（v0.10.3 IP1 の画面写しの 100 本中 42 本を繰り返さない）', () => {
  it('1〜10 面は今までの倍率そのまま', () => {
    for (let n = 1; n <= H; n++) expect(raidStageSetup(gameData, RAID_RULES, n).defense).toEqual(getTorpedoDefenseParams(gameData, RAID_RULES.stages[n - 1]!.defenseFactor));
  });
  it('11 面から: 1 口あたりは 10 面を超えず、艦隊の合計（口 × 率）は 10 面の torpedo_defense_fleet_max_ratio 倍まで', () => {
    const base = mouths(10) * killRate(10);
    for (let n = 11; n <= 40; n++) {
      expect(killRate(n)).toBeLessThanOrEqual(killRate(10) + 1e-12);
      expect(mouths(n) * killRate(n)).toBeLessThanOrEqual(base * E.ships.defenseFleetMaxRatio + 1e-12);
    }
    expect(mouths(18)).toBeGreaterThan(mouths(10));
    expect(raidEndlessDefenseFactor(6, 6, 34, 0, 1.25)).toBe(6);
    expect(raidEndlessDefenseFactor(6, 6, 34, 34, 1.25)).toBe(6);
    expect(raidEndlessDefenseFactor(6, 6, 34, 68, 1.25)).toBeCloseTo(3.75, 12);
    // 1 口あたりは最後の手作りの面の倍率を超えない（面の倍率が尾で伸びても・比が大きくても）
    expect(raidEndlessDefenseFactor(8, 6, 34, 55, 2)).toBe(6);
  });
});

describe('位置の間隔と奇襲の道（V-G10 の幾何）', () => {
  it('待つ弧は一番前の筋の点の前 30° から一番後ろの筋まで（陽動のほかの 7 隊が同じ側の筋に並ぶ場合）', () => {
    const arcs = raidCorridorArcs(RAID_RULES);
    const st = RAID_RULES.doctrines.stealth;
    const half = (((RAID_RULES.player.squadsMax - 2) / 2) * st.laneSpacingM * 180) / Math.PI / st.standoffM;
    expect(arcs[0]!.radiusM).toBe(st.standoffM);
    expect(arcs[0]!.fromDeg).toBeCloseTo(90 - st.arriveAheadDeg - half, 9);
    expect(arcs[0]!.toDeg).toBeCloseTo(90 + half, 9);
    expect(arcs[0]!.fromDeg).toBeLessThan(41); // 一番前の筋（約 20°）の分だけ正横より 50° ほど前まで
  });
  it('10 面の待ち伏せの道の余白は約 40 m・11 面からも狭くならない・どの面も位置が重ならない（初めの前の哨戒 335°・2,800 m の妙高型は道を塞いだ）', () => {
    const c10 = raidStageCorridorMargin(gameData, RAID_RULES, raidStageRule(RAID_RULES, 10, 6), 1.3);
    expect(c10).toBeGreaterThan(39);
    expect(c10).toBeLessThan(41);
    const s16 = raidStageRule(RAID_RULES, 16, 6);
    const old = { ...s16, escorts: s16.escorts.map((e, i) => (i === 11 ? { ...e, station: { bearingDeg: 335, rangeM: 2800 } } : e)) };
    expect(old.escorts[11]!.enemyId).toBe('ijn_cruiser_myoko');
    expect(raidStageCorridorMargin(gameData, RAID_RULES, old, 1.3)).toBeLessThan(0);
    for (let n = 10; n <= 10 + K; n++) {
      const s = raidStageRule(RAID_RULES, n, 6);
      expect(raidStageCorridorMargin(gameData, RAID_RULES, s, s.detectionMultiplier)).toBeGreaterThanOrEqual(c10 - 1e-6);
      expect(raidStageSpacing(gameData, RAID_RULES, s).clearanceM).toBeGreaterThanOrEqual(0);
    }
  });
  it('重なる 2 隻と、待つ弧に近すぎる護衛は捕まる', () => {
    const big = { lengthM: 526, beamM: 78, bearingDeg: 0, rangeM: 1000 };
    expect(raidStationClearance(big, { ...big, rangeM: 1200 }, 120, 30)).toBeLessThan(0);
    expect(raidStationClearance(big, { ...big, bearingDeg: 180 }, 120, 30)).toBeGreaterThan(0);
    const arc = { radiusM: 3400, fromDeg: 60, toDeg: 95 };
    expect(raidCorridorMargin([{ bearingDeg: 90, rangeM: 2200 }], [1300], arc, 1)).toBeLessThan(0);
    expect(raidCorridorMargin([{ bearingDeg: 0, rangeM: 2000 }], [1300], arc, 1)).toBeGreaterThan(0);
  });
});

describe('1 夜（16 隻の艦隊）', () => {
  it('15・18 面の 8 隊＋駆逐艦 3: 16 隻・魚雷への射撃の枠は艦 × 口・九三式は駆逐艦の数 × 8・同じ seed は同じ夜', () => {
    for (const n of [15, 18]) {
      const setup = buildRaidSetup(gameData, n);
      const w = createRaidWorld(setup, raidForceOf(8, 3, 'auto'), 3);
      expect(w.ships.length).toBe(16);
      expect(w.defense.target.length).toBe(16 * w.defense.slots);
      const dd = setup.stage.kits.filter((k) => k.enemyId === 'ijn_destroyer').length;
      expect(w.enemyTorpedoes.length).toBe(dd * RAID_RULES.enemy.torpedoAttack.torpedoes);
      const fp = (seed: number): string => {
        const x = createRaidWorld(setup, raidForceOf(8, 3, 'auto'), seed);
        for (let i = 0; i < 1800 && stepRaidWorld(x) === RAID_END_NONE; i++);
        return JSON.stringify([x.steps, x.end, x.flagshipHits, x.escortsSunk, x.torpedoesFired, x.torpedoesShotDown, x.ships.map((s) => [Math.round(s.state.x), Math.round(s.state.y), s.hitsTaken])]);
      };
      expect(fp(5)).toBe(fp(5));
    }
  }, 120_000);
  it('旗艦の札は 11 面からの面で旗艦と同じ艦（武蔵）が護衛にいる時だけ（18 面から）・手作りの 6〜9 面（旗艦と同じ型の護衛がいる）は出さない', () => {
    const need = (n: number): boolean => raidFlagLabelOn(n, H, createRaidWorld(buildRaidSetup(gameData, n), raidForceOf(1, 0, 'auto'), 1).ships.map((s) => s.kit.enemyId));
    // 6〜9 面は旗艦と同じ型の護衛がいる（金剛型・扶桑型・妙高型・金剛型）＝札を出さない（1〜10 面の絵は前と同じ）
    for (const n of [6, 7, 8, 9]) expect(ids(n).slice(1)).toContain(ids(n)[0]);
    expect([1, 6, 7, 8, 9, 10, 11, 17].map(need)).toEqual([false, false, false, false, false, false, false, false]);
    expect([18, 19, 30].map(need)).toEqual([true, true, true]);
  });
});

describe('壊した 11 面からの data は Boot で止まる（V-G1・V-G10）', () => {
  const step = (d: Rec, i: number): Rec => ((d['endless'] as Rec)['steps'] as Rec[])[i]!;
  const moveAdd = (i: number, bearingDeg: number, rangeM: number) => (d: Rec): void => {
    (step(d, i)['add'] as Rec)['station'] = { bearing_deg: bearingDeg, range_m: rangeM };
  };
  const cases: readonly [string, (d: Rec) => void, RegExp][] = [
    ['add と replace の両方', (d) => (step(d, 0)['replace'] = { escort: 6, enemy_id: 'ijn_destroyer' }), /V-G1.*steps\[0\].*どちらか一方/],
    ['どちらも無い', (d) => (step(d, 0)['add'] = null), /V-G1.*steps\[0\].*どちらか一方/],
    ['本数を減らす', (d) => (step(d, 1)['flagship_hits_add'] = -1), /V-G1.*steps\[1\]\.flagship_hits_add/],
    ['知らない鍵', (d) => (step(d, 2)['extra'] = 1), /V-G1.*steps\[2\]\.extra/],
    ['水上機を積む艦を替える', (d) => ((step(d, 5)['replace'] as Rec)['escort'] = 3), /V-G10.*steps\[5\].*水上機/],
    ['護衛の外を替える', (d) => ((step(d, 5)['replace'] as Rec)['escort'] = 20), /V-G10.*steps\[5\].*護衛/],
    ['手作りの面にいない艦', (d) => ((step(d, 1)['add'] as Rec)['enemy_id'] = 'ijn_subchaser'), /V-G10.*steps\[1\].*手作りの面/],
    ['class_max を超える', (d) => (((d['endless'] as Rec)['class_max'] as Rec)['ijn_battleship_fuso'] = 1), /V-G10.*steps\[2\].*class_max/],
    ['ships_max を超える', (d) => ((d['endless'] as Rec)['ships_max'] = 15), /V-G10.*steps\[4\].*ships_max/],
    ['位置が重なる', moveAdd(1, 0, 1200), /V-G10.*steps\[1\].*近すぎる/],
    ['出発の余白の外', moveAdd(1, 180, 2600), /V-G3.*endless\.steps\[1\] の 12 面/],
    ['class_max の知らない id', (d) => (((d['endless'] as Rec)['class_max'] as Rec)['ijn_battleship_fusou'] = 2), /V-G10.*class_max の ijn_battleship_fusou/],
    ['奇襲の道を塞ぐ', moveAdd(1, 90, 2200), /V-G10.*steps\[1\].*奇襲の道/],
    ['艦隊の合計の比 0', (d) => ((d['endless'] as Rec)['torpedo_defense_fleet_max_ratio'] = 0), /V-G1.*torpedo_defense_fleet_max_ratio/],
    ['知らない補強', (d) => (((d['sim'] as Rec)['endless'] as Rec)['upgrades'] = ['raid_dd_nope']), /V-G10.*raid_dd_nope/],
    ['測る方針の語', (d) => (((d['sim'] as Rec)['endless'] as Rec)['doctrine'] = 'rush'), /V-G1.*sim\.endless\.doctrine/],
  ];
  it.each(cases)('%s', (_name, f, re) => {
    expect(() => validateRaid(raidDataWith(f))).toThrow(re);
  });
  it('今の data は通る', () => {
    expect(() => validateRaid(gameData)).not.toThrow();
  });
});

describe('11 面からの曲線の検査（systems/raid-calibration の raidEndlessChecks）', () => {
  const cell = (winPct: number, firedMean = 100, shotDownMean = 12, n = 400): RaidCell => ({ n, winPct, firedMean, shotDownMean }) as unknown as RaidCell;
  const cellsOf = (wins: readonly (number | RaidCell)[]): Map<string, RaidCell> => {
    const m = new Map<string, RaidCell>();
    wins.forEach((w, i) => m.set(raidEndlessRow(RAID_RULES, H + i).id, typeof w === 'number' ? cell(w) : w));
    return m;
  };
  const se = RAID_RULES.simEndless;
  it('曲線が帯の中で下がり続ければみな ✓', () => {
    const mid = Math.sqrt(se.decayMin * se.decayMax);
    const wins = Array.from({ length: K + 1 }, (_, k) => 40 * Math.pow(mid, k));
    const checks = raidEndlessChecks(RAID_RULES, cellsOf(wins), Array.from({ length: K + 1 }, (_, k) => H + k));
    expect(checks.filter((c) => !c.ok)).toEqual([]);
    expect(checks.filter((c) => c.id.startsWith('E2')).length).toBe(K);
  });
  it('前の面より明らかに易しい・帯の下・銃撃で壊れる魚雷が多すぎる面は ✗', () => {
    const rise = raidEndlessChecks(RAID_RULES, cellsOf([40, 30, 40]), [H, H + 1, H + 2]);
    expect(rise.find((c) => c.id === `E1-${H + 2}`)!.ok).toBe(false);
    const low = raidEndlessChecks(RAID_RULES, cellsOf([40, 5]), [H, H + 1]);
    expect(low.find((c) => c.id === `E2-${H + 1}`)!.ok).toBe(false);
    const shot = raidEndlessChecks(RAID_RULES, cellsOf([40, cell(35, 100, 12 + se.shotDownSlackPct + 2)]), [H, H + 1]);
    expect(shot.find((c) => c.id === `E3-${H + 1}`)!.ok).toBe(false);
    // 測る行が無いまま「すべて ✓」にしない（10 面の行が無い・頼んだ面の行が無い）
    expect(raidEndlessChecks(RAID_RULES, cellsOf([]), [H, H + 1]).map((c) => [c.id, c.ok])).toEqual([['E0', false]]);
    expect(raidEndlessChecks(RAID_RULES, cellsOf([40]), [H, H + 1]).map((c) => [c.id, c.ok])).toEqual([[`E0-${H + 1}`, false]]);
    // 雑音の内の小さな上がりは同じ扱い
    expect(raidEndlessChecks(RAID_RULES, cellsOf([40, 34, 35]), [H, H + 1, H + 2]).find((c) => c.id === `E1-${H + 2}`)!.ok).toBe(true);
  });
});
