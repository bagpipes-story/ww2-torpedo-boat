// v0.7.0 S4（アートと音①：コードで描く絵。spec-v0700 §7.9 の仕上げ・独立の見え方の検査の指摘）: 
// - 火災の物の上限: 1 つの火災＝炎 1 ＋ 玉 ceil(寿命/間隔)・玉のプール・玉は煙幕の色より暗いまま（R10）。
// - 油の輪（tex-oil-slick）: 暗い油膜・縁の光・泡・縁は 0・tint しない。
// - 星弾の光は白に近い。昼の波頭は控えめで、世界の外には出さない。
// - 岸の帯は jp_03 でも切らない（陰の絵の陸の側は帯の上の深さ・海の側は輪の下）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { slickBubbles, slickPixels } from '../src/assets/slick-shape';
import {
  ART_SEED_FX, FIRE_OBJECTS_PER_SOURCE, FIRE_PUFF_INTERVAL_S, FIRE_PUFF_LIFE_S, FIRE_PUFFS, FIRE_SOURCES, SLICK_BUBBLES, SS_LIGHT_COLOR,
} from '../src/config/fx-art-config';
import { BOAT_SMOKE_TINTS } from '../src/config/fire-art-config';
import { LAND_BAND_DEPTH, LAND_SURF_DEPTH } from '../src/config/land-art-config';
import { EVAC_COVER_CUT_M, EVAC_COVER_LAND_DEPTH, SEA_LIGHT_ART, WHITECAP_ALPHA_MAX } from '../src/config/sea-art-config';

const read = (f: string): string => readFileSync(f, 'utf8');
const GC = read('src/config/game-config.ts');
const depthOf = (name: string): number => Number(new RegExp(`\\n  ${name}: ([0-9.]+),`).exec(GC)![1]);
const SMOKE_PUFF_COLOR = Number(/export const SMOKE_PUFF_COLOR = (0x[0-9a-f]+);/.exec(read('src/config/ui-config.ts'))![1]);
const lum = (c: number): number => 0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255);
const K = 1.0915;
const R = 40 * K;
const D = Math.ceil(40 * 2 * K) + 8;

describe('火災の物の上限（S4。jp_03 ハードの見える物）', () => {
  it('1 つの火災は炎 1 ＋ 玉 ceil(寿命/間隔) まで・玉のプールは全部の枠が燃えても足りる', () => {
    const perFire = Math.ceil(FIRE_PUFF_LIFE_S / FIRE_PUFF_INTERVAL_S);
    expect(1 + perFire).toBeLessThanOrEqual(FIRE_OBJECTS_PER_SOURCE);
    expect(FIRE_PUFFS).toBeGreaterThanOrEqual(perFire * (FIRE_SOURCES - 1));
  });
  it('玉は煙幕と見分けられるまま（R10）: 火元を離れた色は煙幕の青灰より暗い', () => {
    for (const c of BOAT_SMOKE_TINTS.slice(1)) expect(lum(c)).toBeLessThan(lum(SMOKE_PUFF_COLOR) * 0.8);
  });
});

describe('油の輪の絵（S4）', () => {
  it('油の輪: 中は暗い油膜（α ≥ 0.5・明るさ ≤ 40）、縁の光は中より明るい、泡は SLICK_BUBBLES 個で中の半分の内、縁の外は 0、同じ種なら同じ', () => {
    const s = slickPixels(D, R, ART_SEED_FX);
    expect(slickPixels(D, R, ART_SEED_FX)).toEqual(s);
    const at = (u: number, v: number): number => (Math.floor(D / 2 + v * R) * D + Math.floor(D / 2 + u * R)) * 4;
    const bubbles = slickBubbles(ART_SEED_FX);
    expect(bubbles.length).toBe(SLICK_BUBBLES);
    for (const b of bubbles) expect(Math.hypot(b.x, b.y) + b.r).toBeLessThan(0.6);
    // 泡の無い所の中の明るさ
    let probe = [0.08, 0];
    for (const c of [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08], [0.15, 0.15]]) if (bubbles.every((b) => Math.hypot(c[0]! - b.x, c[1]! - b.y) > b.r + 0.06)) probe = c;
    const i = at(probe[0]!, probe[1]!);
    expect(s[i + 3]! / 255).toBeGreaterThanOrEqual(0.5);
    expect(lum((s[i]! << 16) | (s[i + 1]! << 8) | s[i + 2]!)).toBeLessThanOrEqual(40);
    let edgeMax = 0;
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) {
      const r = Math.hypot(x + 0.5 - D / 2, y + 0.5 - D / 2) / R;
      const j = (y * D + x) * 4;
      if (r >= 0.995) expect(s[j + 3]!).toBeLessThanOrEqual(3);
      if (r > 0.6 && r < 0.95 && s[j + 3]! > 40) edgeMax = Math.max(edgeMax, lum((s[j]! << 16) | (s[j + 1]! << 8) | s[j + 2]!));
    }
    expect(edgeMax).toBeGreaterThan(60);
  });
  it('source: fx-art は画素の式で tex-oil-slick を描き（lineCap なし）、沈没の油の膜は火の絵の束の枠（v0.13.16。systems/sink-fx）', () => {
    const fx = read('src/assets/fx-art.ts');
    expect(fx).toContain('paintPixels(scene, TEXTURE_KEYS.oilSlick, d, slickPixels(d, R, ART_SEED_FX));');
    expect(fx).not.toMatch(/lineCap/);
    expect(GC).toContain("oilSlick: 'tex-oil-slick',");
    const ff = read('src/systems/fire-fx.ts');
    expect(read('src/systems/sink-fx.ts')).toContain('OIL_FRAMES[i % OIL_FRAMES.length]!).setDepth(FX_DEPTH.oil).setVisible(false)');
    expect(ff).not.toMatch(/SINK_RING_TINT/);
  });
});

describe('星弾・昼の海・岸の帯（S4）', () => {
  it('星弾の光は白に近い（彩度 < 0.06。照明弾の tint は掛け算のまま）、light-art は SS_LIGHT_COLOR・探照灯は SL_LIGHT_COLOR で描く', () => {
    const r = (SS_LIGHT_COLOR >> 16) & 255;
    const g = (SS_LIGHT_COLOR >> 8) & 255;
    const b = SS_LIGHT_COLOR & 255;
    expect((Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b)).toBeLessThan(0.06);
    expect(read('src/assets/light-art.ts')).toContain('starshellPixels(d, R, SS_LIGHT_COLOR)');
    expect(read('src/assets/light-art.ts')).toContain('searchlightPixels(W, H, halfW, SL_LIGHT_COLOR)');
  });
  it('昼の海の面の α ≤ 0.5（IP1a: U2・U3 で昼は明るく青い面に。S4 の「控えめ ≤ 0.25」は散らした波頭の値）・白波 ≤ 0.4、きらめき（白波）は世界の内に収まる所だけ出す（見え方が変わった時だけ setVisible）', () => {
    expect(SEA_LIGHT_ART.day.crestAlpha).toBeLessThanOrEqual(0.5);
    expect(WHITECAP_ALPHA_MAX).toBeLessThanOrEqual(0.4);
    const fx = read('src/systems/sea-fx.ts');
    expect(fx).toContain('const v = this.on && x - b.hw >= 0 && x + b.hw <= b.bw && y - b.hh >= 0 && y + b.hh <= b.bh;');
    expect(fx).toContain('if (img.visible !== v) img.setVisible(v);');
    expect(read('src/systems/world-art.ts')).toContain('w.setup.mission.bounds);');
  });
  it('陸の絵は jp_03 でも切らない。陰の絵は陸の側（岸の線から海へ 8 m）を陸の絵の上・上陸の印の下の深さに、海の側は輪（shallows）のすぐ下に分けて置く', () => {
    expect(Math.max(...LAND_BAND_DEPTH, LAND_SURF_DEPTH)).toBeLessThan(EVAC_COVER_LAND_DEPTH);
    expect(EVAC_COVER_LAND_DEPTH).toBeLessThan(depthOf('landingMark'));
    expect(EVAC_COVER_CUT_M).toBe(8);
    const t = read('src/systems/evac-terrain.ts');
    expect(t).toContain('const land = this.image(a, EVAC_COVER_LAND_DEPTH, over), sea = this.image(a, SEA_DEPTH, over);');
    expect(t).toContain('const SEA_DEPTH = DEPTH.shallows - 0.01;'); // v0.13.17: 急いだ出撃で後から置いても輪に重ならない
    expect(t).toContain('land.setCrop(0, 0, land.width, cut);');
    expect(t).toContain('sea.setCrop(0, cut, sea.width, sea.height - cut);');
  });
  it('触ったファイルは 300 行以下', () => {
    for (const f of ['src/assets/slick-shape.ts', 'src/assets/fx-art.ts', 'src/systems/fire-fx.ts', 'src/systems/sea-fx.ts', 'src/systems/evac-terrain.ts',
      'src/assets/light-art.ts', 'src/config/fx-art-config.ts', 'src/config/sea-art-config.ts', 'src/config/game-config.ts', 'src/systems/world-art.ts']) {
      expect(read(f).split('\n').length - 1, f).toBeLessThanOrEqual(300);
    }
  });
});
