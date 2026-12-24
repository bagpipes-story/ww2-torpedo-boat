// v0.13.7 ストアの絵の描き手（ユーザーの要望 2026-12-23「続いてストアと殴り込みのストアもプロの凄腕ゲームクリエイターとして改良して欲しいです。ストアの装備は今後増える可能性があります。」）:
// - data/store.json のどの品にも絵がある（表の描き手か、種類の印の木箱）。表に無い新しい品は木箱で描ける。
// - 描き手は偽の Canvas で最後まで動き、数はすべて有限・save と restore が合い・2 回描いて同じ（乱数は種から）・760 × 400 の箱の内で床の線 340 より下へ出ない。
// - 艇 3 種類と艇に重ねる小さい絵も自分の箱の内。付く所（config/store-gear-config の fit）は艇の甲板と船腹に合う。
// - 縁の光の下書きの Canvas は 1 枚を使い回す。source の決まり: Phaser の値を import しない・Math.random なし・300 行以下。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORE_BOAT_BOX, STORE_CREW_BOX, STORE_CUT_BOX, STORE_DOME_BOX, STORE_RACK_X, STORE_TORP_BOX, paintStoreBoat, paintStoreCrew, paintStoreDome, paintStoreHullCut, paintStoreTorp, storeCrewSpot, storeSheer } from '../src/assets/store-boat-paint';
import { STORE_GEAR_PAINTERS, paintStoreGear } from '../src/assets/store-gear-paint';
import { ensureStoreGlyphs, paintCrate, paintStoreGlyph, storeGlyphKey } from '../src/assets/store-gear-misc';
import { GEAR_BOX_H, GEAR_BOX_W, GEAR_FLOOR, dropPenScratch, type PenCtx } from '../src/assets/store-pen';
import { gameData } from '../src/config/game-data';
import { BOAT_PLAN } from '../src/assets/store-boat-plan';
import { STORE_CATS, STORE_FIT_BY_CAT, STORE_GEAR_ART, storeGearArt } from '../src/config/store-gear-config';
import type { StoreItem } from '../src/core/store';

const ITEMS = gameData.store.items as unknown as readonly StoreItem[];
type M = [number, number, number, number, number, number];

/** 偽の 2D の context: 呼んだ物を並べ、画面に出る点の範囲を取る（clip の内と、ふちの消える放射の色の四角は数えない） */
class FakeCtx {
  log: string[] = [];
  depth = 0;
  minX = Infinity; minY = Infinity; maxX = -Infinity; maxY = -Infinity;
  bad: string[] = [];
  private m: M = [1, 0, 0, 1, 0, 0];
  private clipped = false;
  private stack: { m: M; clipped: boolean }[] = [];
  private path: [number, number][] = [];
  private props = new Map<string, unknown>();
  canvas = { width: 800, height: 420 };
  see(name: string, args: readonly unknown[]): void {
    for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) this.bad.push(`${name}(${args.join(',')})`);
    this.log.push(`${name}(${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : typeof a === 'object' ? 'o' : String(a))).join(',')})`);
  }
  pt(x: number, y: number): [number, number] {
    const [a, b, c, d, e, f] = this.m;
    return [a * x + c * y + e, b * x + d * y + f];
  }
  mark(pts: readonly [number, number][], pad = 0): void {
    if (this.clipped) return;
    for (const [x, y] of pts) { this.minX = Math.min(this.minX, x - pad); this.maxX = Math.max(this.maxX, x + pad); this.minY = Math.min(this.minY, y - pad); this.maxY = Math.max(this.maxY, y + pad); }
  }
  mul(n: M): void {
    const [a, b, c, d, e, f] = this.m;
    this.m = [a * n[0] + c * n[1], b * n[0] + d * n[1], a * n[2] + c * n[3], b * n[2] + d * n[3], a * n[4] + c * n[5] + e, b * n[4] + d * n[5] + f];
  }
  add(...p: [number, number][]): void { for (const [x, y] of p) this.path.push(this.pt(x, y)); }
  /** 2 次か 3 次の曲線を刻む（始めの点は直前の点） */
  curve(...p: [number, number][]): void {
    const q = [this.path[this.path.length - 1] ?? this.pt(...p[0]!), ...p.map(([x, y]) => this.pt(x, y))];
    for (const t of [0.2, 0.4, 0.6, 0.8, 1]) {
      let r = q;
      while (r.length > 1) r = r.slice(1).map((z, i): [number, number] => [r[i]![0] + (z[0] - r[i]![0]) * t, r[i]![1] + (z[1] - r[i]![1]) * t]);
      this.path.push(r[0]!);
    }
  }
  api(): PenCtx {
    const self = this;
    const grad = (radial: boolean): object => ({ radial, addColorStop: (t: number, c: string): void => { self.see('stop', [t, c]); if (!(t >= 0 && t <= 1) || /NaN|undefined/.test(c)) self.bad.push(`stop ${t} ${c}`); } });
    const fns: Record<string, (...a: number[]) => unknown> = {
      save: () => { self.depth++; self.stack.push({ m: [...self.m], clipped: self.clipped }); },
      restore: () => { self.depth--; const s = self.stack.pop(); if (!s) self.bad.push('restore'); else { self.m = s.m; self.clipped = s.clipped; } },
      translate: (x, y) => self.mul([1, 0, 0, 1, x!, y!]),
      scale: (x, y) => self.mul([x!, 0, 0, y!, 0, 0]),
      rotate: (a) => self.mul([Math.cos(a!), Math.sin(a!), -Math.sin(a!), Math.cos(a!), 0, 0]),
      transform: (a, b, c, d, e, f) => self.mul([a!, b!, c!, d!, e!, f!]),
      setTransform: (a, b, c, d, e, f) => { self.m = [a!, b!, c!, d!, e!, f!]; },
      getTransform: () => ({ a: self.m[0], b: self.m[1], c: self.m[2], d: self.m[3], e: self.m[4], f: self.m[5] }),
      beginPath: () => { self.path = []; },
      moveTo: (x, y) => self.add([x!, y!]),
      lineTo: (x, y) => self.add([x!, y!]),
      arcTo: (x1, y1, x2, y2) => self.add([x1!, y1!], [x2!, y2!]),
      quadraticCurveTo: (a, b, x, y) => self.curve([a!, b!], [x!, y!]),
      bezierCurveTo: (a, b, c, d, x, y) => self.curve([a!, b!], [c!, d!], [x!, y!]),
      arc: (x, y, r, a0, a1) => { for (let i = 0; i <= 12; i++) { const t = a0! + ((a1! - a0!) * i) / 12; self.add([x! + Math.cos(t) * r!, y! + Math.sin(t) * r!]); } },
      ellipse: (x, y, rx, ry, rot, a0, a1) => { for (let i = 0; i <= 12; i++) { const t = a0! + ((a1! - a0!) * i) / 12, u = Math.cos(t) * rx!, v = Math.sin(t) * ry!; self.add([x! + u * Math.cos(rot!) - v * Math.sin(rot!), y! + u * Math.sin(rot!) + v * Math.cos(rot!)]); } if (rx! < 0 || ry! < 0) self.bad.push('ellipse r'); },
      closePath: () => undefined,
      clip: () => { self.clipped = true; },
      fill: () => { self.mark(self.path); },
      stroke: () => { self.mark(self.path); },
      fillRect: (x, y, w, h) => { if (!(self.props.get('fillStyle') as { radial?: boolean } | undefined)?.radial) self.mark([self.pt(x!, y!), self.pt(x! + w!, y!), self.pt(x!, y! + h!), self.pt(x! + w!, y! + h!)]); },
      clearRect: () => undefined, fillText: () => undefined, setLineDash: () => undefined, drawImage: () => undefined,
      createLinearGradient: () => grad(false), createRadialGradient: () => grad(true),
    };
    return new Proxy({}, {
      get: (_t, k: string) => (k === 'canvas' ? self.canvas : fns[k] ? (...a: number[]): unknown => { self.see(k, a); return fns[k]!(...a); } : self.props.get(k)),
      set: (_t, k: string, v) => { self.props.set(k, v); if (typeof v === 'string' && /NaN|undefined/.test(v)) self.bad.push(`${k}=${v}`); self.see(k, [v]); return true; },
    }) as unknown as PenCtx;
  }
}
function run(paint: (ctx: PenCtx) => void): FakeCtx {
  const f = new FakeCtx();
  paint(f.api());
  return f;
}
/** 最後まで描けて、数が有限で、2 回描いて同じで、箱の内（余白 slack） */
function check(name: string, paint: (ctx: PenCtx) => void, w: number, h: number, slack = 0): FakeCtx {
  const f = run(paint);
  expect(f.bad, name).toEqual([]);
  expect(f.depth, name).toBe(0);
  expect(f.log.length, name).toBeGreaterThan(12);
  expect(run(paint).log, name).toEqual(f.log);
  expect(f.minX, `${name} 左`).toBeGreaterThanOrEqual(-slack);
  expect(f.minY, `${name} 上`).toBeGreaterThanOrEqual(-slack);
  expect(f.maxX, `${name} 右`).toBeLessThanOrEqual(w + slack);
  expect(f.maxY, `${name} 下`).toBeLessThanOrEqual(h + slack);
  return f;
}

afterEach(() => { vi.unstubAllGlobals(); dropPenScratch(); });

describe('品の絵の表（v0.13.7）', () => {
  it('store.json のどの品も、表の描き手か種類の木箱で描ける。今の 9 品はみな自分の絵を持つ', () => {
    expect(ITEMS.length).toBeGreaterThanOrEqual(9);
    for (const it of ITEMS) {
      const { art } = storeGearArt(it);
      if (art !== '') expect(STORE_GEAR_PAINTERS[art], it.id).toBeTypeOf('function');
    }
    for (const id of ['fuel_tank', 'smoke_large', 'torp_mk13', 'torp_rack6', 'gun_37mm', 'gun_40mm', 'engine_tuned', 'radar_so', 'crew_veteran']) expect(STORE_GEAR_ART[id]?.art, id).toBe(id);
  });
  it('描き手の表に使わない絵は無い（表 → 絵 の両方向）', () => {
    const used = new Set(Object.values(STORE_GEAR_ART).flatMap((a) => [a.art, a.onBoat ?? a.art]));
    expect(Object.keys(STORE_GEAR_PAINTERS).filter((k) => !used.has(k))).toEqual([]);
  });
  it('表に無い新しい品は、種類の印の木箱になる（種類ごとに違う絵）', () => {
    const logs = STORE_CATS.map((cat) => check(`crate ${cat}`, (c) => paintStoreGear(c, '', cat), GEAR_BOX_W, GEAR_BOX_H).log.join('\n'));
    expect(new Set(logs).size).toBe(STORE_CATS.length);
    expect(run((c) => paintStoreGear(c, 'まだ無い絵', 'gun')).log).toEqual(run((c) => paintCrate(c, 'gun')).log);
  });
  it.each(Object.keys(STORE_GEAR_PAINTERS))('%s: 箱の内・床の線より下へ出ない・上の余白を使う（札の大きさで見える大きさ）', (art) => {
    const f = check(art, STORE_GEAR_PAINTERS[art]!, GEAR_BOX_W, GEAR_BOX_H);
    expect(f.maxY, art).toBeLessThanOrEqual(GEAR_FLOOR + 4);
    expect(f.maxY, art).toBeGreaterThanOrEqual(GEAR_FLOOR - 4);
    expect(f.maxX - f.minX, art).toBeGreaterThan(380); // 煙幕の煙は数えていない
    expect(f.minY, art).toBeLessThan(140);
  });
});

describe('艇の上の絵の字', () => {
  it('左右を返す品（flip）の艇の上の絵には字が無い（鏡の字を出さない）・札の絵の字は残る', () => {
    const words = (art: string): string[] => run(STORE_GEAR_PAINTERS[art]!).log.filter((l) => /^(fill|stroke)Text\(/.test(l));
    const flips = Object.entries(STORE_GEAR_ART).filter(([, a]) => a.fit.flip);
    expect(flips.map(([id]) => id).sort()).toEqual(['gun_40mm', 'smoke_large']);
    for (const [id, a] of flips) expect(words(a.onBoat ?? a.art), id).toEqual([]);
    expect(words('smoke_large').join()).toContain('SMOKE');
  });
});

describe('種類の印', () => {
  it('5 つとも 24 × 24 に収まり、互いに違う', () => {
    const logs = STORE_CATS.map((cat) => {
      const f = check(cat, (c) => { c.translate(13, 13); paintStoreGlyph(c, cat, '#fff'); }, 26, 26);
      return f.log.join('\n');
    });
    expect(new Set(logs).size).toBe(5);
  });
  it('テクスチャは 1 回だけ作る（2 回目は何もしない）', () => {
    const made: string[] = [];
    const scene = { textures: { exists: (k: string) => made.includes(k), createCanvas: (k: string) => { made.push(k); return { context: new FakeCtx().api(), refresh: () => undefined }; } } };
    ensureStoreGlyphs(scene as never);
    ensureStoreGlyphs(scene as never);
    expect(made.sort()).toEqual(STORE_CATS.map(storeGlyphKey).sort());
  });
});

describe('艇の絵と、艇に重ねる小さい絵', () => {
  it('図の艇は箱の内・いつも同じ 1 枚・連装の機銃の銃座 2 つは艇の絵の中（操舵室の前と後ろ。品を選び替えても消えない）', () => {
    const f = check('boat', paintStoreBoat, STORE_BOAT_BOX.w, STORE_BOAT_BOX.h, 1);
    expect(run(paintStoreBoat).log).toEqual(f.log);
    expect(BOAT_PLAN.tubs.map(([, , d]) => d)).toEqual([-1, 1]);
    const house = BOAT_PLAN.blocks.flat().map(([x]) => x);
    expect(BOAT_PLAN.tubs[0]![0]).toBeLessThan(Math.min(...house));
    expect(BOAT_PLAN.tubs[1]![0]).toBeGreaterThan(BOAT_PLAN.men[1]![0]);
  });
  it('魚雷（Mk 8・Mk 13）・船腹・覆い・乗員は自分の箱の内', () => {
    for (const look of ['long', 'short'] as const) check(look, (c) => paintStoreTorp(c, look), STORE_TORP_BOX.w, STORE_TORP_BOX.h, 1);
    check('cut', paintStoreHullCut, STORE_CUT_BOX.w, STORE_CUT_BOX.h, 1);
    check('dome', paintStoreDome, STORE_DOME_BOX.w, STORE_DOME_BOX.h, 1);
    check('crew', paintStoreCrew, STORE_CREW_BOX.w, STORE_CREW_BOX.h, 1);
  });
  it('付く所が艇に合う: 甲板の物は甲板の縁から 6 の内・開いた船腹は喫水線と甲板の間・乗員の輪に艦橋の 2 人', () => {
    const deck = Object.entries(STORE_GEAR_ART).filter(([, a]) => a.fit.w > 0 && !a.fit.cut && !a.fit.look);
    expect(deck.map(([id]) => id).sort()).toEqual(['gun_37mm', 'gun_40mm', 'smoke_large']);
    for (const [id, a] of deck) expect(Math.abs(a.fit.y - storeSheer(a.fit.x)), id).toBeLessThanOrEqual(6);
    for (const [id, a] of [...Object.entries(STORE_GEAR_ART), ['eng', { fit: STORE_FIT_BY_CAT.eng }] as const]) {
      if (!a.fit.cut) continue;
      expect(a.fit.cy - 23, id).toBeGreaterThan(0);
      expect(a.fit.cy + 23, id).toBeLessThanOrEqual(storeSheer(a.fit.x) + 2);
    }
    const ring = STORE_GEAR_ART.crew_veteran!.fit;
    const spot = storeCrewSpot();
    expect(Math.abs(spot.x - ring.x)).toBeLessThan(ring.rx / 2);
    expect(spot.y + 20).toBeGreaterThan(ring.cy - ring.ry);
    expect(spot.y + 20).toBeLessThan(ring.cy + ring.ry);
    expect(STORE_RACK_X).toContain(STORE_GEAR_ART.torp_mk13!.fit.x);
    expect(STORE_RACK_X).toContain(STORE_GEAR_ART.torp_rack6!.fit.x);
  });
});

describe('ペンの決まり', () => {
  it('縁の光の下書きの Canvas は 1 枚を使い回し、dropPenScratch で手放す', () => {
    const made: { width: number; height: number }[] = [];
    vi.stubGlobal('document', { createElement: () => { const q = new FakeCtx(); const c = { width: 0, height: 0, getContext: () => ctx }; q.canvas = c; const ctx = q.api(); made.push(c); return c; } });
    for (const p of Object.values(STORE_GEAR_PAINTERS)) expect(run(p).bad).toEqual([]);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ width: 800, height: 420 });
    dropPenScratch();
    expect(made[0]).toMatchObject({ width: 0, height: 0 });
  });
  it.each(['store-pen', 'store-pen-types', 'store-glyphs', 'store-gear-paint', 'store-gear-torpedo', 'store-gear-guns', 'store-gear-machines', 'store-gear-misc', 'store-boat-plan', 'store-boat-parts', 'store-boat-paint'])('%s: Phaser の値・game-config・Math.random を使わず、300 行以下', (name) => {
    const s = readFileSync(`src/assets/${name}.ts`, 'utf8');
    expect(s).not.toMatch(/Math\.random|Date\.now|performance\.now/);
    expect(s).not.toMatch(/import\s+Phaser|game-config'/);
    expect(s.trimEnd().split('\n').length).toBeLessThanOrEqual(300);
  });
});
