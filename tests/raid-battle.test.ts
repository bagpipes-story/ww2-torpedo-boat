// 殴り込みモード（v0.10.1 S1a）の戦闘の世界の持ち主（systems/raid-battle）と出来事の口（systems/raid-fx-bridge・core/raid-events）: 触らなければ模擬と同じ夜・乗り換えの規則・倍速・出来事の記録。
import { describe, expect, it } from 'vitest';
import { FIXED_STEP_S } from '../src/config/step-config';
import { createInputState } from '../src/core/input-state';
import { RAID_DOCTRINE_AUTO, RAID_DOCTRINE_DECOY_STEALTH } from '../src/core/raid-data';
import { raidSetDoctrine } from '../src/core/raid-doctrine';
import {
  RAID_EV_AUTO, RAID_EV_BOARD, RAID_EV_BOAT_SUNK, RAID_EV_DAWN_RUSH, RAID_EV_DOCTRINE, RAID_EV_FLAG_HIT, RAID_EV_LAUNCH, RAID_EV_MANUAL, createRaidEventLog, pushRaidEvent, raidEventIndex,
} from '../src/core/raid-events';
import { runRaidNight } from '../src/core/raid-sim';
import { RAID_END_NONE } from '../src/core/raid-types';
import { raidSinkBoat } from '../src/core/raid-units';
import { RaidBattle } from '../src/systems/raid-battle';
import { raidForceOf } from '../src/systems/raid-setup';
import { RAID_SETUP, raidSetup } from './raid-kit';

const lastKind = (b: RaidBattle): number => b.events.kind[raidEventIndex(b.events, b.events.seq)]!;
const run = (b: RaidBattle, frames: number): void => {
  for (let i = 0; i < frames && b.w.end === RAID_END_NONE; i++) b.frame(FIXED_STEP_S);
};

describe('触らなければ模擬と同じ夜（同じ stepRaidWorld・出来事の口は世界に書かない）', () => {
  it.each([[4, 2, 'auto', 1], [2, 1, 'waves', 3], [1, 0, 'assault', 2]] as const)('%i 隊＋駆逐艦 %i・%s・seed %i', (sq, dd, doctrine, seed) => {
    const force = raidForceOf(sq, dd, doctrine);
    const b = new RaidBattle(RAID_SETUP, force, seed, createInputState());
    run(b, 1e6);
    const t = runRaidNight(RAID_SETUP, force, seed);
    const w = b.w;
    expect([w.end, w.endS, w.steps, w.torpedoesFired, w.torpedoHits, w.flagshipHits, w.torpedoesShotDown, w.escortsSunk]).toEqual([t.end, t.endS, t.steps, t.fired, t.hits, t.flagshipHits, t.shotDown, t.escortsSunk]);
    expect(b.boarded).toBeGreaterThanOrEqual(-1);
  }, 60_000);
});

describe('夜明けの締め切りの知らせ（v0.10.3 IP2）', () => {
  it('4 面（111 秒。v0.13.1 IP7-2b で 109 → 111）の包囲連携: 待っていた隊が突撃した時に出来事「夜明けが近い」を夜に 1 回だけ書く（世界の dawnRushS と同じ秒）', () => {
    const b = new RaidBattle(raidSetup(4), raidForceOf(4, 2, 'envelop'), 1, createInputState());
    let rushEvents = 0;
    let seen = 0;
    for (let i = 0; i < 1e5 && b.w.end === RAID_END_NONE; i++) {
      b.frame(FIXED_STEP_S);
      for (; seen < b.events.seq; seen++) {
        const k = raidEventIndex(b.events, seen + 1);
        if (k >= 0 && b.events.kind[k] === RAID_EV_DAWN_RUSH) {
          rushEvents++;
          expect(b.events.atS[k]).toBe(b.w.dawnRushS);
        }
      }
    }
    expect(Number.isNaN(b.w.dawnRushS)).toBe(false);
    expect(rushEvents).toBe(1);
  }, 60_000);
});

describe('乗り換えの規則（設計の既定）', () => {
  it('初めは第 1 隊に乗って方針のまま。スティックに触れた瞬間に人の操縦（針路と倒し量・静音は静音の上限まで縮める）', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(4, 2, 'auto'), 1, input);
    expect(b.boarded).toBe(0);
    expect(lastKind(b)).toBe(RAID_EV_BOARD);
    run(b, 30);
    expect(b.w.squads[0]!.manual).toBe(false);
    input.stickActive = true;
    input.headingDeg = 120;
    input.speed01 = 0.8;
    run(b, 1);
    const sq = b.w.squads[0]!;
    expect(sq.manual).toBe(true);
    expect(lastKind(b)).toBe(RAID_EV_MANUAL);
    expect([sq.manualInput.headingDeg, sq.manualInput.speed01]).toEqual([120, 0.8]);
    input.silentOn = true;
    run(b, 1);
    const p = RAID_SETUP.boat;
    expect(sq.manualInput.speed01).toBeCloseTo((0.8 * p.silentMaxMps) / p.speedMaxMps, 12);
    // 離せば止まる（任務のスティックと同じ: 中立＝停止）。人の操縦のまま
    input.stickActive = false;
    input.headingDeg = NaN;
    input.speed01 = 0;
    run(b, 1);
    expect(sq.manual).toBe(true);
    expect(sq.manualInput.speed01).toBe(0);
    // カメラの点は乗っている隊の隊長艇
    expect([b.anchor.x, b.anchor.y]).toEqual([sq.boats[0]!.state.x, sq.boats[0]!.state.y]);
  });

  it('魚雷のタップでも人の操縦になり、戦える艇がみな 1 本ずつ撃つ。長押しは本数', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(2, 0, 'assault'), 2, input);
    input.fireTap = true;
    run(b, 2);
    expect(b.w.squads[0]!.manual).toBe(true);
    expect(b.w.squads[0]!.fired).toBe(3);
    expect(input.fireTap).toBe(false);
    input.fireSalvoCount = 2;
    input.fireSalvoSpreadDeg = 4;
    run(b, 60);
    expect(b.w.squads[0]!.fired).toBe(9);
    expect(Number.isNaN(input.fireSalvoSpreadDeg)).toBe(true);
    expect(b.w.squads[1]!.fired).toBe(0);
  });

  it('機銃を押しても人の操縦になり、押している間は戦える艇がみな閃光（離しても flash_hold_s 残る）。魚雷は減らない', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(2, 0, 'auto'), 4, input);
    const hold = RAID_SETUP.rules.doctrines.decoy.flashHoldS;
    input.gunHeld = true;
    run(b, 1);
    const sq = b.w.squads[0]!;
    expect(sq.manual).toBe(true);
    expect(lastKind(b)).toBe(RAID_EV_MANUAL);
    run(b, 120);
    expect(sq.boats.every((x) => x.flashLeftS > 0)).toBe(true);
    expect(sq.boats.every((x) => x.torpedoesLeft === RAID_SETUP.torpedoCount)).toBe(true);
    expect(b.w.squads[1]!.boats.every((x) => x.flashLeftS === 0)).toBe(true);
    input.gunHeld = false;
    run(b, Math.ceil(hold / FIXED_STEP_S) + 1);
    expect(sq.boats.every((x) => x.flashLeftS <= 0)).toBe(true);
  });

  it('［切替］は次の乗れる隊へ（降りた隊は方針に戻る）。1 隊だけなら方針に戻すだけ', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(3, 0, 'auto'), 3, input);
    input.stickActive = true;
    input.speed01 = 0.5;
    input.headingDeg = 0;
    run(b, 1);
    input.stickActive = false;
    input.speed01 = 0;
    input.headingDeg = NaN;
    input.switchTap = true;
    run(b, 1);
    expect(b.boarded).toBe(1);
    expect(b.w.squads[0]!.manual).toBe(false);
    expect(b.w.squads[1]!.manual).toBe(false);
    expect(lastKind(b)).toBe(RAID_EV_BOARD);
    input.switchTap = true;
    run(b, 1);
    input.switchTap = true;
    run(b, 1);
    expect(b.boarded).toBe(0);
    const one = new RaidBattle(RAID_SETUP, raidForceOf(1, 0, 'auto'), 3, input);
    input.fireTap = true;
    run(one, 1);
    expect(one.w.squads[0]!.manual).toBe(true);
    input.switchTap = true;
    run(one, 1);
    expect(one.boarded).toBe(0);
    expect(one.w.squads[0]!.manual).toBe(false);
    expect(lastKind(one)).toBe(RAID_EV_AUTO);
  });

  it('乗っている隊の艇がみな沈めば次の乗れる隊へ自動で移る。どの隊も乗れなければ -1（カメラの点はそのまま）', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(2, 0, 'auto'), 4, input);
    run(b, 10);
    for (const bt of b.w.squads[0]!.boats) raidSinkBoat(b.w, bt);
    expect(lastKind(b)).toBe(RAID_EV_BOAT_SUNK);
    run(b, 1);
    expect(b.boarded).toBe(1);
    for (const bt of b.w.squads[1]!.boats) raidSinkBoat(b.w, bt);
    const at = { ...b.anchor };
    run(b, 1);
    expect(b.boarded).toBe(-1);
    expect(b.anchor).toEqual(at);
  });

  it('機銃を押したまま乗っている隊が沈んでも、次の隊は方針のまま走り続ける（撃つのをやめる）。舵輪に指があれば、その指が次の隊を操って撃ち続ける', () => {
    for (const steer of [false, true]) {
      const input = createInputState();
      const b = new RaidBattle(RAID_SETUP, raidForceOf(2, 0, 'auto'), 4, input);
      input.gunHeld = true;
      input.stickActive = steer;
      if (steer) Object.assign(input, { headingDeg: 90, speed01: 1 });
      run(b, 10);
      for (const bt of b.w.squads[0]!.boats) raidSinkBoat(b.w, bt);
      run(b, 2);
      expect([b.boarded, b.w.squads[1]!.manual, input.gunHeld]).toEqual([1, steer, steer]);
    }
  });

  it('機銃を押したまま［切替］: 舵輪に指が無ければ機銃を放し、次の隊は方針のまま走り続ける。最後の 1 隊を方針へ返す時も同じ。舵輪に指があれば撃ち続ける', () => {
    for (const steer of [false, true]) {
      const input = createInputState();
      const b = new RaidBattle(RAID_SETUP, raidForceOf(3, 0, 'auto'), 2, input);
      run(b, 600);
      input.gunHeld = true;
      input.stickActive = steer;
      if (steer) Object.assign(input, { headingDeg: 90, speed01: 1 });
      run(b, 10);
      input.switchTap = true;
      run(b, 120);
      expect([b.boarded, b.w.squads[1]!.manual, input.gunHeld]).toEqual([1, steer, steer]);
    }
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(1, 0, 'auto'), 2, input);
    input.gunHeld = true;
    run(b, 10);
    expect(b.w.squads[0]!.manual).toBe(true);
    input.switchTap = true;
    run(b, 10);
    expect([b.w.squads[0]!.manual, input.gunHeld]).toEqual([false, false]);
  });

  it('倍速: 1 フレームに世界の 1 回分を 2 回（固定ステップの幅は同じ）', () => {
    const input = createInputState();
    const a = new RaidBattle(RAID_SETUP, raidForceOf(4, 2, 'auto'), 5, input);
    run(a, 600);
    const input2 = createInputState();
    input2.fastOn = true;
    const f = new RaidBattle(RAID_SETUP, raidForceOf(4, 2, 'auto'), 5, input2);
    expect(f.frame(FIXED_STEP_S)).toBe(2);
    for (let i = 1; i < 300; i++) f.frame(FIXED_STEP_S);
    expect(f.w.steps).toBe(a.w.steps);
    expect(f.w.boats.map((x) => x.state.x)).toEqual(a.w.boats.map((x) => x.state.x));
  });

  it('全体方針「自動」が夜の間に方針を替えたら出来事で知らせる（v0.10.1 IP1）。一時停止の画面で方針を替えた時は知らせない', () => {
    // 5 面（レーダーで寄る前の奇襲の隊が見つかり続ける）で自動の選びを陽動＋奇襲に戻して確かめる（tests/raid-policy の自動の切り替えと同じ作り）
    const b = new RaidBattle(raidSetup(5), raidForceOf(3, 0, 'auto'), 2, createInputState());
    b.w.autoPick = RAID_DOCTRINE_DECOY_STEALTH;
    let seen = b.events.seq;
    let picked = -1;
    let told = 0;
    for (let i = 0; i < 120 / FIXED_STEP_S && b.w.end === RAID_END_NONE && picked < 0; i++) {
      b.frame(FIXED_STEP_S);
      for (; seen < b.events.seq; seen++) {
        const k = raidEventIndex(b.events, seen + 1);
        if (b.events.kind[k] === RAID_EV_DOCTRINE) {
          told++;
          picked = b.events.a[k]!;
        }
      }
    }
    expect(b.w.autoPick).not.toBe(RAID_DOCTRINE_DECOY_STEALTH);
    expect(told).toBe(1);
    expect(picked).toBe(b.w.autoPick);
    // 一時停止の画面で方針を替える（raidSetDoctrine）: 自動の選びは替わるが知らせない
    const n = b.events.seq;
    raidSetDoctrine(b.w, RAID_DOCTRINE_AUTO);
    b.frame(FIXED_STEP_S);
    for (let k = n; k < b.events.seq; k++) expect(b.events.kind[raidEventIndex(b.events, k + 1)]).not.toBe(RAID_EV_DOCTRINE);
  });

  it('決着の後は入力を捨てる', () => {
    const input = createInputState();
    const b = new RaidBattle(RAID_SETUP, raidForceOf(1, 0, 'auto'), 6, input);
    b.w.end = 2;
    input.fireTap = true;
    input.smokeTap = true;
    input.switchTap = true;
    b.frame(FIXED_STEP_S);
    expect([input.fireTap, input.smokeTap, input.switchTap]).toEqual([false, false, false]);
    expect(b.w.squads[0]!.manual).toBe(false);
  });
});

describe('出来事の記録（core/raid-events・systems/raid-fx-bridge）', () => {
  it('輪は固定長で、通し番号から輪の中の番号を引く（落ちた件は -1）', () => {
    const log = createRaidEventLog(4);
    for (let i = 1; i <= 6; i++) pushRaidEvent(log, i, i * 10, -i, i * 0.5);
    expect(log.seq).toBe(6);
    expect(raidEventIndex(log, 6)).toBe(1);
    expect(log.kind[raidEventIndex(log, 6)]).toBe(6);
    expect(raidEventIndex(log, 2)).toBe(-1);
    expect(raidEventIndex(log, 7)).toBe(-1);
    expect(raidEventIndex(log, 0)).toBe(-1);
  });

  it('全戦力の夜: 旗艦への命中は数と沈む本数・雷撃の知らせは隊ごとに間を空ける', () => {
    const b = new RaidBattle(RAID_SETUP, raidForceOf(4, 2, 'auto'), 1, createInputState());
    const flag: number[] = [];
    let launches = 0;
    let seen = 0;
    while (b.w.end === RAID_END_NONE) {
      b.frame(FIXED_STEP_S);
      for (; seen < b.events.seq; seen++) {
        const i = raidEventIndex(b.events, seen + 1);
        if (b.events.kind[i] === RAID_EV_FLAG_HIT) flag.push(b.events.a[i]!, b.events.b[i]!);
        if (b.events.kind[i] === RAID_EV_LAUNCH) launches++;
      }
    }
    expect(b.w.flagshipHits).toBeGreaterThan(0);
    expect(flag.length / 2).toBe(b.w.flagshipHits);
    for (let k = 0; k < flag.length; k += 2) expect([flag[k], flag[k + 1]]).toEqual([k / 2 + 1, RAID_SETUP.stage.kits[0]!.hitsToSink]);
    expect(launches).toBeGreaterThan(0);
    expect(launches).toBeLessThan(b.w.torpedoesFired / 3);
  }, 60_000);
});
