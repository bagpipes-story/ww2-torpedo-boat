// 殴り込みの編成の画面の「波状攻撃」の図（v0.13.13。core/raid-plan の波の線・ui/raid-menu-waves の幾何）: 夜の世界（core/raid-waves）と同じ波の割り振りと撃つ方位・距離・包囲連携と紛れない形
// （手前だけ・波が前後・1 列目は遠めで撃って斜めに煙を引いて離れる・後ろの波は煙の間を抜けて扇で近く）・画面の中・動きの順。
import { describe, expect, it } from 'vitest';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { RAID_MENU_SEA, RAID_MENU_WAVES as V, RAID_MENU_WAVE_MS as MS, raidMenuFieldRect } from '../src/config/raid-menu-config';
import { RAID_DOCTRINE_DECOY_STEALTH, RAID_DOCTRINE_ENVELOP, RAID_DOCTRINE_WAVES } from '../src/core/raid-data';
import { raidPlanLanes } from '../src/core/raid-plan';
import { wrapDeg180 } from '../src/core/units';
import { raidStageSetup } from '../src/systems/raid-setup';
import { curveAt, raidFleetPlan } from '../src/ui/raid-menu-plan';
import { raidPlanLift, raidPlanLifted, raidWaveBadges, raidWaveCurves, raidWaveCycle, raidWaveRunner, raidWaveSmoke, raidWaveSmokes } from '../src/ui/raid-menu-waves';
import { raidRun, raidWorld } from './raid-kit';

const RULES = validateRaid(gameData);
const wv = RULES.doctrines.waves;
const S = RULES.player.squadsMax;
const lanesOf = (n: number, d = RAID_DOCTRINE_WAVES) => raidPlanLanes(d, n, RULES.doctrines.auto.decoyMinSquads, wv);
const planOf = (W: number, stage: number) => {
  const sg = raidStageSetup(gameData, RULES, stage);
  const r = sg.kits.map((k) => getEnemyRecord(gameData, k.enemyId));
  return raidFleetPlan(W, sg.stationBearingDeg, sg.stationRangeM, r.map((x) => x.length_m), r.map((x) => x.beam_m));
};
const at = (W: number, stage: number, n: number) => {
  const lanes = lanesOf(n);
  const plan = raidPlanLifted(planOf(W, stage), raidPlanLift(lanes));
  return { lanes, plan, cs: raidWaveCurves(plan, lanes) };
};
const EDGE = [1280, 1400, 1560, 1584];
const STAGES = [1, 2, 4, 6, 7, 9, 10, 14, 18, 24];

describe('波の線（core/raid-plan）', () => {
  it('夜の世界の割り振りと同じ: 波ごとの隊の数と、撃つ方位（味方の側の真ん中から）の並び（1 隊の後ろの波は左右どちらか）・撃つ距離', () => {
    for (let n = 2; n <= S; n++) {
      const w = raidWorld(n, 0, 'waves', 1);
      raidRun(w, 0.1);
      const lanes = lanesOf(n);
      const waves = Math.max(...w.squads.map((q) => q.wave)) + 1;
      expect(Math.max(...lanes.map((l) => l.order)) + 1, `${n} 隊`).toBe(waves);
      for (let k = 0; k < waves; k++) {
        const mine = lanes.filter((l) => l.order === k).map((l) => l.offDeg);
        const night = w.squads.filter((q) => q.wave === k).map((q) => wrapDeg180(q.sideDeg - w.waveAxisDeg)).sort((a, b) => a - b);
        expect(mine.length, `${n} 隊の波 ${k + 1}`).toBe(night.length);
        mine.forEach((d, i) => expect(d, `${n} 隊の波 ${k + 1}`).toBeCloseTo(night.length === 1 ? Math.abs(night[0]!) : night[i]!, 6));
      }
      for (const l of lanes) expect([l.role, l.rangeM, l.far]).toEqual(l.order === 0 ? ['front', wv.frontFireRangeM, false] : ['fan', wv.fireRangeM, false]);
    }
  });
  it('1 隊だけの夜は奇襲の線（陽動＋奇襲の 1 隊と同じ）・ほかの方針の線に波の役は無い', () => {
    expect(lanesOf(1)).toEqual(lanesOf(1, RAID_DOCTRINE_DECOY_STEALTH));
    expect(lanesOf(1)[0]!.role).toBe('stealth');
    for (let n = 1; n <= S; n++) for (const d of [0, 1, 2]) expect(raidPlanLift(lanesOf(n, d))).toBe(0);
  });
});

describe('波の図（ui/raid-menu-waves）', () => {
  it('手前だけ: どの線も艦隊の下の端より手前・画面の内・艦にかからない。包囲連携は同じ隊の数で向こう側にも線がある', () => {
    const o = { x: 0, y: 0, deg: 0 };
    for (const W of EDGE) for (const stage of STAGES) for (let n = 2; n <= S; n++) {
      const { plan, cs } = at(W, stage, n);
      const f = raidMenuFieldRect(W);
      expect(plan.y0, `${W} ${stage} 面`).toBeGreaterThanOrEqual(RAID_MENU_SEA.top - 4); // 寄せた艦隊は上の段のボタンにかからない
      for (const c of cs) for (const p of c.turn ? [c.p, c.turn] : [c.p]) for (let t = 0; t <= 1.001; t += 0.05) {
        curveAt(p, t, o);
        expect(o.y > plan.y1 && o.y <= RAID_MENU_SEA.bottom && o.x > f.x && o.x < W - 24, `${W} ${stage} 面 ${n} 隊 ${o.x.toFixed(0)},${o.y.toFixed(0)}`).toBe(true);
      }
      for (const b of raidWaveBadges(cs)) expect(b.x - V.badgeR > f.x && b.y + V.badgeR < RAID_MENU_SEA.bottom).toBe(true);
      for (const m of raidWaveSmokes(cs)) expect(m.x - m.w / 2 > f.x && m.x + m.w / 2 < W).toBe(true);
    }
    expect(lanesOf(4, RAID_DOCTRINE_ENVELOP).some((l) => l.far)).toBe(true);
  });
  it('波は前後に並ぶ: 後ろの波ほど手前から出て、1 列目より旗艦の近くで撃つ・番号は 1 から縦に並び重ならない', () => {
    for (const W of EDGE) for (const stage of STAGES) for (let n = 2; n <= S; n++) {
      const { cs } = at(W, stage, n);
      const row = raidWaveBadges(cs);
      expect(row.map((b) => b.n)).toEqual(row.map((_, i) => i + 1));
      for (let i = 1; i < row.length; i++) {
        expect(row[i]!.y - row[i - 1]!.y).toBeGreaterThanOrEqual(2 * V.badgeR);
        expect(row[i]!.x).toBe(row[0]!.x);
      }
      const front = cs.filter((c) => c.turn);
      const fan = cs.filter((c) => !c.turn);
      expect(Math.max(...fan.map((c) => c.p[3][1]))).toBeLessThan(Math.min(...front.map((c) => c.p[3][1])) - 30);
      const smokes = raidWaveSmokes(cs);
      expect(smokes.length).toBe(front.length); // 1 列目の隊ごとに 1 本・みな同じ向きの斜め
      for (const m of smokes) {
        expect(m.deg).toBeGreaterThan(15);
        expect(m.deg).toBeCloseTo(smokes[0]!.deg, 6);
        for (const c of fan) expect(c.p[0][1] > m.y - V.bandH / 2 && c.p[3][1] < m.y).toBe(true); // 後ろの波は煙より手前から出て、向こうで撃つ
      }
      for (const c of front) {
        expect(c.p[0][0]).toBe(c.p[3][0]); // 平行に真っ直ぐ
        expect(c.turn![3][0]).toBeGreaterThan(c.p[3][0] + 30); // そろって艦尾の側（右）へ
        expect((c.turn![3][1] - c.p[3][1]) / (c.turn![3][0] - c.p[3][0])).toBeCloseTo(V.slant, 6); // 斜め手前へ離れる
      }
    }
  });
  it('撃つ所は data の方位と距離（艦にかからない所は waves の縮尺どおり）: 1 面の 1 列目 2,000 m・後ろの波の真ん中 1,250 m・45° の扇は左右対称', () => {
    const { plan, cs } = at(1280, 1, S);
    const fan = cs.filter((c) => c.lane.order === 1);
    expect(fan.map((c) => c.lane.offDeg)).toEqual([-wv.spreadDeg, 0, wv.spreadDeg]);
    expect(fan[1]!.p[3][0]).toBeCloseTo(plan.fx, 6);
    expect(fan[1]!.p[3][1] - plan.fy).toBeCloseTo(wv.fireRangeM * V.ky, 6);
    const side = Math.sin((wv.spreadDeg * Math.PI) / 180) * wv.fireRangeM * V.kx;
    expect([fan[0]!.p[3][0] - plan.fx, fan[2]!.p[3][0] - plan.fx]).toEqual([expect.closeTo(-side, 6), expect.closeTo(side, 6)]);
    expect(cs[1]!.p[3][1] - plan.fy).toBeCloseTo(wv.frontFireRangeM * V.ky, 6);
  });
  it('斜めの傾きは夜の角度（data の cross_deg）を図の縮尺で見た傾きと同じ', () => {
    const a = (wv.crossDeg * Math.PI) / 180;
    expect(V.slant).toBeCloseTo((Math.cos(a) * V.ky) / (Math.sin(a) * V.kx), 1);
  });
  it('動き: 後ろの波は前の波が行くまで列で待ち、1 列目が煙を引いた後に抜ける。1 回りの終わりにはみな消え、煙は base へ戻る', () => {
    const { cs } = at(1280, 1, S);
    const o = { x: 0, y: 0, deg: 0 };
    const cycle = raidWaveCycle(3);
    const [a, b, c] = [cs[0]!, cs[3]!, cs[6]!];
    raidWaveRunner(b, MS.gap * 0.9, o);
    expect([o.x, o.y]).toEqual([b.p[0][0], b.p[0][1]]);
    raidWaveRunner(a, MS.front + MS.turn * 0.8, o);
    expect(o.x).toBeGreaterThan(a.p[3][0] + 20);
    let passed = 0;
    for (let t = 0; t < cycle && passed === 0; t += 10) {
      raidWaveRunner(b, t, o);
      if (o.y < a.p[3][1]) passed = t;
    }
    expect(passed).toBeGreaterThan(MS.front + MS.turn * 0.5);
    expect(raidWaveRunner(c, 2 * MS.gap + MS.fan * 0.5, o)).toBe(1);
    for (const x of cs) expect(raidWaveRunner(x, cycle - 1, o)).toBe(0);
    expect([raidWaveSmoke(0, cycle), raidWaveSmoke(MS.front + MS.turn, cycle), raidWaveSmoke(cycle, cycle)]).toEqual([V.smokeA, V.smokeMaxA, V.smokeA]);
  });
});
