// v0.13.2: 礁と浅瀬の絵（config/shoal-art-config・assets/shoal-shape・shoal-art）。
// 一番大事な約束: 絵は座礁の長方形（core/shallows）を必ず全部覆う＝安全に見えて座礁する所が無い。不揃いな縁は外側へだけ出て、余白の外では透明（切れ目が見えない）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shoalJob, shoalPixels, shoalPlanOf, type ShoalPixels, type ShoalPlan } from '../src/assets/shoal-shape';
import {
  ART_SEED_SHOAL, SHOAL_ART_PX_PER_M, SHOAL_BED_DEPTH, SHOAL_COLORS, SHOAL_DAY_TINT, SHOAL_EDGE_OUT_M, SHOAL_EDGE_WOBBLE_M, SHOAL_FOAM_DEPTH, SHOAL_KIND_BY_LABEL, SHOAL_PAD_M, SHOAL_REEF_LOOKS, SHOAL_TINT,
} from '../src/config/shoal-art-config';
import { DAY_SEA_COLOR } from '../src/config/dawn-config';
import { SEA_ART_DEPTH } from '../src/config/sea-art-config';
import { gameData, getPrototypeMission } from '../src/config/game-data';

type Case = { id: string; i: number; plan: ShoalPlan; copies: number; rectX: number };
const MISSIONS = ['us_01', 'us_02', 'us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04', 'jp_05', 'jp_06'];
const CASES: Case[] = MISSIONS.flatMap((id) => {
  const m = getPrototypeMission(gameData, id);
  return m.shallows.map((r, i) => ({ id, i, rectX: r.x, ...shoalPlanOf(r, m.bounds, m.coast !== null) }));
});
const K = SHOAL_ART_PX_PER_M;
const cache = new Map<string, ShoalPixels>();
function px(c: Case): ShoalPixels {
  const key = `${c.id}/${c.i}`;
  let v = cache.get(key);
  if (!v) cache.set(key, (v = shoalPixels(c.plan, K, ART_SEED_SHOAL + c.i)));
  return v;
}

describe('礁と浅瀬の絵（v0.13.2）', () => {
  it('浅瀬のある任務は 6 つ・7 か所で、名はみな表にある（表に無い名は礁の絵になる）', () => {
    expect(CASES.map((c) => `${c.id}:${c.plan.kind}`)).toEqual(['us_01:reef', 'us_02:shoal', 'us_03:shore', 'us_04:reef', 'us_04:reef', 'us_07:flat', 'jp_06:reef']);
    for (const id of MISSIONS) for (const r of getPrototypeMission(gameData, id).shallows) expect(Object.keys(SHOAL_KIND_BY_LABEL), id).toContain(r.label);
  });

  it('縁の揺れは外への余白より小さく、余白の中に収まる', () => {
    expect(SHOAL_EDGE_WOBBLE_M).toBeLessThan(SHOAL_EDGE_OUT_M);
    expect(SHOAL_EDGE_OUT_M + SHOAL_EDGE_WOBBLE_M).toBeLessThan(SHOAL_PAD_M);
  });

  it.each(CASES.map((c) => [`${c.id}#${c.i}`, c] as const))('%s: 座礁の長方形の中はどこも底の絵か寄せ波が見える（縁の上も）', (_n, c) => {
    const p = px(c);
    let min = 255;
    for (let y = Math.ceil(c.plan.padT * K); y < Math.floor((c.plan.padT + c.plan.h) * K); y++) {
      for (let x = Math.ceil(c.plan.padL * K); x < Math.floor((c.plan.padL + c.plan.w) * K); x++) {
        const o = (y * p.w + x) * 4 + 3;
        const a = Math.max(p.bed[o]!, p.foam[o]!);
        if (a < min) min = a;
      }
    }
    expect(min).toBeGreaterThanOrEqual(60);
  });

  it.each(CASES.map((c) => [`${c.id}#${c.i}`, c] as const))('%s: 壊れた画素（真っ黒。計算が NaN になると黒になる）が無い', (_n, c) => {
    const p = px(c);
    let black = 0;
    for (let o = 0; o < p.bed.length; o += 4) if (p.bed[o + 3]! > 0 && p.bed[o]! + p.bed[o + 1]! + p.bed[o + 2]! < 30) black++;
    expect(black).toBe(0);
  });

  it.each(CASES.map((c) => [`${c.id}#${c.i}`, c] as const))('%s: 開いた辺の絵の端は透明（切れ目が見えない）', (_n, c) => {
    const p = px(c);
    const at = (x: number, y: number): number => Math.max(p.bed[(y * p.w + x) * 4 + 3]!, p.foam[(y * p.w + x) * 4 + 3]!);
    for (let x = 0; x < p.w; x++) {
      if (c.plan.padT > 0) expect(at(x, 0)).toBe(0);
      if (c.plan.padB > 0) expect(at(x, p.h - 1)).toBe(0);
    }
    for (let y = 0; y < p.h; y++) {
      if (c.plan.padL > 0) expect(at(0, y)).toBe(0);
      if (c.plan.padR > 0) expect(at(p.w - 1, y)).toBe(0);
    }
  });

  it('海域の幅いっぱいの浅瀬（us_03・us_07）は同じ絵を 3 枚並べて幅ちょうど・岸の側と左右は閉じる・継ぎ目が隣の列と同じくらいしか変わらない', () => {
    for (const c of CASES.filter((q) => q.copies > 1)) {
      const m = getPrototypeMission(gameData, c.id);
      expect(c.copies * c.plan.w).toBe(m.bounds.width);
      expect([c.plan.padL, c.plan.padR, c.plan.padB]).toEqual([0, 0, 0]);
      const p = px(c);
      const diff = (x0: number, x1: number): number => {
        let s = 0;
        for (let y = 0; y < p.h; y++) for (let ch = 0; ch < 4; ch++) s += Math.abs(p.bed[(y * p.w + x0) * 4 + ch]! - p.bed[(y * p.w + x1) * 4 + ch]!);
        return s / p.h;
      };
      let inside = 0;
      for (let x = 100; x < 200; x++) inside = Math.max(inside, diff(x, x + 1));
      expect(diff(p.w - 1, 0), c.id).toBeLessThanOrEqual(inside * 1.25);
    }
    expect(CASES.filter((q) => q.copies > 1).map((q) => q.id)).toEqual(['us_03', 'us_07']);
  });

  it('同じ種なら同じ画素・別の種なら別の礁（us_04 の 2 つは違う形）', () => {
    const [a, b] = CASES.filter((c) => c.id === 'us_04');
    expect(shoalPixels(a!.plan, 0.25, 1).bed).toEqual(shoalPixels(a!.plan, 0.25, 1).bed);
    expect(Buffer.from(px(a!).bed).equals(Buffer.from(px(b!).bed))).toBe(false);
  });

  it('少しずつ作っても一度に作っても同じ画素（Briefing の間に 1 コマ数行ずつ → 残りは任務の開始）', () => {
    const c = CASES.find((q) => q.id === 'jp_06')!;
    const job = shoalJob(c.plan, 0.25, 9);
    let n = 0;
    while (!job.step([5, 1, 17][n % 3]!)) n++;
    expect(n).toBeGreaterThan(10);
    const once = shoalPixels(c.plan, 0.25, 9);
    expect(Buffer.from(job.pixels.bed).equals(Buffer.from(once.bed))).toBe(true);
    expect(Buffer.from(job.pixels.foam).equals(Buffer.from(once.foam))).toBe(true);
  });

  it('大きさは iPhone のテクスチャの上限（4,096 px）の内', () => {
    for (const c of CASES) {
      expect((c.plan.padL + c.plan.w + c.plan.padR) * K).toBeLessThanOrEqual(4096);
      expect((c.plan.padT + c.plan.h + c.plan.padB) * K).toBeLessThanOrEqual(4096);
    }
  });

  it('底の絵は海の面（波）の下・寄せ波は海の面の上で格子の線（0）の下・夜の色は昼より暗い', () => {
    expect(SHOAL_BED_DEPTH).toBeLessThan(SEA_ART_DEPTH);
    expect(SHOAL_FOAM_DEPTH).toBeGreaterThan(SEA_ART_DEPTH);
    expect(SHOAL_FOAM_DEPTH).toBeLessThan(0);
    const lum = (v: number): number => 0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255);
    expect(lum(SHOAL_TINT.dark)).toBeLessThan(lum(SHOAL_TINT.half));
    expect(lum(SHOAL_TINT.half)).toBeLessThan(lum(SHOAL_TINT.full));
    for (const v of Object.values(SHOAL_DAY_TINT)) expect(lum(SHOAL_TINT.full)).toBeLessThan(lum(v));
  });

  it('昼の砂は昼の海より大きく明るくならない（赤い呼びかけと青い印の字が読める）', () => {
    const lum = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const sea = parseInt(DAY_SEA_COLOR.slice(1), 16);
    const seaL = lum(sea >> 16, (sea >> 8) & 255, sea & 255);
    for (const k of ['reef', 'shoal', 'shore'] as const) {
      const t = SHOAL_DAY_TINT[k];
      const [r, g, b] = SHOAL_COLORS.sandLight;
      expect(lum((r * (t >> 16)) / 255, (g * ((t >> 8) & 255)) / 255, (b * (t & 255)) / 255), k).toBeLessThan(seaL * 1.75);
    }
  });

  it('大発の這う岸沿いの礁は赤茶を使わない: 塊も平らな面も緑か青緑で、塊とまわりの差は沖の礁より小さい（v0.13.17 IP1。赤い系統は敵だけ）', () => {
    const lum = ([r, g, b]: readonly [number, number, number]): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const { shore, reef } = SHOAL_REEF_LOOKS;
    for (const k of ['flatDark', 'flatLight', 'headDark', 'headMid', 'headLight'] as const) expect(shore[k][1], k).toBeGreaterThan(shore[k][0] * 1.15);
    expect(lum(shore.flatLight) - lum(shore.headMid)).toBeLessThan(lum(reef.flatLight) - lum(reef.headMid));
    expect(shore.head).toBeLessThan(1);
    const p = px(CASES.find((c) => c.id === 'us_03')!); // 焼いた絵: 前は塊（全体の約 1 割）が赤の勝つ画素だった
    let warm = 0;
    let n = 0;
    for (let o = 0; o < p.bed.length; o += 4) if (p.bed[o + 3]! > 200) { n++; if (p.bed[o]! > p.bed[o + 1]! * 1.06 && p.bed[o]! < 170) warm++; }
    expect(warm / n).toBeLessThan(0.01);
  });

  it('世界は読むだけ: 座礁の規則（core/shallows・world-boat）は絵のファイルを import しない', () => {
    for (const f of ['src/core/shallows.ts', 'src/systems/world-boat.ts', 'src/systems/world-setup.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/shoal-/);
  });
});
