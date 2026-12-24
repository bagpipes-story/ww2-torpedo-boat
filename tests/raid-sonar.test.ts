// 殴り込みの駆逐艦の追加装備「水中聴音」（v0.13.9。core/raid-sonar。ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）:
// 命中する道の九三式が聞こえる距離の内に来たら、雷跡と同じか反対の向き（近い方）へ舵を切ってやり過ごす。くじも無敵も無い（当たれば 1 本で沈む）・自分の斉射の間は切らない・乱数を引かない・
// 海の縁へ艦首を押し付けない。面の艦は黙らせ（quiet・holdFire）、九三式を 1 本ずつ置いて見る。
import { describe, expect, it } from 'vitest';
import { RAID_TIER_CL } from '../src/core/raid-refit';
import { RAID_SONAR_SAME_TURN_S } from '../src/core/raid-sonar';
import type { RaidFx, RaidWorld } from '../src/core/raid-types';
import { stepRaidWorld } from '../src/core/raid-world';
import { launchTorpedo } from '../src/core/torpedo';
import { bearingDeg } from '../src/core/ship-ai';
import { wrapDeg180 } from '../src/core/units';
import { MUTE_FX, fitWorld, holdFire, put, quiet, run, shootType93 } from './raid-fittings-kit';

const LV = ['raid_dd_sonar', 'raid_dd_sonar_2', 'raid_dd_sonar_3'];

/** 駆逐艦 1 隻が南東から旗艦（北西）へ全速で寄る海。敵の艦は撃たない・艇は南東の角 */
function sea(ids: readonly string[], x = 9000, y = 8000, tier = 0): RaidWorld {
  const w = fitWorld(1, ids, [tier], 3);
  quiet(w);
  holdFire(w);
  put(w.ships[0]!, 1500, 1500, 90);
  const a = w.allies[0]!;
  put(a, x, y, bearingDeg(x, y, 1500, 1500), a.kit.ai.maxSpeedMps);
  a.torpedoesLeft = 0;
  return w;
}
const park = (w: RaidWorld): void => {
  for (const b of w.boats) Object.assign(b.state, { x: 11_900, y: 9900 });
};
const track = (w: RaidWorld, seconds: number): number[] => {
  const out: number[] = [];
  run(w, seconds, (v) => {
    park(v);
    out.push(v.allies[0]!.state.x, v.allies[0]!.state.y, v.allies[0]!.state.headingDeg);
  });
  return out;
};

describe('水中聴音: 舵を切るのは当たる道の魚雷だけ', () => {
  it('魚雷が無い・遠くを通る・離れていく・まだ聞こえない距離なら、買っていない艦と 1 ビットも同じ動き', () => {
    const plain = track(sea([]), 20);
    expect(track(sea(LV), 20)).toEqual(plain);
    const wide = (ids: readonly string[]): RaidWorld => {
      const w = sea(ids);
      shootType93(w, w.allies[0]!, 270, 1500, 25); // 最も近づいて 300 m より外
      return w;
    };
    const away = (ids: readonly string[]): RaidWorld => {
      const w = sea(ids);
      const a = w.allies[0]!;
      launchTorpedo(w.enemyTorpedoes[0]!, a.state.x + 300, a.state.y + 300, 135, false, false, 0, 400, 0); // 南東へ離れる
      return w;
    };
    const far = (ids: readonly string[]): RaidWorld => {
      const w = sea(ids);
      shootType93(w, w.allies[0]!, 90, 3000); // 20 秒では Lv3 の 1,600 m に入らない（後ろから追う）
      return w;
    };
    for (const [name, make] of [['遠くを通る', wide], ['離れていく', away], ['聞こえない', far]] as const) {
      const w = make(LV);
      expect(track(w, 20), name).toEqual(track(make([]), 20));
      expect(w.sonarTurns, name).toBe(0);
    }
  });
  it('雷跡と同じか反対の向きのうち、今の艦首に近い方へ切る（始まりは 1 回だけ知らせて数える）', () => {
    for (const [bearing, back] of [[300, true], [340, true], [200, false], [100, false]] as const) {
      const w = sea(['raid_dd_sonar_3']);
      const heard: number[] = [];
      (w as { fx: RaidFx }).fx = { ...MUTE_FX, onSonarTurn: (k) => void heard.push(k) };
      const a = w.allies[0]!;
      const h0 = a.state.headingDeg;
      const t = w.enemyTorpedoes[shootType93(w, a, bearing, 1500)]!;
      stepRaidWorld(w);
      const want = back ? t.headingDeg + 180 : t.headingDeg;
      expect(wrapDeg180(a.sonarHeadingDeg - want), `方位 ${bearing}`).toBeCloseTo(0, 6);
      expect(Math.abs(wrapDeg180(a.sonarHeadingDeg - h0))).toBeLessThanOrEqual(90.01);
      expect(Math.sign(wrapDeg180(a.state.headingDeg - h0))).toBe(Math.sign(wrapDeg180(a.sonarHeadingDeg - h0)));
      run(w, 5, park);
      expect([heard, w.sonarTurns]).toEqual([[0], 1]);
    }
  });
  it('当たる道の九三式 10 本（1,600 m・どの方位から）: 買っていなければ 1 本ずつ当たって沈み、Lv3 はみなかわす。Lv1 は 10 本のうち 8 本以上', () => {
    const at = [0, 20, 60, 75, 180, 210, 240, 280, 300, 330];
    const alive = (ids: readonly string[]): number =>
      at.filter((b) => {
        const w = sea(ids);
        shootType93(w, w.allies[0]!, b, 1600);
        run(w, 70, park);
        return w.allies[0]!.afloat;
      }).length;
    expect(alive([])).toBe(0);
    expect(alive(['raid_dd_sonar_3'])).toBe(10);
    expect(alive(['raid_dd_sonar'])).toBeGreaterThanOrEqual(8);
  });
});

describe('水中聴音: 残る危なさと決まり', () => {
  it('近すぎれば間に合わない: 舵を切っても当たり、九三式は今と同じく 1 本で沈める（無敵もくじも無い）', () => {
    const w = sea(['raid_dd_sonar_3']);
    const a = w.allies[0]!;
    shootType93(w, a, 240, 420);
    run(w, 20, park);
    expect([w.sonarTurns, a.afloat, a.torpedoHitsTaken, w.allyTorpedoHits]).toEqual([1, false, 1, 1]);
  });
  it('自分の斉射の間は針路を保つ（切らない）。撃ち終えれば切る', () => {
    const w = sea(['raid_dd_sonar_3'], 5500, 5000);
    const a = w.allies[0]!;
    a.torpedoesLeft = 10;
    Object.assign(a, { salvoLeft: 10, salvoCount: 10, salvoTimerS: 0, salvoHeadingDeg: a.state.headingDeg + 90, salvoSide: 1 });
    const h = a.state.headingDeg;
    shootType93(w, a, 300, 1500);
    let held = 0;
    for (let i = 0; i < 2000 && a.salvoLeft > 0; i++) {
      stepRaidWorld(w);
      park(w);
      if (a.salvoLeft === 0) break;
      held++;
      expect(a.state.headingDeg).toBeCloseTo(h, 9);
      expect(w.sonarTurns).toBe(0);
    }
    expect(held).toBeGreaterThan(20);
    run(w, 1, park);
    expect(w.sonarTurns).toBe(1);
  });
  it('どの乱数の系列も引かない（かわした夜と魚雷の無い夜で、全部の系列の次の数が同じ）', () => {
    const next = (shoot: boolean): number[] => {
      const w = sea(['raid_dd_sonar_3']);
      if (shoot) shootType93(w, w.allies[0]!, 300, 1500);
      run(w, 12, park);
      expect(w.sonarTurns).toBe(shoot ? 1 : 0);
      return Object.values(w.rng).map((r) => r.next());
    };
    expect(next(true)).toEqual(next(false));
  });
  it('海の縁へ向く転舵は外へ向かう分を捨てる（艦首を縁に押し付けて滑らない）', () => {
    // 東の縁の近くを東北東へ走る艦に西からの 1 本＝近い方の針路はほぼ真東。縁の規則が無ければ 25 秒のうち約 20 秒を縁に押し付けられて滑った
    for (const [bearing, heading] of [[270, 60], [240, 40], [330, 60]] as const) {
      const w = sea(['raid_dd_sonar_3'], 11_450, 5000);
      const a = w.allies[0]!;
      put(a, 11_450, 5000, heading, a.kit.ai.maxSpeedMps);
      shootType93(w, a, bearing, 1200);
      let max = 0;
      run(w, 25, (v) => {
        park(v);
        max = Math.max(max, a.state.x);
      });
      expect([w.sonarTurns, a.afloat], `方位 ${bearing}`).toEqual([1, true]);
      expect(max, `方位 ${bearing}`).toBeLessThan(w.setup.bounds.width - a.kit.boundsMarginM - 1);
    }
  });
  it('ほかの艦級には効かない（駆逐艦の装備だけを買った軽巡は、当たる道の九三式でも買っていない軽巡と同じ動き）', () => {
    const go = (ids: readonly string[]): number[] => {
      const w = sea(ids, 9000, 8000, RAID_TIER_CL);
      shootType93(w, w.allies[0]!, 300, 1500);
      return track(w, 30);
    };
    expect(go(LV)).toEqual(go([]));
  });
  it('後ろから追う 1 本へのよけ直しは 1 回と数える（前の転舵の終わりから RAID_SONAR_SAME_TURN_S 秒の内は続き）', () => {
    expect(RAID_SONAR_SAME_TURN_S).toBe(10);
    const w = sea(['raid_dd_sonar_3']);
    shootType93(w, w.allies[0]!, 150, 1600);
    let starts = 0;
    let held = false;
    run(w, 60, (v) => {
      park(v);
      const now = v.allies[0]!.sonarUntilS > v.nowS;
      if (now && !held) starts++;
      held = now;
    });
    expect(starts).toBeGreaterThan(3);
    expect(w.sonarTurns).toBe(1);
  });
});
