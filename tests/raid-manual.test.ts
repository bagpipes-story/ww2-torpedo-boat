// 殴り込みモード（v0.10.1 S1a）の人の操縦（core/raid-manual）: 手撃ちの魚雷（タップ 1 本・扇 2〜4 本＝方針の撃つ段と同じ斉射の仕掛け）・機銃（陽動の閃光の規則）・降りる・次の隊・隊長艇の読み。
// 人の操縦の口を呼ばない夜は模擬と 1 ビットも同じ（core/raid-squads に足した 1 行は manual の隊だけ通る。下の記録は v0.10.0 の main 8787eb3 で測り、v0.10.1 IP1 で測り直した値＝隊の U ターンの直しと
// 帯の較正で夜が変わった。1 面・1 隊の強襲は強襲の動きを変えていないので同じ）。
// v0.13.20 IP1（海の幅 16 km・艦が縁を押し続けない規則）で 3 面と 5 面の行を取り直した（敵の艦隊が縁へ寄る長い夜だけ替わる。1 面・1 隊の強襲は同じ）。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { raidLeaderOf, raidLeaveSquad, raidManualFire, raidManualGun, raidNextSquad, raidSquadBoardable } from '../src/core/raid-manual';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_PH_APPROACH, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { raidSetManual, raidSinkBoat } from '../src/core/raid-units';
import { stepRaidWorld } from '../src/core/raid-world';
import { wrapDeg180 } from '../src/core/units';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, raidRun, raidWorld } from './raid-kit';

/**
 * v0.10.1 IP2 の夜の記録（IP1 の記録から、味方の駆逐艦のいる夜だけ測り直した＝両舷の雷撃・Mk 15・集中砲火・離脱・3 面と 4 面の沈む本数。駆逐艦のいない 2 夜は IP1 と同じ値のまま）。
 * v0.10.3（ユーザーの決め U-A10。装備込みの較正）で 1 面（見張り 1.6・魚雷への射撃の倍率 12・陽動の効き 0.5・沈む本数 14）と 2 面（沈む本数 18）の夜を測り直した（装備なしの夜。3〜5 面の 3 夜は
 * 旗艦への命中が前の沈む本数に届かないので同じ値のまま）。v0.10.3 IP1（駆逐艦は撃ち終えても残って砲で戦う・陽動の隊は最後に強襲・沈む本数 12・12・7・18・19・1 面の魚雷への射撃の倍率 8）で
 * 1 面の 3 夜と 3 面の夜を測り直した（ほかの 3 夜は駆逐艦が撃ち終える前に決着するか駆逐艦のいない夜で、旗艦への命中が新しい沈む本数に届かないので同じ値のまま）。v0.10.3 IP2
 * （同じ側で待つ隊の筋と離れ・夜明けの締め切り・4 面の沈む本数 22）で、筋で待つ隊のいる夜（1 面の自動 2 夜・5 面・2 面）と 4 面の夜を測り直した（強襲の 1 隊と 2 隊の波状攻撃の夜は待つ隊が
 * 1 つの側に 1 隊だけで筋のずれが 0・締め切りの前に決着するので同じ値のまま）。v0.10.3 IP3（味方の駆逐艦は主砲 2〜3 発で沈む・駆逐艦の砲は護衛だけを撃つ・沈む本数 12・13・8・24・19）で、
 * 駆逐艦のいる 4 夜を測り直した（1 面の自動の seed 2 は 152 秒で旗艦が沈み、駆逐艦の違いが結末に届かないので同じ値のまま。駆逐艦のいない 2 夜は同じ）。同じ IP3 の待ち伏せの粘り
 * （core/raid-station の hold_keep_deg・hold_regrip_s）で 1 面の自動の seed 1 がまた替わった。v0.13.1 IP4-4（ユーザーの決め: 開戦 6 秒は艦が撃たない＝enemy.open_fire_s 6・
 * 3 面と 4 面の旗艦の沈む本数 7・23）で 7 夜とも測り直した（開戦から照らして撃っていた夜は、駆逐艦のいない夜も含めてみな替わる）。IP4-4b（撃たない間も探照灯の
 * 点灯遅れを数える＝敵の砲も 6 秒から）で 6 夜を測り直した（1 面の自動の seed 2 は同じ値のまま）。v0.13.1 IP7-2c（ユーザーの言葉「中破と大破は速力と砲撃力に影響あっていいと思います」＝
 * 中破・大破の艦は遅く・砲が間遠〔data の damage〕・旗艦の沈む本数 13・12・8・23・18・4 面の夜明けまで 111 秒）で 6 夜を測り直した（1 面の 1 隊の強襲は 41 秒で隊が全滅し、艦が中破に
 * 達しないので同じ値のまま）。v0.13.13（波状攻撃を縦深の波に作り直した＝core/raid-waves）で 3 面の波状攻撃の夜だけ測り直した。
 * v0.13.14（前の波の煙幕は寄る間でなく横切る間に張る＝1 枚の幕）で同じ夜をまた測り直した。
 * v0.13.14 IP1（1 波目は煙幕の間だけ斜めに離れ、切れたら真っ直ぐ下がる）でも、波状攻撃のこの 1 夜だけが替わったので測り直した:
 * [面, 隊, 駆逐艦, 方針, seed] → [結末, 終秒, 撃った, 命中, 旗艦への命中, 沈んだ艇, 壊された魚雷, ステップ]
 */
const PINNED: readonly (readonly [number, number, number, string, number, readonly number[]])[] = [
  [1, 4, 2, 'auto', 1, [1, 185.483, 68, 14, 13, 0, 22, 11129]],
  [1, 4, 2, 'auto', 2, [1, 149.717, 52, 13, 13, 1, 13, 8983]],
  [1, 1, 0, 'assault', 3, [4, 40.75, 0, 0, 0, 3, 0, 2445]],
  [3, 2, 1, 'waves', 2, [3, 188.05, 17, 4, 3, 4, 2, 11283]],
  [5, 4, 2, 'envelop', 1, [3, 268.617, 68, 4, 2, 2, 16, 16117]],
  [4, 3, 0, 'decoy_stealth', 4, [2, 111.017, 32, 0, 0, 3, 3, 6661]],
  [2, 4, 2, 'auto', 7, [3, 238.833, 47, 9, 7, 9, 4, 14330]],
];

describe('人の操縦の口を呼ばない夜は模擬と同じ（記録は v0.10.1 IP2・1 面と 2 面は v0.10.3・筋で待つ隊の夜と 4 面は v0.10.3 IP2・駆逐艦のいる夜は v0.10.3 IP3）', () => {
  it.each(PINNED)('%i 面・%i 隊＋駆逐艦 %i・%s・seed %i', (stage, sq, dd, doctrine, seed, want) => {
    const t = runRaidNight(buildRaidSetup(gameData, stage), raidForceOf(sq, dd, doctrine), seed);
    expect([t.end, Math.round(t.endS * 1000) / 1000, t.fired, t.hits, t.flagshipHits, t.boatsSunk, t.shotDown, t.steps]).toEqual(want);
  }, 60_000);
});

describe('手撃ち（タップ 1 本・長押しの扇）', () => {
  it('人の操縦の隊の戦える艇がみな、撃った時の艇首の向きへ 1 本ずつ（艇ごとに 1 回）', () => {
    const w = raidWorld(2, 0, 'assault', 5);
    raidSetManual(w, 0, true);
    const sq = w.squads[0]!;
    sq.manualInput.headingDeg = 30;
    sq.manualInput.speed01 = 0.5;
    raidRun(w, 6);
    const heads = sq.boats.map((b) => b.state.headingDeg);
    expect(raidManualFire(w, 0, 1)).toBe(3);
    // 斉射の途中は重ねて撃たない
    expect(raidManualFire(w, 0, 1)).toBe(0);
    const fired0 = w.torpedoesFired;
    stepRaidWorld(w);
    expect(w.torpedoesFired - fired0).toBe(3);
    expect(sq.fired).toBe(3);
    for (let i = 0; i < 3; i++) expect(sq.boats[i]!.torpedoesLeft).toBe(RAID_SETUP.torpedoCount - 1);
    // 走っている魚雷の向き（蛇行の偏りを除く）は撃った艇の艇首
    const runs = w.torpedoes.filter((t) => t.active);
    expect(runs.length).toBe(3);
    for (const t of runs) expect(heads.some((h) => Math.abs(wrapDeg180(t.baseHeadingDeg - t.erraticBiasDeg - h)) < 1e-6)).toBe(true);
    // 隊 1（方針のまま）は撃っていない
    expect(w.squads[1]!.fired).toBe(0);
  });

  it('長押しの扇: 艇ごとに count 本を salvo_interval_s おきに、隣どうし salvo_spacing_deg の扇で。0 は残り全部', () => {
    const w = raidWorld(1, 0, 'assault', 6);
    raidSetManual(w, 0, true);
    const sq = w.squads[0]!;
    sq.boats[1]!.gone = true;
    sq.boats[2]!.gone = true;
    const b = sq.boats[0]!;
    expect(raidManualFire(w, 0, 3)).toBe(1);
    const h0 = b.salvoHeadingDeg;
    const at: number[] = [];
    let n = 0;
    raidRun(w, 3, () => {
      if (w.torpedoesFired > n) {
        n = w.torpedoesFired;
        at.push(w.nowS);
      }
    });
    expect(n).toBe(3);
    expect(b.torpedoesLeft).toBe(RAID_SETUP.torpedoCount - 3);
    for (let k = 1; k < at.length; k++) expect(at[k]! - at[k - 1]!).toBeCloseTo(RAID_SETUP.salvoIntervalS, 1);
    const sp = RAID_SETUP.salvoSpacingDeg;
    const dirs = w.torpedoes.filter((t) => t.active).map((t) => wrapDeg180(t.baseHeadingDeg - t.erraticBiasDeg - h0)).sort((x, y) => x - y);
    expect(dirs.map((d) => Math.round(d * 1000) / 1000)).toEqual([-sp, 0, sp]);
    expect(raidManualFire(w, 0, 0)).toBe(1);
    raidRun(w, 3);
    expect(b.torpedoesLeft).toBe(0);
    expect(raidManualFire(w, 0, 1)).toBe(0);
  });

  it('人の操縦でない隊・決着の後は撃たない', () => {
    const w = raidWorld(1, 0, 'assault', 7);
    expect(raidManualFire(w, 0, 1)).toBe(0);
    raidSetManual(w, 0, true);
    w.end = 1;
    expect(raidManualFire(w, 0, 1)).toBe(0);
  });
});

describe('機銃（押している間）', () => {
  it('人の操縦の隊の戦える艇がみな閃光の時計を doctrines.decoy の flash_hold_s に（艦には効かない）。人の操縦でない隊・沈んだ艇・決着の後は撃たない', () => {
    const w = raidWorld(2, 0, 'assault', 12);
    const hold = w.setup.rules.doctrines.decoy.flashHoldS;
    expect(hold).toBeGreaterThan(0);
    expect(raidManualGun(w, 0)).toBe(0);
    raidSetManual(w, 0, true);
    raidSinkBoat(w, w.squads[0]!.boats[2]!);
    const hp = w.ships.map((s) => s.hullHp);
    expect(raidManualGun(w, 0)).toBe(2);
    expect(w.squads[0]!.boats.map((b) => b.flashLeftS)).toEqual([hold, hold, 0]);
    expect(w.squads[1]!.boats.every((b) => b.flashLeftS === 0)).toBe(true);
    // 離せば flash_hold_s で消える（艇の時計は隊のステップが減らす）
    const n = Math.ceil(hold / w.setup.stepS) + 1;
    for (let i = 0; i < n; i++) stepRaidWorld(w);
    expect(w.squads[0]!.boats.every((b) => b.flashLeftS <= 0)).toBe(true);
    expect(w.ships.map((s) => s.hullHp)).toEqual(hp);
    w.end = 1;
    expect(raidManualGun(w, 0)).toBe(0);
  });
});

describe('降りる・次の隊・隊長艇', () => {
  it('降りると撃ちかけの斉射を捨てて方針に戻る（魚雷は持ったまま）。人の操縦でない隊は何もしない', () => {
    const w = raidWorld(2, 0, 'assault', 8);
    raidSetManual(w, 0, true);
    raidManualFire(w, 0, 4);
    stepRaidWorld(w);
    const sq = w.squads[0]!;
    const left = sq.boats.map((b) => b.torpedoesLeft);
    expect(sq.boats.some((b) => b.salvoLeft > 0)).toBe(true);
    raidLeaveSquad(w, 0);
    expect(sq.manual).toBe(false);
    expect(sq.boats.every((b) => b.salvoLeft === 0)).toBe(true);
    expect(sq.boats.map((b) => b.torpedoesLeft)).toEqual(left);
    expect(sq.phase).toBe(RAID_PH_APPROACH);
    raidLeaveSquad(w, 1);
    expect(w.squads[1]!.manual).toBe(false);
  });

  it('魚雷を撃ち尽くした隊から降りると離脱', () => {
    const w = raidWorld(2, 0, 'assault', 9);
    raidSetManual(w, 0, true);
    for (const b of w.squads[0]!.boats) b.torpedoesLeft = 0;
    raidLeaveSquad(w, 0);
    expect(w.squads[0]!.phase).toBe(RAID_PH_WITHDRAW);
  });

  it('次の隊は番号の順に回り、乗れない隊（みな沈んだ・海域を出た）を飛ばす。ほかに無ければ自分・自分も乗れなければ -1', () => {
    const w = raidWorld(4, 0, 'auto', 10);
    expect(raidNextSquad(w, -1)).toBe(0);
    expect(raidNextSquad(w, 0)).toBe(1);
    expect(raidNextSquad(w, 3)).toBe(0);
    for (const b of w.squads[1]!.boats) raidSinkBoat(w, b);
    for (const b of w.squads[2]!.boats) b.gone = true;
    expect(raidSquadBoardable(w.squads[1]!)).toBe(false);
    expect(raidNextSquad(w, 0)).toBe(3);
    for (const b of w.squads[3]!.boats) raidSinkBoat(w, b);
    expect(raidNextSquad(w, 0)).toBe(0);
    for (const b of w.squads[0]!.boats) raidSinkBoat(w, b);
    expect(raidNextSquad(w, 0)).toBe(-1);
  });

  it('隊長艇の読み（書かない）: 戦える艇のうち slot が最小。いなければ null', () => {
    const w = raidWorld(1, 0, 'assault', 11);
    const sq = w.squads[0]!;
    expect(raidLeaderOf(sq)).toBe(sq.boats[0]);
    raidSinkBoat(w, sq.boats[0]!);
    expect(raidLeaderOf(sq)).toBe(sq.boats[1]);
    expect(sq.leader).toBe(0); // 隊のステップまで世界の隊長艇の番号は替わらない（読むだけ）
    sq.boats[1]!.gone = true;
    sq.boats[2]!.gone = true;
    expect(raidLeaderOf(sq)).toBeNull();
  });
});
