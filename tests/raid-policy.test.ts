// 殴り込みモード（v0.10.0 S0・S0b）の全体方針（core/raid-doctrine）と役の動き（core/raid-policy・raid-decoy・raid-squads）を小さな決まった夜で見る（ユーザーの決め U-A3）:
// 強襲は全隊が全速で寄って中距離で撃つ・陽動＋奇襲は 1 隊が輪で目を引きほかは静音で正横から近くで撃つ・包囲連携は左右の正横へ分かれてそろって寄る・波状攻撃は間を置いて 1 隊ずつ・
// 自動は戦力と状況で選ぶ。1 隊でもどの方針も撃つ所まで行く。方針は夜の間に替えても壊れない。
import { describe, expect, it } from 'vitest';
import { RAID_DOCTRINE_ASSAULT, RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_IDS, RAID_ROLE_ASSAULT, RAID_ROLE_DECOY, RAID_ROLE_FLANK, RAID_ROLE_STEALTH } from '../src/core/raid-data';
import { raidActiveDoctrine, raidSetDoctrine } from '../src/core/raid-doctrine';
import { RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_GONE, RAID_PH_LOST, RAID_PH_ORBIT, RAID_PH_RUN_IN, RAID_PH_WITHDRAW } from '../src/core/raid-types';
import { wrapDeg180 } from '../src/core/units';
import { bearingDeg } from '../src/core/ship-ai';
import { RAID_SETUP, dist, raidRun, raidSetup, raidWorld } from './raid-kit';

const rules = RAID_SETUP.rules;
const po = rules.doctrines;
const NIGHT = rules.sea.durationS;
const SEEDS = [1, 2, 3, 4, 5, 6];

describe('強襲', () => {
  it('全隊が強襲の役で、全速で寄り、fire_range_m で撃ち、煙幕を張って離れる', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(2, 0, 'assault', seed);
      const sq = w.squads[0]!;
      let fullBeforeFire = false;
      let smoked = false;
      raidRun(w, NIGHT, () => {
        if (sq.phase === RAID_PH_APPROACH && sq.boats[0]!.band === 'full') fullBeforeFire = true;
        if (sq.phase === RAID_PH_WITHDRAW && sq.smokeLive) smoked = true;
      });
      expect(w.squads.map((s) => s.role)).toEqual([RAID_ROLE_ASSAULT, RAID_ROLE_ASSAULT]);
      expect(fullBeforeFire, `seed ${seed}`).toBe(true);
      if (sq.fired > 0) {
        // 1 ステップに進む分（全速の艇と艦の向かい合い）だけ内側
        expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.assault.fireRangeM);
        expect(sq.firstFireRangeM, `seed ${seed}`).toBeGreaterThan(po.assault.fireRangeM - 20);
        expect(sq.detectedBeforeFire, `seed ${seed}`).toBe(true);
        expect(smoked, `seed ${seed}`).toBe(true);
      }
    }
  });
});

describe('陽動＋奇襲', () => {
  it('1 隊だけなら奇襲: quiet_m の内は破れるまで静音の帯を超えず、撃つのは fire_range_m か破れた時の距離の内', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(1, 0, 'decoy_stealth', seed);
      const sq = w.squads[0]!;
      const f = w.ships[RAID_FLAGSHIP]!.state;
      let loud = 0;
      let ranIn = false;
      raidRun(w, NIGHT, () => {
        if (sq.blown || sq.phase > RAID_PH_RUN_IN) return;
        if (sq.phase === RAID_PH_RUN_IN) ranIn = true;
        for (const b of sq.boats) {
          // quiet_m の境で減速する間（1 秒ほど）は数えない
          if (b.afloat && dist(b.state.x, b.state.y, f.x, f.y) < po.stealth.quietM - 300 && (b.band === 'cruise' || b.band === 'full')) loud++;
        }
      });
      expect(sq.role, `seed ${seed}`).toBe(RAID_ROLE_STEALTH);
      expect(loud, `seed ${seed}`).toBe(0);
      expect(ranIn || sq.blown, `seed ${seed}`).toBe(true);
      expect(sq.fired, `seed ${seed}`).toBeGreaterThan(0);
      expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.stealth.blownFireRangeM);
      if (!sq.blown) expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.stealth.fireRangeM);
    }
  });

  it('2 隊以上なら番号の小さい隊が陽動（輪を回り・閃光を出し続け・旗艦の目を引く）でほかは奇襲。ほかの隊が終われば陽動は強襲に変わる（attack_when_alone）か離脱する', () => {
    let drewEyes = 0;
    let turnedAssault = 0;
    let withdrew = 0;
    for (const seed of SEEDS) {
      const w = raidWorld(3, 0, 'decoy_stealth', seed);
      const decoy = w.squads[0]!;
      const f = w.ships[RAID_FLAGSHIP]!;
      let orbitSteps = 0;
      let off = 0;
      let dark = 0;
      let eyed = 0;
      let settled = false;
      raidRun(w, 2);
      expect(w.squads.map((s) => s.role), `seed ${seed}`).toEqual([RAID_ROLE_DECOY, RAID_ROLE_STEALTH, RAID_ROLE_STEALTH]);
      raidRun(w, NIGHT, () => {
        if (decoy.phase !== RAID_PH_ORBIT || decoy.leader < 0) return;
        const lead = decoy.boats[decoy.leader]!;
        const d = dist(lead.state.x, lead.state.y, f.state.x, f.state.y);
        if (Math.abs(d - po.decoy.orbitM) <= po.decoy.orbitBandM) settled = true;
        if (!settled) return;
        orbitSteps++;
        // 輪の幅の 2 倍の内（振りと旗艦の動きの分）
        if (Math.abs(d - po.decoy.orbitM) > po.decoy.orbitBandM * 2) off++;
        if (!(lead.flashLeftS > 0)) dark++;
        if (f.target >= 0 && f.target < w.boats.length && w.boats[f.target]!.squad === 0) eyed++;
      });
      expect(orbitSteps, `seed ${seed}`).toBeGreaterThan(600);
      expect(off / orbitSteps, `seed ${seed}`).toBeLessThan(0.1);
      expect(dark / orbitSteps, `seed ${seed}`).toBeLessThan(0.02);
      if (eyed / orbitSteps > 0.5) drewEyes++;
      if (decoy.role === RAID_ROLE_ASSAULT && decoy.decoyDone) turnedAssault++;
      // 魚雷を持ったまま離脱した陽動（attack_when_alone が偽の時。v0.10.1 IP1 の帯の較正）
      if (decoy.role === RAID_ROLE_DECOY && (decoy.phase === RAID_PH_WITHDRAW || decoy.phase === RAID_PH_GONE) && decoy.boats.some((b) => b.afloat && b.torpedoesLeft > 0)) withdrew++;
    }
    expect(drewEyes).toBeGreaterThanOrEqual(SEEDS.length - 1);
    if (po.decoy.attackWhenAlone) expect(turnedAssault).toBeGreaterThanOrEqual(1);
    else {
      expect(turnedAssault).toBe(0);
      expect(withdrew).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('包囲連携と波状攻撃（側面の役）', () => {
  /** 旗艦から見た隊長艇の方位（度） */
  const bearingOf = (w: ReturnType<typeof raidWorld>, i: number): number => {
    const f = w.ships[RAID_FLAGSHIP]!;
    const lead = w.squads[i]!.boats[w.squads[i]!.leader]!.state;
    return bearingDeg(f.state.x, f.state.y, lead.x, lead.y);
  };

  it('包囲連携: 隊は左右へ交互に割り振られ、合図はそろって（同じステップに）出て、その時は旗艦から見て別々の方位にいる。撃つのは flank.fire_range_m の内', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(2, 0, 'envelop', seed);
      raidRun(w, 2);
      expect(w.squads.map((s) => s.role)).toEqual([RAID_ROLE_FLANK, RAID_ROLE_FLANK]);
      expect(w.squads[0]!.flankSign * w.squads[1]!.flankSign, `seed ${seed}`).toBe(-1);
      const releasedAt = [NaN, NaN];
      const bearingAt = [NaN, NaN];
      raidRun(w, NIGHT, () => {
        w.squads.forEach((sq, i) => {
          if (sq.released && Number.isNaN(releasedAt[i]!) && sq.leader >= 0) {
            releasedAt[i] = w.nowS;
            bearingAt[i] = bearingOf(w, i);
          }
        });
      });
      expect(releasedAt[0], `seed ${seed}`).toBe(releasedAt[1]);
      // 遠い側の隊は envelop_wait_max_s の内に回れた所まで（真反対に着く前に合図が出る夜が多い）: 2 隊の方位は 25° 以上離れている
      expect(Math.abs(wrapDeg180(bearingAt[0]! - bearingAt[1]!)), `seed ${seed}`).toBeGreaterThan(25);
      // 合図は最初の隊が着いてから envelop_wait_max_s の内
      expect(releasedAt[0]!, `seed ${seed}`).toBeLessThan(NIGHT - 60);
      for (const sq of w.squads) if (sq.fired > 0) expect(sq.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(po.flank.fireRangeM);
      expect(w.torpedoesFired, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('波状攻撃: 着いた隊から wave_interval_s 以上の間を置いて 1 隊ずつ寄る', () => {
    for (const seed of SEEDS) {
      const w = raidWorld(3, 0, 'waves', seed);
      const releasedAt: number[] = [];
      const seen = new Set<number>();
      raidRun(w, NIGHT, () => {
        w.squads.forEach((sq, i) => {
          if (sq.released && !seen.has(i)) {
            seen.add(i);
            releasedAt.push(w.nowS);
          }
        });
      });
      expect(releasedAt.length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < releasedAt.length; i++) expect(releasedAt[i]! - releasedAt[i - 1]!, `seed ${seed}`).toBeGreaterThanOrEqual(po.flank.waveIntervalS - 1e-6);
    }
  });
});

describe('自動（戦力と状況で選ぶ）', () => {
  it('1 面: 1 隊は奇襲・2 隊以上は陽動＋奇襲で始める。厚い護衛の面は包囲連携・夜明けまで assault_below_s（60 秒）を切れば強襲', () => {
    const one = raidWorld(1, 0, 'auto', 1);
    raidRun(one, 2);
    expect(raidActiveDoctrine(one)).toBe(RAID_DOCTRINE_DECOY_STEALTH);
    expect(one.squads[0]!.role).toBe(RAID_ROLE_STEALTH);
    const three = raidWorld(3, 0, 'auto', 1);
    raidRun(three, 2);
    expect(three.squads.map((s) => s.role)).toEqual([RAID_ROLE_DECOY, RAID_ROLE_STEALTH, RAID_ROLE_STEALTH]);
    const thick = raidWorld(3, 0, 'auto', 1, raidSetup(2));
    raidRun(thick, 2);
    expect(raidActiveDoctrine(thick)).toBe(RAID_DOCTRINE_ENVELOP);
    // v0.10.3 IP2: 夜明けまで 109 秒（v0.13.1 IP7-2b から 111 秒）の 4 面も陽動＋奇襲で始める（締め切りで夜明けの前に撃つ。assault_below_s 180 → 60）。残り 60 秒を切って自動へ替えた時は強襲
    expect(po.auto.assaultBelowS).toBe(60);
    const s4 = raidWorld(3, 0, 'auto', 1, raidSetup(4));
    raidRun(s4, 2);
    expect(raidActiveDoctrine(s4)).toBe(RAID_DOCTRINE_DECOY_STEALTH);
    const late = raidWorld(3, 0, 'envelop', 1, raidSetup(4));
    raidRun(late, s4.setup.stage.durationS - po.auto.assaultBelowS + 1);
    raidSetDoctrine(late, RAID_DOCTRINE_IDS.indexOf('auto'));
    expect(raidActiveDoctrine(late)).toBe(RAID_DOCTRINE_ASSAULT);
  });

  it('寄る前の奇襲の隊が見つかり続けたら（レーダー）switch_to の方針に替える', () => {
    // 5 面の作りから護衛を 4 隻に（厚い護衛の選びを外す）した写しではなく、自動の選びを陽動＋奇襲に戻して確かめる
    const w = raidWorld(3, 0, 'auto', 2, raidSetup(5));
    w.autoPick = RAID_DOCTRINE_DECOY_STEALTH;
    raidRun(w, 120);
    expect(RAID_DOCTRINE_IDS[raidActiveDoctrine(w)]).toBe(po.auto.switchTo);
  });
});

describe('方針は夜の間に替えられる（一時停止の画面。ユーザーの決め U-A2）', () => {
  it('寄る前の隊は新しい方針の役に替わり、寄り始めた・撃っている・離れている隊はそのまま', () => {
    const w = raidWorld(3, 0, 'decoy_stealth', 1);
    raidRun(w, 30);
    expect(w.squads.map((s) => s.role)).toEqual([RAID_ROLE_DECOY, RAID_ROLE_STEALTH, RAID_ROLE_STEALTH]);
    // 隊 2 を寄り始めた段にしておく
    w.squads[2]!.phase = RAID_PH_RUN_IN;
    raidSetDoctrine(w, RAID_DOCTRINE_ENVELOP);
    raidRun(w, 1);
    expect(w.squads.map((s) => s.role)).toEqual([RAID_ROLE_FLANK, RAID_ROLE_FLANK, RAID_ROLE_STEALTH]);
    expect(w.squads[0]!.phase).toBe(RAID_PH_APPROACH);
    raidSetDoctrine(w, RAID_DOCTRINE_ASSAULT);
    raidRun(w, 1);
    expect(w.squads.slice(0, 2).map((s) => s.role)).toEqual([RAID_ROLE_ASSAULT, RAID_ROLE_ASSAULT]);
    expect(() => raidSetDoctrine(w, 9)).toThrow(/方針の番号 9/);
    // 替えた後も夜は最後まで回る
    raidRun(w, NIGHT);
    expect(w.end).not.toBe(0);
  });

  it('どの方針から どの方針へ替えても（夜の途中の 3 つの時刻で）夜は決着まで回り、魚雷の本数は合う', () => {
    for (let a = 0; a < RAID_DOCTRINE_IDS.length; a++) {
      for (let b = 0; b < RAID_DOCTRINE_IDS.length; b++) {
        if (a === b) continue;
        const at = [20, 70, 130][(a + b) % 3]!;
        const w = raidWorld(3, 1, RAID_DOCTRINE_IDS[a]!, 4);
        raidRun(w, at);
        raidSetDoctrine(w, b);
        raidRun(w, NIGHT);
        expect(w.end, `${RAID_DOCTRINE_IDS[a]} → ${RAID_DOCTRINE_IDS[b]}`).not.toBe(0);
        const left = w.boats.reduce((n, x) => n + x.torpedoesLeft, 0) + w.allies.reduce((n, x) => n + x.torpedoesLeft, 0);
        expect(w.torpedoesFired + left).toBe(w.boats.length * RAID_SETUP.torpedoCount + w.allies.length * rules.allies.torpedoes);
      }
    }
  }, 90_000);
});

describe('1 隊でもどの方針も撃つ所まで行く', () => {
  it.each(RAID_DOCTRINE_IDS.map((d) => [d]))('%s', (d) => {
    let fired = 0;
    for (const seed of SEEDS) {
      const w = raidWorld(1, 0, d, seed);
      raidRun(w, NIGHT);
      expect(w.end).not.toBe(0);
      fired += w.torpedoesFired;
    }
    // 6 夜で 12 本 × 6 のうち半分以上は撃てる。1 隊だけの強襲は別（全速で見つかり、逃げる旗艦を追う間に撃たれる＝S0 の表でも 1 夜 3 本ほど）: 撃てる夜がある、まで
    expect(fired).toBeGreaterThanOrEqual(d === 'assault' ? 12 : 36);
  });
});

describe('隊の動き', () => {
  it('僚艇は隊長艇の後ろの縦列で続き、隊長艇が沈めば次の艇が隊長艇になる', () => {
    const w = raidWorld(1, 0, 'assault', 1);
    const sq = w.squads[0]!;
    raidRun(w, 20);
    const [a, b, c] = sq.boats;
    const gap = rules.player.columnGapM;
    expect(dist(a!.state.x, a!.state.y, b!.state.x, b!.state.y)).toBeGreaterThan(gap * 0.5);
    expect(dist(a!.state.x, a!.state.y, b!.state.x, b!.state.y)).toBeLessThan(gap * 2);
    expect(dist(a!.state.x, a!.state.y, c!.state.x, c!.state.y)).toBeLessThan(gap * 4);
    a!.afloat = false;
    raidRun(w, 1);
    expect(sq.leader).toBe(1);
    expect(sq.phase).not.toBe(RAID_PH_LOST);
  });

  it('撃つ段は attack_window_s の内に終わり、撃った魚雷は隊の本数を超えない', () => {
    const w = raidWorld(1, 0, 'assault', 2);
    const sq = w.squads[0]!;
    let attackS = 0;
    raidRun(w, NIGHT, () => {
      if (sq.phase === RAID_PH_ATTACK) attackS += RAID_SETUP.stepS;
    });
    expect(attackS).toBeLessThanOrEqual(po.attackWindowS + 0.1);
    expect(sq.fired).toBeLessThanOrEqual(rules.player.boatsPerSquad * RAID_SETUP.torpedoCount);
    expect(w.torpedoesFired).toBe(sq.fired);
  });
});
