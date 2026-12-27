// 煙幕の中の船体と印（systems/smoke-gaps・v0.13.16 IP2）: 船体は煙の薄い所で透け、重なった所で隠れる（ユーザーの言葉「薄けりゃ見えるし、濃ければ見えないくらいの見え隠れの感覚」）。危険と目標の印（機雷・ブイ・生存者）は煙の中でも見える・見えない船体にはすき間を開けない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FX_DEPTH } from '../src/config/fx-depth-config';
import { GAP_BUOY_M, GAP_D2, GAP_MINE_M, GAP_NEAR, GAP_REST, HULL_K, HULL_PATCH } from '../src/config/smoke-gap-config';
import { SCREEN_LAYERS } from '../src/config/water-art-config';

interface Hull { x: number; y: number; fx: number; fy: number; len: number; beam: number; alpha: number }
interface Img { x: number; y: number; visible: boolean; alpha: number; rotation: number }
interface Gaps { readonly n: number; readonly at: Float64Array; readonly near: Int16Array; gather(p: readonly object[], r: number, scale: number): void; pick(x: number, y: number, r: number): void }
const load = async (f: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ new URL(f, import.meta.url).pathname)) as Record<string, unknown>;
const G = await load('../src/systems/smoke-gaps.ts');
const SmokeGaps = G['SmokeGaps'] as new (scene: object) => Gaps;
const gapKeep = G['gapKeep'] as (d2: number, k?: number, patch?: number) => number;
const COLS = G['GAP_COLS'] as number;
const roundMark = G['roundMark'] as (img: Img, m: number) => object;
const registerSmokeMarks = G['registerSmokeMarks'] as (scene: object, l: readonly object[]) => () => void;
const registerHulls = (await load('../src/systems/hull-near.ts'))['registerHulls'] as (scene: object, l: readonly object[]) => void;

const R = 60; // boats.json の puff_radius_m
/** 東へ全速で張った煙幕の 11 個の円（40 m おき） */
type Puff = { active: boolean; x: number; y: number; leftS: number };
const row: readonly Puff[] = Array.from({ length: 11 }, (_, i) => ({ active: true, x: 1000 + i * 40, y: 1000, leftS: 18 }));
/** 止まったまま張った煙（同じ所に 10 個） */
const pile: readonly Puff[] = Array.from({ length: 10 }, () => ({ active: true, x: 1200, y: 1000, leftS: 18 }));
const boat = (x: number, y: number, deg: number, o: Partial<Hull> = {}): Hull => ({ x, y, fx: Math.sin((deg * Math.PI) / 180), fy: -Math.cos((deg * Math.PI) / 180), len: 49, beam: 12.6, alpha: 1, ...o });

/** 点 (x, y) で煙ごしに下が見える割合（patch＝流れる濃い所の今の強さ。玉の体の内は絵の濃さ 0.85、縁へ 0。systems/smoke-screen と同じ重ね方） */
function seen(g: Gaps, x: number, y: number, patch = 0, puffs = row): number {
  let t = 1;
  for (const L of SCREEN_LAYERS) {
    for (let i = L.every[1]; i < puffs.length; i += L.every[0]) {
      const p = puffs[i]!;
      const r = R * L.size;
      const q = Math.hypot(x - p.x, y - p.y) / r;
      if (q >= 1.3) continue;
      g.pick(p.x, p.y, r);
      let keep = 1;
      for (const k of g.near) {
        if (k < 0) continue;
        const o = k * COLS;
        const [dx, dy] = [x - g.at[o]!, y - g.at[o + 1]!];
        keep *= gapKeep((dx * g.at[o + 2]! + dy * g.at[o + 3]!) ** 2 + (dx * g.at[o + 4]! + dy * g.at[o + 5]!) ** 2, g.at[o + 6]!, patch);
      }
      t *= 1 - L.alpha[1] * 0.85 * Math.min(1, (1.3 - q) / 0.4) * keep;
    }
  }
  return t;
}
function world(hulls: readonly Hull[], marks: readonly object[] = [], scale = 1.23, puffs = row): Gaps {
  const scene = {};
  registerHulls(scene, hulls);
  registerSmokeMarks(scene, marks);
  const g = new SmokeGaps(scene);
  g.gather(puffs, R * 1.6, scale);
  return g;
}
/** 船体の点（前へ a × 半長・右へ b × 半幅） */
const on = (h: Hull, a: number, b: number): readonly [number, number] => [h.x + h.fx * a * (h.len / 2) - h.fy * b * (h.beam / 2), h.y + h.fy * a * (h.len / 2) + h.fx * b * (h.beam / 2)];

describe('煙幕の中の船体と印', () => {
  it('任務が終われば印の一覧は残らない（場面は使い回される＝消した絵を次の任務まで持たない）・後から置いた一覧は消さない', () => {
    const scene = {};
    const mark = (): object => ({ img: { active: true, visible: true, alpha: 1, x: 0, y: 0, rotation: 0 }, halfL: 20, halfB: 20, dy: 0, k: 1 });
    const count = (): number => {
      const g = new SmokeGaps(scene);
      g.gather([{ active: true, x: 0, y: 0 }] as never, R, 1);
      return g.n;
    };
    registerHulls(scene, []);
    const drop = registerSmokeMarks(scene, [mark()]);
    expect(count()).toBe(1);
    drop();
    expect(count()).toBe(0);
    const old = registerSmokeMarks(scene, [mark()]);
    registerSmokeMarks(scene, [mark(), mark()]);
    old();
    expect(count()).toBe(2);
  });
  it('自艇は見え隠れする: 煙の縁では透け、真ん中では薄い影ほど、濃い所が流れてくるか、止まって煙が積もれば隠れる', () => {
    for (const deg of [0, 45, 90, 200, 315]) {
      const [edge, mid] = [boat(1200, 1068, deg), boat(1200, 1006, deg)];
      const [ge, gm, gp] = [world([edge]), world([mid]), world([boat(1200, 1000, deg)], [], 1.23, pile)];
      const at = (g: Gaps, h: Hull, patch: number, puffs = row): number => seen(g, h.x, h.y, patch, puffs);
      expect(at(ge, edge, 0), `${deg} 縁`).toBeGreaterThan(0.6);
      expect(at(gm, mid, 0), `${deg} 真ん中`).toBeGreaterThan(0.25);
      expect(at(gm, mid, 0), `${deg} 真ん中`).toBeLessThan(0.55);
      expect(at(gm, mid, 1), `${deg} 濃い所`).toBeLessThan(0.18);
      expect(at(gp, mid, 0.5, pile), `${deg} 積もった`).toBeLessThan(0.12);
      for (const patch of [0, 0.5, 1]) expect(at(ge, edge, patch), `${deg}`).toBeGreaterThan(1.4 * at(gm, mid, patch)); // 同じ時なら、いつも縁の方がずっと見える
      for (const dy of [-22, 22]) expect(seen(world([boat(1200, 1000, 90)]), 1200, 1000 + dy), `${dy}`).toBeLessThan(0.1); // 艇のまわりに海の見える穴を開けない
    }
    expect(seen(world([]), 1200, 1006)).toBeLessThan(0.02);
  });
  it('殴り込み: 縦に並んだ隊の 3 隻も、隣の隊の艇も、同じ見え隠れ（1 つの玉に掛かるすき間は近い順に GAP_NEAR 個まで）・艦も同じ規則', () => {
    const hulls = [boat(1060, 1000, 90), boat(1130, 1008, 95), boat(1200, 996, 85), boat(1290, 1010, 90), boat(1360, 1000, 90), boat(1200, 1000, 90, { len: 236, beam: 22 })];
    for (const set of [hulls.slice(0, 5), hulls.slice(5)]) {
      const g = world(set);
      expect(g.n).toBe(set.length);
      expect(g.near).toHaveLength(GAP_NEAR);
      for (const h of set) {
        const t = seen(g, ...on(h, 0, 0));
        expect(t, `${h.x}`).toBeGreaterThan(0.2);
        expect(t, `${h.x}`).toBeLessThan(0.6);
      }
    }
  });
  it('見えない船体・隠した印にはすき間を開けない（見つかっていない敵と、見えていない機雷を教えない）', () => {
    const mine = { x: 1200, y: 1000, visible: false, alpha: 1, rotation: 0 };
    expect(world([boat(1200, 1000, 90, { alpha: 0 })], [roundMark(mine, GAP_MINE_M)]).n).toBe(0);
    mine.visible = true;
    const g = world([], [roundMark(mine, GAP_MINE_M), roundMark({ ...mine, x: 1320 }, GAP_BUOY_M)]);
    expect(seen(g, 1200, 1000)).toBeGreaterThan(0.6);
    expect(seen(g, 1320, 1000)).toBeGreaterThan(0.6);
    expect(seen(g, 1260, 1000)).toBeLessThan(0.15);
  });
  it('断面は船体の側で GAP_REST、外で 1（なめらかに増えるだけ）', () => {
    expect(gapKeep(0)).toBeCloseTo(GAP_REST, 6);
    expect(gapKeep(9)).toBe(1);
    for (let d = 0.05; d < 4; d += 0.05) expect(gapKeep(d)).toBeGreaterThanOrEqual(gapKeep(d - 0.05));
    expect(GAP_REST).toBeLessThan(0.08);
    expect(gapKeep(0, 1, 1)).toBeLessThan(0.18); // 印は、濃い所が流れてきてもほとんど隠れない
    expect(gapKeep(0, HULL_K, 1)).toBeGreaterThan(2.5 * gapKeep(0, HULL_K));
    expect(HULL_PATCH).toBeLessThanOrEqual(1);
  });
});

describe('煙幕の描き手', () => {
  const read = (f: string): string => readFileSync(f, 'utf8');
  it('画素の式は CPU の gapKeep と同じ断面・船体から遠い画素は絵を貼るだけ（塗りの重さは前と同じ）・絵は 1 回だけ読む', () => {
    const s = read('src/systems/smoke-pipeline.ts');
    expect(s).toContain('s *= s * (3.0 - 2.0 * s);\n  s = 1.0 - deep * (1.0 - s * s * s);');
    expect(s).toContain('vDepth = inDepth * ${f(1 - GAP_REST)};');
    expect(s).toContain('deep *= 1.0 - ${f(4 * HULL_PATCH)} * deep * (1.0 - deep) * clamp(');
    expect(s).toContain('const CLEAR_D2 = (Math.sqrt(GAP_D2[1]) * 1.05 + 1.6 * GAP_SWIRL) ** 2;'); // ゆがみ（2 段の和 1.6 倍）を引いても、すき間の断面が 1 に戻り切った所から外
    expect(gapKeep((Math.sqrt(GAP_D2[1]) * 1.05) ** 2)).toBe(1);
    expect(s).toContain('if (min(min(d.x, d.y), min(d.z, d.w)) < CLEAR_D2) {');
    expect(s).not.toMatch(/\bsin\(/);
    expect(s.split('texture2D(').length - 1).toBe(1);
  });
  it('玉ごとに近いすき間を選んでから描く・自前の描画が使えなければ前の薄い円（中の艇が見える）・Boot で 1 回だけ作る・描く間に確保しない', () => {
    const s = read('src/systems/smoke-screen.ts');
    expect(s).toMatch(/gaps\.pick\(x, y, r\);\n\s*pen\.through\(gaps\);\n\s*smoke\.draw\(pen/);
    expect(s).toContain('smoke.tex === null || !smokePipeReady() ? null');
    expect(s).toContain('SMOKE_PUFF_ALPHA * Math.min(1');
    expect(read('src/scenes/boot-scene.ts').split('installSmokeVeil(this.game);').length - 1).toBe(1);
    const pen = read('src/systems/smoke-pen.ts');
    expect(pen.slice(pen.indexOf('  begin('), pen.indexOf('const PEN'))).not.toMatch(/\bnew |\.map\(|\.filter\(|=> /);
    const gaps = read('src/systems/smoke-gaps.ts');
    expect(gaps.slice(gaps.indexOf('  gather('))).not.toMatch(/\bnew |\.map\(|\.filter\(|=> /);
    for (const f of ['smoke-gaps', 'smoke-pen', 'smoke-screen']) expect(read(`src/systems/${f}.ts`), f).not.toMatch(/^import (?!type).*from 'phaser'/m);
  });
  it('水路のブイ・機雷・生存者の群・味方の艇と艦も印に入る。味方の艇と僚艇の名札は煙幕の上', () => {
    const s = read('src/systems/rescue-view.ts');
    for (const k of ['...this.buoys.map(', '...this.mines.map(', '...this.groups.map(', 'this.friendly?.imgs']) expect(s, k).toContain(k);
    expect(FX_DEPTH.name).toBeGreaterThan(11);
    expect(FX_DEPTH.name).toBeLessThan(FX_DEPTH.shipSmoke);
    for (const f of ['escort-boat', 'friendly-boats-view']) expect(read(`src/systems/${f}.ts`), f).toContain('setDepth(FX_DEPTH.name)');
  });
});
