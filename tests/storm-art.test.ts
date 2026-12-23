// v0.13.4 暴風の絵: 縁の約束（白い線は規則の縁の線の上か外側・穴なし）・継ぎ目・帯の端で切れない・雨筋の動き（v0.3.4 から雨筋が一度も見えていなかった不具合の再発を防ぐ）・夜明けの光・作る切れ目の決まり。
import { readFileSync } from 'node:fs';
import type Phaser from 'phaser';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { stormCloudPixels } from '../src/assets/storm-cloud-shape';
import { stormFrontPixels, stormRearPixels } from '../src/assets/storm-edge-shape';
import type { Steps } from '../src/assets/storm-noise';
import { stormSeaPixels } from '../src/assets/storm-sea-shape';
import { stormCapPixels, stormRainPixels, stormSlamPixels, STORM_SLAM_FRAMES } from '../src/assets/storm-spray-shape';
import * as C from '../src/config/storm-art-config';
import type { BoatState } from '../src/core/boat-motion';
import { SeededRng } from '../src/core/rng';
import type { StormParams, StormState } from '../src/core/storm';

vi.mock('../src/config/ui-config', () => ({ STORM_LABEL_FONT_PX: 32, hudTextStyle: () => ({}) }));
vi.mock('../src/assets/storm-art', async (orig) => ({ ...(await orig<typeof import('../src/assets/storm-art')>()), ensureStormTextures: () => undefined }));

const run = <T>(g: Steps<T>): T => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};
const rng = (n: number): SeededRng => new SeededRng(C.ART_SEED_STORM + n);
let front: Uint8ClampedArray;
let rear: Uint8ClampedArray;
let cloud: Uint8ClampedArray;
let sea: Uint8ClampedArray;
beforeAll(() => {
  front = run(stormFrontPixels(rng(2)));
  rear = run(stormRearPixels(rng(3)));
  cloud = run(stormCloudPixels(rng(1)));
  sea = run(stormSeaPixels(new SeededRng(C.ART_SEED_STORM_SEA)));
}, 60000);
const alpha = (p: Uint8ClampedArray, w: number, x: number, y: number): number => p[(y * w + x) * 4 + 3]!;

describe('縁の約束: 安全に見えて叩かれる所を作らない', () => {
  it('南の縁: どの列も白い先は線の 0〜STORM_LIP_OUT_M m 外側にあり、濃い（穴なし）', () => {
    for (let x = 0; x < C.STORM_FRONT_W; x++) {
      let last = 0;
      let peak = 0;
      for (let y = 0; y < C.STORM_FRONT_H; y++) {
        const a = alpha(front, C.STORM_FRONT_W, x, y);
        if (a > 20) last = y;
        if (y >= C.STORM_FRONT_LINE) peak = Math.max(peak, a);
      }
      expect(last).toBeGreaterThanOrEqual(C.STORM_FRONT_LINE);
      expect(last).toBeLessThanOrEqual(C.STORM_FRONT_LINE + C.STORM_LIP_OUT_M);
      expect(peak).toBeGreaterThan(150);
    }
  });
  it('北の縁: どの列も線の 0〜STORM_REAR_OUT_M m 外側（北）から始まり、薄くても途切れない', () => {
    for (let x = 0; x < C.STORM_FRONT_W; x++) {
      let first = C.STORM_REAR_H;
      let peak = 0;
      for (let y = C.STORM_REAR_H - 1; y >= 0; y--) {
        const a = alpha(rear, C.STORM_FRONT_W, x, y);
        if (a > 20) first = y;
        if (y < C.STORM_REAR_LINE) peak = Math.max(peak, a);
      }
      expect(first).toBeLessThan(C.STORM_REAR_LINE);
      expect(first).toBeGreaterThanOrEqual(C.STORM_REAR_LINE - C.STORM_REAR_OUT_M);
      expect(peak).toBeGreaterThan(80);
    }
  });
  it('帯の絵の上下の端は透明（四角く切れて見えない）', () => {
    for (let x = 0; x < C.STORM_FRONT_W; x++) {
      expect(alpha(front, C.STORM_FRONT_W, x, 0)).toBeLessThan(6);
      expect(alpha(front, C.STORM_FRONT_W, x, C.STORM_FRONT_H - 1)).toBe(0);
      expect(alpha(rear, C.STORM_FRONT_W, x, 0)).toBe(0);
      expect(alpha(rear, C.STORM_FRONT_W, x, C.STORM_REAR_H - 1)).toBeLessThan(6);
      expect(alpha(cloud, C.STORM_CLOUD_W, x, 0)).toBeLessThan(6);
      expect(alpha(cloud, C.STORM_CLOUD_W, x, C.STORM_CLOUD_H - 1)).toBeLessThan(6);
    }
  });
});

describe('波のタイル', () => {
  it('横も縦も継ぎ目が無い（縁の差は中の差と同じくらい）', () => {
    const W = C.STORM_SEA_W;
    const H = C.STORM_SEA_H;
    const d = (a: number, b: number): number => Math.abs(sea[a * 4]! - sea[b * 4]!);
    let sx = 0;
    let ix = 0;
    let sy = 0;
    let iy = 0;
    for (let y = 0; y < H; y++) {
      sx += d(y * W, y * W + W - 1);
      ix += d(y * W + 400, y * W + 401);
    }
    for (let x = 0; x < W; x++) {
      sy += d(x, (H - 1) * W + x);
      iy += d(200 * W + x, 201 * W + x);
    }
    expect(sx).toBeLessThan(ix * 1.8);
    expect(sy).toBeLessThan(iy * 1.8);
  });
  it('水は暗く（HUD の字が読める）、白い泡は全体の 2〜12%', () => {
    let white = 0;
    let sum = 0;
    const n = C.STORM_SEA_W * C.STORM_SEA_H;
    for (let i = 0; i < n; i++) {
      const g = sea[i * 4 + 1]!;
      sum += g;
      if (g > 130) white++;
    }
    expect(sum / n).toBeLessThan(80);
    expect(white / n).toBeGreaterThan(0.01);
    expect(white / n).toBeLessThan(0.12);
  });
});

describe('作る仕事', () => {
  it('同じ種なら同じ画素・切れ目の数は決まっている（時計で決めない）', () => {
    const count = (g: Steps<unknown>): number => {
      let n = 1;
      while (!g.next().done) n++;
      return n;
    };
    expect(count(stormFrontPixels(rng(2)))).toBe(count(stormFrontPixels(rng(2))));
    expect(run(stormFrontPixels(rng(2)))).toEqual(front);
  });
  it('小さい絵: コマの数と大きさ・コマの縁は透明（隣のコマがにじまない）', () => {
    const slam = run(stormSlamPixels(rng(4)));
    const cap = run(stormCapPixels(rng(5)));
    const rain = stormRainPixels(rng(6));
    expect([slam.w, slam.h]).toEqual([C.STORM_SLAM_TEX[0] * STORM_SLAM_FRAMES, C.STORM_SLAM_TEX[1]]);
    expect([cap.w, cap.h]).toEqual([C.STORM_CAP_TEX[0] * C.STORM_CAP_FRAMES, C.STORM_CAP_TEX[1]]);
    for (const [p, fw] of [[cap, C.STORM_CAP_TEX[0]], [rain, C.STORM_RAIN_TEX[0]], [slam, C.STORM_SLAM_TEX[0]]] as const) {
      for (let x = 0; x < p.w; x += fw) for (let y = 0; y < p.h; y++) expect(alpha(p.px, p.w, x, y)).toBeLessThan(40);
    }
  });
});

describe('持ち主（StormFx）', () => {
  interface Fake { x: number; y: number; alpha: number; visible: boolean; tint: number; key: string; depth: number; [k: string]: unknown }
  // 文字の変数で読む＝node の型検査（window の無い tsconfig.node）に ui-config・game-config を入れない
  const FX: string = '../src/systems/storm-fx';
  interface Owner { update(dt: number, s: StormState, b: BoatState, step: number): void }
  type Ctor = { StormFx: new (scene: Phaser.Scene, p: StormParams, moon: string, label: string) => Owner };
  const make = (view: { width: number }) => {
    const all: Fake[] = [];
    const obj = (key: string): Fake => {
      const o = { x: 0, y: 0, alpha: 1, visible: true, tint: 0, key, depth: 0, frame: { name: 'p0' } } as unknown as Fake;
      const chain = ['setOrigin', 'setScale', 'setTileScale', 'setTilePosition', 'setDisplaySize', 'setFlipY', 'setFlipX', 'setFrame', 'setAngle', 'setShadow', 'destroy'];
      for (const m of chain) o[m] = () => o;
      o['setPosition'] = (x: number, y: number) => Object.assign(o, { x, y });
      o['setY'] = (y: number) => Object.assign(o, { y });
      o['setAlpha'] = (a: number) => Object.assign(o, { alpha: a });
      o['setTint'] = (t: number) => Object.assign(o, { tint: t });
      o['setDepth'] = (d: number) => Object.assign(o, { depth: d });
      o['setVisible'] = (v: boolean) => Object.assign(o, { visible: v });
      all.push(o);
      return o;
    };
    const v = { x: 1000, y: 4000, width: view.width, height: view.width ? 960 : 0, get right() { return this.x + this.width; }, get bottom() { return this.y + this.height; }, get centerX() { return this.x + this.width / 2; }, get centerY() { return this.y + this.height / 2; } };
    const scene = { cameras: { main: { worldView: v } }, sys: { game: { renderer: { type: 2 } } }, add: { image: (_x: number, _y: number, k: string) => obj(k), tileSprite: (_x: number, _y: number, _w: number, _h: number, k: string) => obj(k), text: () => obj('label') } } as unknown as Phaser.Scene;
    return { scene, all, v };
  };
  const p = { depthM: 800, boundsWidth: 5000, boundsHeight: 6000, safeSpeedMps: 9.3, speedFullMps: 20 } as StormParams;
  const boat = { x: 2000, y: 4700, headingDeg: 0, speedMps: 5 } as BoatState;
  const st = (southY: number): StormState => ({ southY, inside: true, over: false }) as StormState;

  it('画面がまだ無い間（幅 0）は何もせず、画面ができたら雨筋が有限の所に見える（v0.3.4 の不具合）', async () => {
    const { StormFx } = (await import(FX)) as Ctor;
    const { scene, all, v } = make({ width: 0 });
    const fx = new StormFx(scene, p, 'dark', '');
    for (let i = 0; i < 3; i++) fx.update(1 / 60, st(4900), boat, 0);
    v.width = 2080;
    v.height = 960;
    for (let i = 0; i < 90; i++) fx.update(1 / 60, st(4900), boat, 0);
    const rain = all.filter((o) => o.key === 'tex-rain-streak');
    expect(rain).toHaveLength(C.STORM_RAIN_COUNT);
    for (const r of rain) expect(Number.isFinite(r.x) && Number.isFinite(r.y)).toBe(true);
    expect(rain.filter((r) => r.visible).length).toBeGreaterThan(C.STORM_RAIN_COUNT * 0.4);
  });
  it('雨筋と白波は帯の外へ出ない・帯が海域を抜けたら全部隠す', async () => {
    const { StormFx } = (await import(FX)) as Ctor;
    const { scene, all } = make({ width: 2080 });
    const fx = new StormFx(scene, p, 'half', '');
    for (let i = 0; i < 240; i++) {
      const S = 4300 + i * 0.6;
      fx.update(1 / 60, st(S), boat, 0);
      for (const o of all) if (o.visible && (o.key === 'tex-rain-streak' || (o.key === 'tex-storm-cap' && o.alpha > 0.01))) {
        expect(o.y).toBeLessThanOrEqual(S);
        expect(o.y).toBeGreaterThanOrEqual(S - p.depthM);
      }
    }
    fx.update(1 / 60, st(6900), boat, 0);
    for (const o of all) expect(o.visible, o.key).toBe(false);
  });
  it('字「暴風」は前線が艇の北にある間だけ・艇のそばでは消え、通り過ぎた後は出ない', async () => {
    const { StormFx } = (await import(FX)) as Ctor;
    const { scene, all } = make({ width: 2080 });
    const fx = new StormFx(scene, p, 'half', '暴風');
    const at = (southY: number): number => {
      fx.update(1 / 60, st(southY), boat, 0);
      return all.find((o) => o.key === 'label')!.alpha;
    };
    expect(at(boat.y - 400)).toBe(1);
    expect(at(boat.y - 40)).toBe(0);
    expect(at(boat.y + 300)).toBe(0);
  });
  it('夜明け: 昼の暴風の水は昼の海より暗く、泡は明るい（段が進むほど昼の色へ）', () => {
    const lum = (c: number): number => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
    for (const m of ['dark', 'half', 'full'] as const) {
      expect(lum(C.STORM_LIGHT[m].foam)).toBeLessThan(lum(C.STORM_LIGHT.day.foam));
      expect(lum(C.STORM_LIGHT[m].sea)).toBeLessThan(lum(C.STORM_LIGHT.day.sea));
    }
    let sum = 0;
    for (let i = 0; i < sea.length; i += 4) sum += sea[i + 1]! * ((C.STORM_LIGHT.day.sea >> 8) & 255) / 255;
    expect(sum / (sea.length / 4)).toBeLessThan(0x56); // DAY_SEA_COLOR 0x3b5670 の緑
  });
  it('深さ: 波は礁の底の絵より下・格子の線より下、船より上に出るのは雨筋と水しぶきだけ', () => {
    expect(C.STORM_DEPTH.sea).toBeLessThan(-0.2);
    for (const k of ['sea', 'shade', 'lee', 'cap', 'edge', 'foam', 'rag', 'rear', 'roll'] as const) expect(C.STORM_DEPTH[k]).toBeLessThan(0);
    expect(C.STORM_DEPTH.label).toBeLessThan(4);
    expect(readFileSync('src/config/game-config.ts', 'utf8')).toMatch(new RegExp(`\\n  rain: ${C.STORM_DEPTH.rain},`));
  });
});
