// 水と光の絵の約束（v0.13.16。REVIEW の水の求め 1〜14 のうち、値と形で守れる物）: 灯りの縁は規則の広さでちょうど 0・煙幕は隠れる円の内が濃い・雷跡は頭の近くだけが明るい・速さが航跡で分かる・
// 見えない船体の航跡と影を描かない・船体のまわりの水は 1 つずつ切れる・主砲の柱は小口径より高く長く、魚雷の命中が一番高い。
import { afterEach, describe, expect, it } from 'vitest';
import { FAST_FROM, HULL_WATER, HULL_WATER_PARTS } from '../src/config/hull-water-config';
import {
  BEAM_ACROSS, BEAM_ALONG, COLUMN_TALL_M, POOL_RADIAL, SCREEN_DRIFT_MAX, SCREEN_LAYERS, SPOUT_ART, STRIP_COL, STRIP_PAD, STRIP_TEX_W, TORP_TALL_MUL, TRACK_END_S, TRACK_FADE_S, TRACK_REST,
} from '../src/config/water-art-config';
import { COLUMN_ART } from '../src/assets/water-column-shape';
import { HullWater } from '../src/systems/hull-water';
import { LIGHT_STATE } from '../src/systems/ship-lights';

/** 画面の物（window・Phaser の型）に触るファイルは、型の検査（tsconfig.node）に入れずに読む */
const load = async (f: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ new URL(f, import.meta.url).pathname)) as Record<string, unknown>;
type LitProbe = (x: number, y: number, reach: number, out: Float32Array) => void;
type Pen = Readonly<Record<string, unknown>>;
const drawHullWater = (await load('../src/systems/hull-water-draw.ts'))['drawHullWater'] as (pen: Pen, h: HullWater, now: number, probe: LitProbe | null) => void;
const wakeStrength = (await load('../src/systems/wake-fx.ts'))['wakeStrength'] as (band: 'silent' | 'cruise' | 'full', art: unknown, mps: number) => number;

interface Row { x0: number; y0: number; a0: number; x1: number; y1: number; a1: number }
/** 積まれた行を覚えるペン */
function fakePen(scale = 1.6): { pen: Pen; rows: Row[] } {
  const rows: Row[] = [];
  const pen = {
    scale, near: () => true, cut: () => {}, use: () => {},
    row: (x0: number, y0: number, _u0: number, _v0: number, t0: number, x1: number, y1: number, _u1: number, _v1: number, t1: number) => rows.push({ x0, y0, a0: t0 >>> 24, x1, y1, a1: t1 >>> 24 }),
  };
  return { pen, rows };
}
const flat = new Float32Array(15).fill(1);
/** 真っ直ぐ北へ n コマ走った艇 */
function sail(k: number, alpha: number, n = 240): HullWater {
  const h = new HullWater(HULL_WATER.boat, 49, 12.6, flat, 3);
  for (let i = 0; i < n; i++) h.follow({ x: 1000, y: 5000 - i * 1.6, headingDeg: 0, speedMps: 20 }, k, alpha, i / 60, 1 / 60);
  return h;
}
const lit: LitProbe = (_x, _y, _r, out) => {
  out[0] = 1;
  out[1] = 0;
  out[2] = 1;
  out[3] = 1;
};
const ink = (rows: readonly Row[]): number => rows.reduce((s, r) => s + r.a0 + r.a1, 0);

describe('灯りの縁は規則の広さ', () => {
  it('星弾の光の溜まり: 照明半径でちょうど 0、縁の手前 2% までは見える明るさ（中か外かが分かる）', () => {
    const n = POOL_RADIAL.length;
    expect(POOL_RADIAL[n - 1]).toEqual([1, 0]);
    expect(POOL_RADIAL[n - 2]![0]).toBeGreaterThanOrEqual(0.98);
    expect(POOL_RADIAL[n - 2]![1]).toBeGreaterThanOrEqual(0.35);
  });
  it('探照灯: 扇の縁と射程でちょうど 0・縁の 18% でなめらかに落ちる', () => {
    expect(BEAM_ACROSS[0]).toEqual([-1, 0]);
    expect(BEAM_ACROSS[BEAM_ACROSS.length - 1]).toEqual([1, 0]);
    expect(BEAM_ALONG[BEAM_ALONG.length - 1]).toEqual([1, 0]);
    for (const [q, b] of BEAM_ACROSS) if (Math.abs(q) <= 0.82) expect(b).toBeGreaterThanOrEqual(0.8);
  });
  it('煙幕: 円の半径を覆う塊の濃さは 0.85 以上（隠れて見える所は本当に隠れる）・外へはみ出す淡い縁は 1 枚だけ・風のずれは半径の 1/4 まで', () => {
    const cover = SCREEN_LAYERS.filter((l) => l.size >= 1 && l.size < 1.3);
    expect(cover.length).toBeGreaterThan(0);
    for (const l of cover) expect(Math.min(...l.alpha)).toBeGreaterThanOrEqual(0.85);
    const loose = SCREEN_LAYERS.filter((l) => l.size >= 1.3);
    expect(loose).toHaveLength(1);
    expect(Math.max(...loose[0]!.alpha)).toBeLessThan(0.5);
    expect(SCREEN_DRIFT_MAX).toBeLessThanOrEqual(0.25);
  });
});

describe('雷跡と水柱', () => {
  it('雷跡は頭の近くだけが明るい（10 秒前の所は 1/5 より暗い）・終わった魚雷の筋は 3 秒の内に消える', () => {
    const at = (age: number): number => TRACK_REST + (1 - TRACK_REST) * Math.exp(-age / TRACK_FADE_S);
    expect(at(1)).toBeGreaterThan(0.75);
    expect(at(10)).toBeLessThan(0.2);
    expect(TRACK_END_S).toBeLessThanOrEqual(3);
  });
  it('高さと長さの順: 小口径 ＜ 主砲 ＜ 魚雷の命中。魚雷だけが横へも噴き、煤け、根元に波が立つ。古い泡は 5 秒より長く残さない', () => {
    expect(TORP_TALL_MUL).toBeGreaterThan(1);
    expect(COLUMN_TALL_M).toBeGreaterThan(200);
    expect(SPOUT_ART.column.lifeS).toBeGreaterThanOrEqual(2.5 * SPOUT_ART.spout.lifeS);
    expect(COLUMN_ART.torp.jets[0]).toBeGreaterThanOrEqual(3);
    expect(COLUMN_ART.column.jets[0] + COLUMN_ART.spout.jets[0]).toBe(0);
    expect(COLUMN_ART.torp.dirty).toBeGreaterThan(0.5);
    expect(COLUMN_ART.column.dirty).toBe(0); // 主砲と爆弾の外れは白い水柱（ユーザーの決め）
    expect(COLUMN_ART.torp.rise).toBeLessThan(COLUMN_ART.column.rise);
    expect(SPOUT_ART.torp.surgeR).toBeGreaterThan(0);
    for (const s of Object.values(SPOUT_ART)) expect(s.foamS).toBeLessThanOrEqual(5);
  });
  it('帯の絵の列は重ならず、絵の中に収まり、読む幅が残る', () => {
    const cols = Object.values(STRIP_COL).map(([x, w]) => [x, w] as const).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < cols.length; i++) {
      expect(cols[i]![1]).toBeGreaterThan(STRIP_PAD * 4);
      expect(cols[i]![0] + cols[i]![1]).toBeLessThanOrEqual(cols[i + 1]?.[0] ?? STRIP_TEX_W);
    }
  });
});

describe('船体のまわりの水', () => {
  const AS_SHIPPED = { ...HULL_WATER_PARTS };
  afterEach(() => {
    Object.assign(HULL_WATER_PARTS, AS_SHIPPED);
    LIGHT_STATE.ready = false;
  });
  it('速さは航跡で分かる: 静音はほとんど見えない・巡航は淡く・全速ははっきり太く明るい', () => {
    const art = HULL_WATER.boat;
    const k = (['silent', 'cruise', 'full'] as const).map((b, i) => wakeStrength(b, art, [7, 13.4, 20][i]!));
    expect(k[0]).toBeLessThanOrEqual(0.1);
    expect(k[1]).toBeLessThan(FAST_FROM[0]); // 巡航では「全速」の太さと鶏の尾が出ない
    expect(k[2]).toBeGreaterThan(FAST_FROM[1]);
    const px = k.map((v) => {
      const p = fakePen();
      drawHullWater(p.pen, sail(v, 1), 4, null);
      return ink(p.rows);
    });
    expect(px[1]!).toBeGreaterThan(px[0]! * 1.5);
    expect(px[2]!).toBeGreaterThan(px[1]! * 1.5);
  });
  it('見えない船体は、航跡も影も長い影も描かない（敵の位置をばらさない）', () => {
    const h = sail(1, 1);
    h.follow({ x: 1000, y: 4600, headingDeg: 0, speedMps: 20 }, 1, 0, 4, 1 / 60);
    const p = fakePen();
    drawHullWater(p.pen, h, 4, lit);
    expect(ink(p.rows)).toBe(0);
  });
  it('月の影と水線の泡は船体の絵が描く（systems/ship-light-shader）。船体の絵が光を受けられない時だけ、こちらが代わる＝二重に描かない', () => {
    for (const k of ['gap', 'bow', 'trail', 'litShadow'] as const) HULL_WATER_PARTS[k] = false;
    expect([HULL_WATER_PARTS.shadow, HULL_WATER_PARTS.waterline]).toEqual([false, false]);
    const h = sail(0.3, 1);
    const flatPen = fakePen();
    drawHullWater(flatPen.pen, h, 4, null);
    expect(ink(flatPen.rows)).toBeGreaterThan(0);
    LIGHT_STATE.ready = true;
    const p = fakePen();
    drawHullWater(p.pen, h, 4, null);
    expect(p.rows).toHaveLength(0);
  });
  it('照らされた船体の影は、灯りから遠ざかる側だけへ伸びる', () => {
    LIGHT_STATE.ready = true;
    for (const k of ['shadow', 'gap', 'waterline', 'bow', 'trail'] as const) HULL_WATER_PARTS[k] = false;
    const h = sail(0.3, 1);
    const p = fakePen();
    drawHullWater(p.pen, h, 4, lit);
    expect(ink(p.rows)).toBeGreaterThan(0);
    const xs = p.rows.flatMap((r) => [r.x0, r.x1]);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(h.x - h.beam); // 灯りは左（向き +x）
    expect(Math.max(...xs)).toBeGreaterThan(h.x + h.len);
    HULL_WATER_PARTS.litShadow = false; // 船体の絵の側が同じ物を描く時は 1 つずつ切れる
    const q = fakePen();
    drawHullWater(q.pen, h, 4, lit);
    expect(q.rows).toHaveLength(0);
  });
  it('跳んだ船体（座席の切り替え・やり直し）の航跡を海の上に引かない', () => {
    const h = sail(1, 1);
    for (let i = 0; i < 30; i++) h.follow({ x: 3000, y: 2000 - i * 1.6, headingDeg: 0, speedMps: 20 }, 1, 1, 4 + i / 60, 1 / 60);
    const p = fakePen();
    drawHullWater(p.pen, h, 4.5, null);
    for (const r of p.rows) if (r.a0 + r.a1 > 0) expect(Math.min(Math.abs(r.x0 - 1000), Math.abs(r.x0 - 3000))).toBeLessThan(220);
  });
});
