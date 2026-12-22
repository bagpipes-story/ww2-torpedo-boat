// v0.13.1 IP7-2b（見直しの指摘）: 傷んだ護衛（中破・大破）が位置の少し後ろに落ち着く（core/raid-damage の raidLaggingSpeedMps・core/raid-enemy の cruiseOrders）。
// IP7-2a の仕組みは位置の遊び（station_slack_m）の内で旗艦の速さをそのまま命じたので、倍率で遅れて遊びの縁を出る → 位置へ戻る速さで追い付く → また遅れる、を 2〜3 秒ごとに繰り返した
// （60 秒に遊びの縁を 25〜68 回またぎ、速さが 8〜22 kt で脈打ち、針路の向きが 30〜100 回替わった＝無傷の護衛は 4〜9 回）。今は旗艦の速さ ＋ 旗艦の針路に沿った後ろへの遅れ × gain を命じる
// ＝倍率を掛けた後に旗艦と同じ速さになる所（遅れ = 旗艦の速さ × (1/倍率 − 1) ÷ gain）で止まる。倍率 1（傷みなし・小破・8 つとも 1 の data）は今までどおり旗艦の速さ＝1 ビットも同じ。
// 倍率は data の写し（tests/raid-damage-kit の ON＝敵は設計の値・味方は別の値）で見る＝今の data/raid.json の値に依らない。
import { describe, expect, it } from 'vitest';
import { validateRaid } from '../src/config/raid-data';
import { raidLaggingSpeedMps } from '../src/core/raid-damage';
import { RAID_FLAGSHIP, type RaidShip, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';
import { OFF_SIDE, ON_ENEMY, damageDataWith, damageWorld, hitsFor, parkBoats, stationLag, steps } from './raid-damage-kit';

const wrap180 = (d: number): number => ((d + 540) % 360) - 180;

/** 面で一番遅い護衛（8 面の妙高型・22 面の扶桑型＝24.7 kt × 0.65 が 16 kt の艦隊にやっと届く） */
function slowest(w: RaidWorld): RaidShip {
  let e = w.ships[1]!;
  for (const s of w.ships) if (s.index !== RAID_FLAGSHIP && s.ai.maxSpeedMps < e.ai.maxSpeedMps) e = s;
  return e;
}

/** 傷んだ護衛 e を settleS ＋ 30 秒追う（艇は遠い角＝旗艦は巡航のまま）。落ち着いた後の 30 秒の速さと遅れ・遊びの縁のまたぎ・針路の向きの替わり（e と無傷の護衛 c） */
function follow(w: RaidWorld, e: RaidShip, settleS: number): { speeds: number[]; lags: number[]; crossings: number; turnsE: number; turnsC: number } {
  const f = w.ships[RAID_FLAGSHIP]!;
  const c = w.ships.find((s) => s.index !== RAID_FLAGSHIP && s !== e)!;
  const slack = w.setup.rules.enemy.stationSlackM;
  const out = { speeds: [] as number[], lags: [] as number[], crossings: 0, turnsE: 0, turnsC: 0 };
  let inside = true;
  let lastE = 0;
  let lastC = 0;
  let hE = e.state.headingDeg;
  let hC = c.state.headingDeg;
  steps(w, Math.round((settleS + 30) / w.setup.stepS), (x) => {
    parkBoats(x);
    expect([f.aiState.mode, e.aiState.mode, f.aiState.desiredSpeedMps]).toEqual(['cruise', 'cruise', f.ai.cruiseSpeedMps]);
    const lag = stationLag(x, e);
    if (lag <= slack !== inside) out.crossings++;
    inside = lag <= slack;
    const dE = wrap180(e.state.headingDeg - hE);
    const dC = wrap180(c.state.headingDeg - hC);
    hE = e.state.headingDeg;
    hC = c.state.headingDeg;
    if (dE * lastE < 0) out.turnsE++;
    if (dC * lastC < 0) out.turnsC++;
    if (dE !== 0) lastE = dE;
    if (dC !== 0) lastC = dC;
    expect(stationLag(x, c)).toBeLessThan(1); // 無傷の護衛は位置の上
    if (x.nowS < settleS) return;
    out.speeds.push(e.state.speedMps);
    out.lags.push(lag);
  });
  return out;
}

describe('raidLaggingSpeedMps（旗艦の速さ ＋ 旗艦の針路に沿った後ろへの遅れ × gain。0 〜 最大速力）', () => {
  it('位置が真後ろ（遅れ 0）なら旗艦の速さ・後ろへ遅れていれば速く・前に出ていれば遅く・横のずれは数えない・0 と最大速力で止まる', () => {
    // 旗艦の針路 0°＝北（y が減る向き）。ex・ey は 位置 − 自分
    expect(raidLaggingSpeedMps(6, 0, 0, 0, 0.05, 18)).toBe(6);
    expect(raidLaggingSpeedMps(6, 0, 0, -60, 0.05, 18)).toBeCloseTo(9, 9); // 位置が 60 m 前＝自分が後ろ
    expect(raidLaggingSpeedMps(6, 0, 0, 60, 0.05, 18)).toBeCloseTo(3, 9); // 位置が 60 m 後ろ＝自分が前に出ている
    expect(raidLaggingSpeedMps(6, 0, 80, 0, 0.05, 18)).toBeCloseTo(6, 9); // 真横のずれは速さを変えない
    expect(raidLaggingSpeedMps(6, 90, 60, 0, 0.05, 18)).toBeCloseTo(9, 9); // 旗艦の針路 90°＝東（x が増える向き）
    expect(raidLaggingSpeedMps(6, 0, 0, 200, 0.05, 18)).toBe(0); // 後ろへは進まない
    expect(raidLaggingSpeedMps(6, 0, 0, -1000, 0.05, 18)).toBe(18);
  });
});

describe('傷んだ護衛は位置の少し後ろに落ち着く（速さが脈打たない）', () => {
  it.each([[1, 0.5, 2, 90], [1, 0.25, 2, 90], [3, 0.25, 1, 90], [8, 0.25, -1, 90], [22, 0.25, -1, 150]] as const)(
    '%i 面・船体 %f の護衛: 落ち着いた後の 30 秒は速さがほぼ一定で旗艦と同じ・遅れは 旗艦の速さ × (1/倍率 − 1) ÷ gain の近く・遊びの縁をまたがない・無傷の護衛より針路を振らない',
    (stage, hull, pick, settleS) => {
      const w = damageWorld(stage, true, 1, [], 3);
      const e = pick < 0 ? slowest(w) : w.ships[pick]!;
      e.hullHp = e.kit.hullHp * hull;
      const en = w.setup.rules.enemy;
      const fleet = w.setup.stage.fleetSpeedMps;
      const factor = ON_ENEMY[hull <= 0.25 ? 'heavy_speed' : 'medium_speed'];
      const want = (fleet * (1 / factor - 1)) / en.stationGainPerS;
      expect(e.ai.maxSpeedMps * factor, '大破でも艦隊の速さに届く（V-G11）').toBeGreaterThanOrEqual(fleet);
      const r = follow(w, e, settleS);
      expect(r.speeds.length).toBeGreaterThan(600);
      const mean = r.speeds.reduce((a, b) => a + b, 0) / r.speeds.length;
      const sd = Math.sqrt(r.speeds.reduce((a, b) => a + (b - mean) * (b - mean), 0) / r.speeds.length);
      expect(r.crossings, '遊びの縁のまたぎ').toBe(0);
      expect(sd, '落ち着いた後の 30 秒の速さの標準偏差 m/s').toBeLessThan(fleet * 0.02);
      expect(Math.abs(mean - fleet), '旗艦と同じ速さ（列から落ちない）').toBeLessThan(fleet * 0.02);
      // 遅れは見える（式の 0.7 倍より後ろ）が、遊びの内（式の 1.3 倍より前）
      expect(want).toBeLessThan(en.stationSlackM);
      expect(Math.min(...r.lags)).toBeGreaterThan(want * 0.7);
      expect(Math.max(...r.lags)).toBeLessThan(Math.min(want * 1.3, en.stationSlackM));
      expect(r.turnsE, '針路の向きの替わり（無傷の護衛と同じ程度）').toBeLessThanOrEqual(r.turnsC + 2);
      // 8 つとも 1 の写しでは遅れない
      const off = damageWorld(stage, false, 1, [], 3);
      const oe = off.ships[e.index]!;
      oe.hullHp = oe.kit.hullHp * hull;
      steps(off, Math.round(20 / off.setup.stepS), (x) => expect(stationLag(x, oe)).toBeLessThan(1));
    },
    60_000,
  );
  it('旗艦の方が遅い時（旗艦 大破・護衛 中破）も位置の後ろに落ち着く（位置を追い越して引き返さない）', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const f = w.ships[RAID_FLAGSHIP]!;
    const e = w.ships[2]!;
    e.hullHp = e.kit.hullHp * 0.5;
    f.hitsTaken = hitsFor(f.kit.hitsToSink, 0.75);
    const en = w.setup.rules.enemy;
    let far = 0;
    let off = 0;
    const tail: number[] = [];
    steps(w, Math.round(70 / w.setup.stepS), (x) => {
      parkBoats(x);
      far = Math.max(far, stationLag(x, e));
      off = Math.max(off, Math.abs(wrap180(e.state.headingDeg - f.state.headingDeg)));
      if (x.nowS >= 40) tail.push(stationLag(x, e));
    });
    const flag = w.setup.stage.fleetSpeedMps * ON_ENEMY.heavy_speed;
    const want = (flag * (1 / ON_ENEMY.medium_speed - 1)) / en.stationGainPerS; // 約 20 m
    expect(f.state.speedMps).toBe(flag);
    expect(far).toBeLessThan(en.stationSlackM);
    expect(off, '旗艦の針路からのずれ°').toBeLessThan(10);
    expect(Math.min(...tail)).toBeGreaterThan(want * 0.6);
    expect(Math.max(...tail)).toBeLessThan(want * 1.4);
  });
  it('位置より 90 m 前に出た大破の護衛は旗艦より遅く走って位置を待つ（遊びを出ない・引き返さない）', () => {
    const w = damageWorld(1, true, 1, [], 3);
    const f = w.ships[RAID_FLAGSHIP]!;
    const e = w.ships[2]!;
    e.hullHp = e.kit.hullHp * 0.25;
    const en = w.setup.rules.enemy;
    steps(w, Math.round(8 / w.setup.stepS), parkBoats);
    // 旗艦の針路の向きへ、位置より 90 m 前に置く（式の落ち着く遅れ 約 66 m より遠い＝距離で速さを足す規則なら前へ逃げて遊びを出る）
    const a = ((f.aiState.patrolHeadingDeg + e.stationBearingDeg) * Math.PI) / 180;
    const h = (f.state.headingDeg * Math.PI) / 180;
    e.state.x = f.state.x + Math.sin(a) * e.stationRangeM + Math.sin(h) * 90;
    e.state.y = f.state.y - Math.cos(a) * e.stationRangeM - Math.cos(h) * 90;
    let far = 0;
    let off = 0;
    let slowest = Infinity;
    steps(w, Math.round(60 / w.setup.stepS), (x) => {
      parkBoats(x);
      far = Math.max(far, stationLag(x, e));
      off = Math.max(off, Math.abs(wrap180(e.state.headingDeg - f.state.headingDeg)));
      slowest = Math.min(slowest, e.state.speedMps);
    });
    expect(far).toBeLessThan(en.stationSlackM);
    expect(off).toBeLessThan(10);
    expect(slowest).toBeLessThan(f.state.speedMps * 0.5); // 位置を待つ間は旗艦よりずっと遅い
    // 終わりは位置の後ろ（旗艦の針路に沿った遅れが正）で式の近く
    const hh = (f.state.headingDeg * Math.PI) / 180;
    const aa = ((f.aiState.patrolHeadingDeg + e.stationBearingDeg) * Math.PI) / 180;
    const along = (f.state.x + Math.sin(aa) * e.stationRangeM - e.state.x) * Math.sin(hh) - (f.state.y - Math.cos(aa) * e.stationRangeM - e.state.y) * Math.cos(hh);
    const want = (w.setup.stage.fleetSpeedMps * (1 / ON_ENEMY.heavy_speed - 1)) / en.stationGainPerS;
    expect(along).toBeGreaterThan(want * 0.7);
    expect(along).toBeLessThan(want * 1.3);
  });
  it('敵の表だけ効かせた写し（味方は 8 つとも 1）でも落ち着く＝護衛の規則は敵の表の倍率を読む', () => {
    const data = damageDataWith((d) => {
      d['enemy'] = { ...ON_ENEMY };
      d['allies'] = { ...OFF_SIDE };
    });
    const w = createRaidWorld(buildRaidSetup(data, 1, validateRaid(data)), raidForceOf(1, 0, 'auto'), 3);
    const e = w.ships[2]!;
    e.hullHp = e.kit.hullHp * 0.25;
    const r = follow(w, e, 60);
    const want = (w.setup.stage.fleetSpeedMps * (1 / ON_ENEMY.heavy_speed - 1)) / w.setup.rules.enemy.stationGainPerS;
    expect(r.crossings).toBe(0);
    expect(Math.max(...r.lags)).toBeLessThan(want * 1.3);
  });
});
