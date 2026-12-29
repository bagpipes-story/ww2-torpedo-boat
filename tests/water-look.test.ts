// 水と光の絵の約束（v0.13.16。REVIEW の水の求め 1〜14 のうち、値と形で守れる物）: 灯りの縁は規則の広さでちょうど 0・煙幕は隠れる円の内が濃い・雷跡は頭の近くだけが明るい・速さが航跡で分かる・
// 見えない船体の航跡と影を描かない・船体のまわりの水は 1 つずつ切れる・主砲の柱は小口径より高く長く、魚雷の命中が一番高い。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { HAUL_HEADING_DEG } from '../src/config/evac-dock-art-config';
import { FAST_FROM, HULL_WATER, HULL_WATER_PARTS } from '../src/config/hull-water-config';
import {
  BEAM_DAY_FLAT, BEAM_DAY_RGB, BEAM_EDGE, COLUMN_TALL_M, SCREEN_DRIFT_MAX, SCREEN_FADE_S, SCREEN_LAYERS, SPOUT_ART, STRIP_COL, STRIP_PAD, STRIP_TEX_W, TORP_TALL_MUL, TRACK_END_S, TRACK_FADE_S, TRACK_REST, WRECK_FOAM_OUT_S, WRECK_LINE_ROWS,
} from '../src/config/water-art-config';
import { COLUMN_ART } from '../src/assets/water-column-shape';
import { HullWater } from '../src/systems/hull-water';
import { LIGHT_STATE, shipDay } from '../src/systems/ship-lights';

/** 画面の物（window・Phaser の型）に触るファイルは、型の検査（tsconfig.node）に入れずに読む */
const load = async (f: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ new URL(f, import.meta.url).pathname)) as Record<string, unknown>;
type LitProbe = (x: number, y: number, reach: number, out: Float32Array) => void;
type Pen = Readonly<Record<string, unknown>>;
const drawHullWater = (await load('../src/systems/hull-water-draw.ts'))['drawHullWater'] as (pen: Pen, h: HullWater, now: number, probe: LitProbe | null) => void;
const { beamLight, poolLight, softLight } = (await load('../src/systems/sea-light-draw.ts')) as Record<string, (a: number, b?: number) => number>;
const { SEA_FS, SEA_LIGHT_FS, VEIL_FS } = (await load('../src/systems/sea-shader.ts')) as Record<string, string>;
const { LAND_LIGHT_FS } = (await load('../src/systems/land-light-shader.ts')) as Record<string, string>;
const drawWreckLine = (await load('../src/systems/wreck-line.ts'))['drawWreckLine'] as (pen: Pen, x: number, y: number, ux: number, uy: number, half: number, beam: number, level: number, t: number, seed: number) => void;
const WakeFx = (await load('../src/systems/wake-fx.ts'))['WakeFx'] as { prototype: object };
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
  it('星弾の光の溜まり: 照明半径でちょうど 0、縁の手前 3% までは見える明るさ（中か外かが分かる）・縁の無い溜まりは縁へ向けて溶ける', () => {
    expect([poolLight!(1), poolLight!(1.2)]).toEqual([0, 0]);
    expect(poolLight!(0.97)).toBeGreaterThanOrEqual(0.4);
    expect(poolLight!(0)).toBe(1);
    expect(softLight!(1)).toBe(0);
    expect(softLight!(0.8)).toBeLessThan(0.15);
  });
  it('探照灯: 扇の縁と射程でちょうど 0・縁の BEAM_EDGE でなめらかに落ちる（濃い帯と固い縁を残さない）', () => {
    for (const d of [0.2, 0.5, 0.9]) {
      expect(beamLight!(d, 1)).toBe(0);
      expect(beamLight!(d, -1)).toBe(0);
      expect(beamLight!(d, 0.995)).toBeLessThan(0.01);
      expect(beamLight!(d, 1 - BEAM_EDGE / 2) / beamLight!(d, 0)).toBeCloseTo(0.44, 1);
      expect(beamLight!(d, 0.75)).toBeGreaterThan(beamLight!(d, 0) * 0.85);
    }
    expect([beamLight!(1, 0), beamLight!(0, 0)]).toEqual([0, 0]);
    expect(BEAM_EDGE).toBeGreaterThanOrEqual(0.15);
  });
  it('海の面と灯りは起伏の絵を 1 回だけ読む・照らされた陸は陸の絵を 1 回だけ・上の縁の暗がりは絵を読まない（塗りの重さ）', () => {
    const reads = (s: string | undefined): number => s!.split('texture2D(').length - 1;
    expect([SEA_FS, SEA_LIGHT_FS, LAND_LIGHT_FS, VEIL_FS].map(reads)).toEqual([1, 1, 1, 0]);
    expect(SEA_LIGHT_FS!.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/\bexp\s*\(|\bpow\s*\(/);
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
  it('煙幕: 夜の色は青みの無い明るい灰（海と航跡の泡に溶けない）・遮っている間は濃いまま（消える直前だけ薄れる）', () => {
    for (const l of SCREEN_LAYERS) {
      for (const c of l.tint) {
        const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
        expect(b - r).toBeLessThanOrEqual(4);
        expect(0.299 * r + 0.587 * g + 0.114 * b).toBeGreaterThanOrEqual(140);
      }
    }
    expect(SCREEN_FADE_S).toBeLessThanOrEqual(6);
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

describe('沈む船体が海に呑まれる線', () => {
  const cut = (t: number, half = 39): Row[] => {
    const p = fakePen();
    drawWreckLine(p.pen, 0, 0, 0, -1, half, 78, 1, t, 1.7); // 残っている船体は北（−y）・切れ目は y = 0 の真っ直ぐな線
    return p.rows;
  };
  const N = WRECK_LINE_ROWS + 1;
  it('真っ直ぐな切れ目は、うねって動く濃い泡の帯がいつも隠す（旗艦の最期の切れ端が、切った厚紙に見えない）', () => {
    let first: Row[] | null = null;
    for (const half of [39, 22, 10]) for (let t = 0; t < 9; t += 0.37) {
      const foam = cut(t, half).slice(N * 2); // 濡れた甲板・ほどけた泡・濃い泡 の順
      expect(foam).toHaveLength(N);
      const on = foam.filter((r) => Math.abs(r.x0) <= half * 0.9);
      expect(on.length).toBeGreaterThan(8);
      for (const r of on) {
        expect(r.y0).toBeGreaterThan(0); // 帯は切れ目の両側に掛かる
        expect(r.y1).toBeLessThan(0);
        expect(r.a0).toBeGreaterThan(200);
      }
      const edge = on.map((r) => r.y1);
      expect(Math.max(...edge) - Math.min(...edge)).toBeGreaterThan(half * 0.06); // 甲板の側の縁は真っ直ぐでない
      first ??= foam;
      if (t > 1 && half === 39) expect(foam[7]!.y1).not.toBeCloseTo(first[7]!.y1, 2); // 動く
    }
  });
  it('甲板は水へ向けて暗く沈む（線で濃く、船幅の半分ほどの所で 0）・切れ端が無くなるまで泡は薄れず、無くなった後はゆっくり消える', () => {
    const wet = cut(2).slice(0, N);
    for (const r of wet) {
      expect([r.a0 > 200, r.a1]).toEqual([true, 0]);
      expect(r.y1).toBeLessThan(-78 * 0.2);
      expect(r.y1).toBeGreaterThan(-78 * 0.65);
    }
    const s = readFileSync('src/systems/sink-hull.ts', 'utf8');
    expect(s).toContain('Math.min(1, b * 2.5), 1 - SINK_ROLL');
    expect(s.split('this.foam.settle(').length - 1).toBe(2);
    expect(WRECK_FOAM_OUT_S).toBeGreaterThan(1.5);
    expect(readFileSync('src/systems/wreck-line.ts', 'utf8')).not.toMatch(/\bnew |\.map\(|\.filter\(|Math\.random/);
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
  it('昼の光の中では、灯りの影はほとんど消え（明るい海に黒いくさびが刺さらない）、探照灯は波頭を拾わない淡く平らな扇になる。夜の式は前のまま', () => {
    LIGHT_STATE.ready = true;
    for (const k of ['shadow', 'gap', 'waterline', 'bow', 'trail'] as const) HULL_WATER_PARTS[k] = false;
    const h = sail(0.3, 1);
    const dark = (day: number): number => {
      shipDay.t = day;
      const p = fakePen();
      drawHullWater(p.pen, h, 4, lit);
      shipDay.t = 0;
      return Math.max(...p.rows.flatMap((r) => [r.a0, r.a1])) / 255;
    };
    expect(dark(0)).toBeGreaterThan(0.6);
    expect(dark(1)).toBeLessThan(0.12);
    expect(dark(0.5)).toBeLessThan(dark(0) * 0.65);
    expect(SEA_LIGHT_FS).toContain('day = vKind.y;'); // 扇の列の余りで渡す（扇のほかは 0＝火と溜まりは変わらない）
    expect(SEA_LIGHT_FS).toContain('(w + b) * (1.0 - day)');
    expect(BEAM_DAY_FLAT).toBeGreaterThan(0.7);
    expect(Math.max(...BEAM_DAY_RGB)).toBeLessThan(0.2);
  });
  it('跳んだ船体（座席の切り替え・やり直し）の航跡を海の上に引かない', () => {
    const h = sail(1, 1);
    for (let i = 0; i < 30; i++) h.follow({ x: 3000, y: 2000 - i * 1.6, headingDeg: 0, speedMps: 20 }, 1, 1, 4 + i / 60, 1 / 60);
    const p = fakePen();
    drawHullWater(p.pen, h, 4.5, null);
    for (const r of p.rows) if (r.a0 + r.a1 > 0) expect(Math.min(Math.abs(r.x0 - 1000), Math.abs(r.x0 - 3000))).toBeLessThan(220);
  });
  it('ドックのレールを台車で上がる艇（v0.13.17 IP1。jp_03 は絵だけが動く）の水は絵と一緒に進み、隠れ場所の点に暗い影を残さない', () => {
    const update = (WakeFx.prototype as { update(dt: number, w: unknown): void }).update, img = { x: 1600, y: 1150, visible: true, alpha: 1, displayHeight: 36, displayWidth: 9 };
    const h = new HullWater(HULL_WATER.boat, 36, 9, flat, 0), st = { x: 1600, y: 1150, headingDeg: 170, speedMps: 0 };
    const fx = { clock: 0, sprites: [img], states: [st], hulls: [h], fates: [null], drawn: { x: 0, y: 0, headingDeg: HAUL_HEADING_DEG, speedMps: 0 } };
    const run = (): Row[] => {
      update.call(fx, 1 / 60, { band: 'stop', evac: {} });
      const p = fakePen();
      drawHullWater(p.pen, h, fx.clock, null);
      return p.rows.filter((r) => r.a0 + r.a1 > 0);
    };
    expect(run().length).toBeGreaterThan(0);
    for (let k = 0; k < 720; k++) {
      img.y = 1150 + (k / 720) * 146;
      const rows = run();
      if (k > 240) for (const r of rows) expect(Math.abs(r.y0 - img.y)).toBeLessThan(30);
      expect([h.x, h.fy]).toEqual([1600, k < 3 ? expect.any(Number) : 1]);
    }
    img.visible = false; // 屋根の下に入り終えた
    expect(run()).toHaveLength(0);
  });
});
