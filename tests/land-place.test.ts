// 陸の場所の表（v0.13.17。config/land-place-*・assets/land-source・land-avoid・land-shape）: 川・岬・目印・小島が、砲台・壕・斜路・崖の陰・揚陸の帯・名の字に触れない。波打ち際の線は論理の縁から決めた幅の内。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { avoidGap, pointAllowed } from '../src/assets/land-avoid';
import { coastSpans } from '../src/assets/land-border';
import { LandLooks } from '../src/assets/land-looks';
import { LAND_MARKS } from '../src/assets/land-mark';
import { LandShape } from '../src/assets/land-shape';
import { landLines, landShores } from '../src/assets/land-source';
import { gameData } from '../src/config/game-data';
import { LAND_CALM_WANDER_M, LAND_GUN_CLEAR_M } from '../src/config/land-art-config';
import { LAND_PLACES } from '../src/config/land-place-config';
import { buildWorldSetup } from '../src/systems/world-setup';
import { CellRng } from '../src/assets/land-noise';
import { allCoasts, bakerOf, coastOf, finish, LAND_MISSIONS } from './land-kit';

const COASTS = allCoasts();
const shapeOf = (s: (typeof COASTS)[number]['shores'][number]): LandShape => new LandShape(s, new LandLooks(s.place, s.period));

describe('場所の表', () => {
  it('岸のある任務の岸は、どれも表に自分の行がある（既定の絵に落ちない）。岸の無い任務は空', () => {
    for (const c of COASTS) for (const s of c.shores) expect(LAND_PLACES[c.id]?.[s.north ? 'north' : 'south'], `${c.id} ${s.key}`).toBe(s.place);
    for (const id of ['us_01', 'us_02', 'jp_05', 'jp_06']) expect(landShores(buildWorldSetup(gameData, id, {}))).toEqual([]);
    expect(Object.keys(LAND_PLACES).sort()).toEqual([...LAND_MISSIONS].sort());
  });
  it('ふつうの夜の川・岬・目印は表のとおり全部描かれ、よける物から離れている（ハードで増えた砲台の近くの物だけは描かない）', () => {
    for (const c of COASTS) for (const s of c.shores) {
      const shape = shapeOf(s), at = `${c.id} ${s.north ? 'n' : 's'}`;
      if (!c.hard) {
        expect(shape.rivers.length, at).toBe((s.place.rivers ?? []).length);
        expect(shape.points.length, at).toBe((s.place.points ?? []).length);
      }
      shape.rivers.forEach((r, k) => {
        for (let d = 0; d < 460; d += 8) for (const a of s.avoid) expect(avoidGap(a, shape.riverMid(k, d), d, s.period) - shape.riverHalf(k, d), `${at} 川 ${r.x} d ${d} ${a.kind}`).toBeGreaterThan(0);
      });
      for (const p of shape.points) expect(pointAllowed(s.avoid, p.x, p.halfM, s.period), `${at} 岬 ${p.x}`).toBe(true);
      for (const m of s.place.marks ?? []) for (const a of s.avoid) for (let i = 0; i < 24; i++) {
        const q = (i / 24) * 6.283, [x, d] = [m.x + Math.cos(q) * m.rM * 1.3, m.d + Math.sin(q) * m.rM * 1.3];
        if (LAND_MARKS[m.id].clear(m, x - m.x, d - m.d)) expect(avoidGap(a, x, d, s.period), `${at} 目印 ${m.id} ${m.x} ${a.kind}`).toBeGreaterThan(0);
      }
      for (const m of s.place.marks ?? []) for (const a of s.avoid) expect(avoidGap(a, m.x, m.d, s.period), `${at} 目印 ${m.id} ${m.x} ${a.kind}`).toBeGreaterThan(0);
      for (const q of s.place.islets ?? []) {
        expect(q.d - q.rM * 1.3, at).toBeGreaterThan(20); // 海域の縁の外（艇は行けない）
        expect(s.gaps.some((g) => q.x > g.x0 && q.x < g.x1), at).toBe(true);
      }
    }
  });
  it('波打ち際の揺れは陸の側 0〜30 m・岩の岬だけ海の側 5 m まで。砲台の前・揚陸の帯・斜路・崖の陰は抑える', () => {
    for (const c of COASTS) for (const s of c.shores) {
      const w = shapeOf(s).wander;
      expect(Math.min(...w), c.id).toBeGreaterThanOrEqual(-5);
      expect(Math.max(...w), c.id).toBeLessThanOrEqual(30);
      expect(Math.max(...w) - Math.min(...w), c.id).toBeGreaterThan(18); // まっすぐでない
      for (let i = 0; i < w.length; i++) for (const a of s.avoid) {
        if (a.kind === 'label' || a.kind === 'cave' || (a.kind === 'gun' && a.d - a.hd > 40) || Math.abs(i * 4 - a.x) > a.hw) continue;
        expect(w[i], `${c.id} ${a.kind} x ${i * 4}`).toBeLessThanOrEqual(LAND_CALM_WANDER_M[a.kind] + 1e-4);
      }
    }
  });
  it('よける物: us_03 は 75 mm の 62 m・us_07 は 21 cm の 160 m（ハードは全門）、jp_01 と jp_04 は揚陸の帯と字、jp_03 は壕 3 と斜路 3 と崖の陰 1', () => {
    const kinds = (id: string, hard = false, k = 0): string[] => coastOf(id, hard).shores[k]!.avoid.map((a) => a.kind).sort();
    expect(kinds('us_03')).toEqual(['gun', 'label']);
    expect(kinds('us_03', true)).toEqual(['gun', 'gun', 'label']);
    expect(kinds('us_07', true)).toEqual(['gun', 'gun', 'gun', 'label']);
    expect(coastOf('us_03').shores[0]!.avoid.find((a) => a.kind === 'gun')).toMatchObject({ x: 4600, d: 60, hw: LAND_GUN_CLEAR_M.field });
    expect(coastOf('us_07').shores[0]!.avoid.find((a) => a.kind === 'gun')).toMatchObject({ x: 1600, d: 600, hw: LAND_GUN_CLEAR_M.heavy });
    for (const id of ['jp_01', 'jp_04']) expect(kinds(id)).toEqual(['label', 'label', 'landing']);
    expect(kinds('jp_03')).toEqual(['cave', 'cave', 'cave', 'label', 'slip', 'slip', 'slip']);
    expect(kinds('jp_03', false, 1)).toEqual(['cover', 'label']);
  });
});

it('入れるように見える広い水は無い: 縁から 32 m の川は 30 m まで・水道の岬は、陸の始まる点から 84 m の内で縁のそば（30 m）まで来る', () => {
  for (const c of COASTS) for (const s of c.shores) {
    const shape = shapeOf(s), row = new Float32Array(shape.wander.length);
    shape.rivers.forEach((r, k) => expect((2 * shape.riverHalf(k, 32)) / 0.9, `${c.id} 川 ${r.x}`).toBeLessThanOrEqual(30));
    shape.row(30, row, 0);
    for (const g of s.gaps) for (const [x, dir] of [[g.x0, -1], [g.x1, 1]] as const) if (x > 0 && x < s.width) for (const m of [84, 100, 120]) expect(row[Math.round((x + dir * m) / 4)], `${c.id} 岬 ${x} ${m}`).toBeGreaterThan(0);
  }
});

describe('岸の線の区間（着弾の土煙と、海域の縁の線）', () => {
  it('陸の区間は data のまま: us_04 は北 1 本・南は水道の両側。縁の外へ続く側だけ伸びる', () => {
    const s = buildWorldSetup(gameData, 'us_04', {});
    expect(landLines(s, 1800)).toEqual([{ y: 0, x0: -1800, x1: 7800, north: true }, { y: 4000, x0: -1800, x1: 700, north: false }, { y: 4000, x0: 1900, x1: 7800, north: false }]);
    expect(landLines(buildWorldSetup(gameData, 'us_05', {}), 1800)).toEqual([{ y: 0, x0: -1800, x1: 8300, north: true }, { y: 4000, x0: 4800, x1: 8300, north: false }]);
    expect(landLines(buildWorldSetup(gameData, 'us_01', {}), 1800)).toEqual([]);
  });
  it('縁の線は岸の絵のある所では引かず、水道では丸い岬の描いた端まで続く', () => {
    expect(coastSpans(buildWorldSetup(gameData, 'us_03', {}))).toEqual([{ y: 2500, x0: 0, x1: 6000, north: false }]);
    const [, w, e] = coastSpans(buildWorldSetup(gameData, 'us_04', {}));
    expect(w!.x1).toBeLessThan(700);
    expect(w!.x1).toBeGreaterThan(620); // 陸の始まる論理の点のすぐ近くから（前は 540・2,060 まで海の真ん中で線が切れた）
    expect(e!.x0).toBeGreaterThan(1900);
    expect(e!.x0).toBeLessThan(1990);
    expect(readFileSync('src/scenes/mission-scene.ts', 'utf8')).toContain('drawSea(this, m.bounds, coastSpans(w.setup));');
  });
});

it('陸の絵のファイルは 300 行以下・Math.random と phaser の値を使わない（Phaser に触るのは land-art と systems だけ）', () => {
  const files = [...readdirSync('src/assets').filter((f) => f.startsWith('land-')).map((f) => `src/assets/${f}`), ...readdirSync('src/config').filter((f) => f.startsWith('land-')).map((f) => `src/config/${f}`), 'src/systems/land-fx.ts'];
  expect(files.length).toBeGreaterThan(40);
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    expect(s.split('\n').length - 1, f).toBeLessThanOrEqual(300);
    expect(s, f).not.toMatch(/Math\.random|import Phaser from/);
    if (f.startsWith('src/assets/') && !f.endsWith('land-art.ts')) expect(s, f).not.toMatch(/from 'phaser'|document\./);
  }
});

it('椰子の農園（jp_01）は 3 区画だけ・向きがちがう。植えた点に 1 本ずつで、2 割ほど抜け、列は岸に平行でない', () => {
  const s = coastOf('jp_01').shores[0]!, marks = (s.place.marks ?? []).filter((m) => m.id === 'coconutRows'), b = bakerOf(coastOf('jp_01'), 0);
  finish(b.prepare());
  expect(marks).toHaveLength(3);
  expect(new Set(marks.map((m) => m.rot)).size).toBe(3);
  for (const m of marks) {
    const p = LAND_MARKS.coconutRows.passes!(m, b.zones).find((q) => q.id.startsWith('coco-palm'))!, at: [number, number][] = [], r = new CellRng(1);
    for (let x = m.x - 260; x < m.x + 260; x += p.cell) for (let d = 20; d < 340; d += p.cell) if (p.rule(x, d, d, r)) at.push([x, d]);
    const full = (Math.PI * 0.9 * m.rM * m.rM * 0.46) / (24 * 19);
    expect(at.length / full, `${m.x}`).toBeGreaterThan(0.6);
    expect(at.length / full, `${m.x}`).toBeLessThan(1.15);
    const near = at.map(([x, d], i) => Math.min(...at.filter((_, k) => k !== i).map(([x1, d1]) => Math.hypot(x - x1, d - d1))));
    expect(near.reduce((a, v) => a + v, 0) / near.length).toBeGreaterThan(15);
    expect(at.every(([, d]) => d > 30)).toBe(true); // 浜に掛からない
  }
});
