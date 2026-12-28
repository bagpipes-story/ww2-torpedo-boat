// v0.13.16（火の演出の作り直し）: 絵の作り手（assets/fire-billow と爆発・砲口・煙・炎の組）と、プール・光（systems/flipbook-pool・smoke-field・light-fx）を偽の画面で動かす。
// 見る物: 同じ種なら同じ画素・真っ白にならない（ユーザーの言葉「フラッシュのような白色や輝度は落ち着かせてください」）・枠の縁は空（コマの隣がにじまない）・掛け済みの α（炎は光として足される）・
// 燃え続ける炎の輪がつながる・束の大きさは 2 の累乗・プールは見えている物をなるべく使い直さない・光は頂を超えず、近くの光は足さずに塗り直し、一時停止（dt 0）で消えない。
// systems は game-config（window を読む）を import するので、tests/ship-damage-fx と同じく計算したパスで読む。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { simulateBlast } from '../src/assets/fire-blast-sim';
import { simulateFlame } from '../src/assets/fire-flame-sim';
import { simulateMg, simulateMuzzle } from '../src/assets/fire-muzzle-sim';
import { simulatePatch } from '../src/assets/fire-patch-sim';
import { simulateSmoke } from '../src/assets/fire-smoke-sim';
import {
  BLAST_N, BLAST_PX, FIRE_A_H, FIRE_A_W, FIRE_B_H, FIRE_B_W, FIRE_SEEDS, FLAME_H, FLAME_N, FLAME_W, LIGHT_AIR_CAP, LIGHT_ATTACK_S, LIGHT_DEEP, LIGHT_FIRE, LIGHT_SLOTS, LIGHT_STEADY_SLOTS, MUZZLE_AT_S, MUZZLE_H, MUZZLE_N, MUZZLE_W, PATCH_H, PATCH_N, PATCH_W, SMOKE_BLAST, SMOKE_GUN, SMOKE_HIT, SMOKE_KINDS, SMOKE_LIT_TINT, SMOKE_N, SMOKE_OIL, SMOKE_PX, SMOKE_PYRE, SMOKE_PYRE_LIT, SMOKE_THIN,
  gunCaliberMm, muzzleWidthM, shellScale,
} from '../src/config/fire-art-config';
import { SeededRng } from '../src/core/rng';
import { LIGHT_KIND } from '../src/systems/light-slots';

type Draw = (f: number, px: Uint8ClampedArray) => void;
const run = (g: (d: Draw) => Generator<void>): Uint8ClampedArray[] => {
  const out: Uint8ClampedArray[] = [];
  for (const _ of g((f, px) => { out[f] = px.slice(); })) { /* 最後まで */ }
  return out;
};
const blast = run((d) => simulateBlast(FIRE_SEEDS.blast[0], d));
const muzzle = run((d) => simulateMuzzle(FIRE_SEEDS.muzzle[0], d));
const mg = run((d) => simulateMg(FIRE_SEEDS.mg[0], d));
const patch = run((d) => simulatePatch(FIRE_SEEDS.patch[0], d));
const smoke = run((d) => simulateSmoke(FIRE_SEEDS.smoke[0], SMOKE_PX, SMOKE_N, d));
const flame = run((d) => simulateFlame(FIRE_SEEDS.flame[0], FLAME_W, FLAME_H, FLAME_N, d));
/** 画素の和（明るさ）・縁の 1 px の一番濃い値・青の一番明るい値 */
const sum = (px: Uint8ClampedArray, c: number): number => { let s = 0; for (let i = c; i < px.length; i += 4) s += px[i]!; return s; };
const edge = (px: Uint8ClampedArray, w: number, h: number): number => {
  let m = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x === 0 || y === 0 || x === w - 1 || y === h - 1) for (let c = 0; c < 4; c++) m = Math.max(m, px[(y * w + x) * 4 + c]!);
  return m;
};
const top = (px: Uint8ClampedArray, c: number): number => { let m = 0; for (let i = c; i < px.length; i += 4) m = Math.max(m, px[i]!); return m; };

describe('コマ送りの絵', () => {
  it('同じ種なら同じ画素（乱数は絵だけの種）', () => {
    const again = run((d) => simulateBlast(FIRE_SEEDS.blast[0], d));
    const same = run((d) => simulateBlast(FIRE_SEEDS.blast[0], d));
    expect(again.map((p) => Buffer.from(p).toString('base64'))).toEqual(same.map((p) => Buffer.from(p).toString('base64')));
  });
  it('一番明るいコマも真っ白でない（青 ≤ 赤の 0.8）・炎は赤 → 橙の順に暗くなり、終わりのコマは消えかけ', () => {
    for (const set of [blast, muzzle, flame, mg, patch]) for (const px of set) expect(top(px, 2)).toBeLessThanOrEqual(255 * 0.8);
    expect(sum(blast[4]!, 0)).toBeGreaterThan(sum(blast[4]!, 2) * 2);
    expect(sum(blast[BLAST_N - 1]!, 3)).toBeLessThan(sum(blast[12]!, 3) * 0.2); // 残りは systems/flipbook-pool が寿命の終わりで消し切る
    expect(sum(muzzle[MUZZLE_N - 1]!, 3)).toBeLessThan(sum(muzzle[6]!, 3) * 0.2);
  });
  it('掛け済みの α: 炎の所は色が α より明るい（光として足される）・冷えた煙は色が α を超えない（下を隠す）', () => {
    const over = (px: Uint8ClampedArray): number => { let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i]! > px[i + 3]! + 2) n++; return n; };
    expect(over(blast[3]!)).toBeGreaterThan(200);
    expect(over(blast[BLAST_N - 2]!)).toBe(0);
    for (const px of smoke) expect(over(px)).toBe(0);
  });
  it('大砲の砲口: 初めの 0.12 秒に 6 コマ・0.3 秒を過ぎれば火は消え、0.45 秒からは薄い煙だけ（岩のような固い塊が残らない）', () => {
    expect(MUZZLE_AT_S.filter((t) => t < 0.12).length).toBeGreaterThanOrEqual(6);
    MUZZLE_AT_S.slice(0, -1).forEach((t, f) => {
      if (t >= 0.38) expect(top(muzzle[f]!, 0), `コマ ${f}`).toBeLessThan(60);
      if (t >= 0.5) expect(top(muzzle[f]!, 3), `コマ ${f}`).toBeLessThan(255 * 0.55);
    });
  });
  it('枠の縁の 1 px はほぼ空（隣のコマがにじまない）', () => {
    for (const px of blast) expect(edge(px, BLAST_PX, BLAST_PX)).toBeLessThanOrEqual(6);
    for (const px of muzzle) expect(edge(px, MUZZLE_W, MUZZLE_H)).toBeLessThanOrEqual(6);
    for (const px of smoke) expect(edge(px, SMOKE_PX, SMOKE_PX)).toBeLessThanOrEqual(6);
    for (const px of flame) expect(edge(px, FLAME_W, FLAME_H)).toBeLessThanOrEqual(6);
    for (const px of patch) expect(edge(px, PATCH_W, PATCH_H)).toBeLessThanOrEqual(6);
  });
  it('燃え続ける炎は輪（終わり → 初めの差は隣のコマの差と同じくらい）', () => {
    const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!); return s; };
    const steps = flame.map((p, i) => diff(p, flame[(i + 1) % FLAME_N]!));
    expect(steps[FLAME_N - 1]!).toBeLessThan((steps.slice(0, -1).reduce((s, v) => s + v, 0) / (FLAME_N - 1)) * 1.4);
  });
  it('束は 2 の累乗の大きさ（縮んだ絵を作れる）で、2 枚で 20 MB の内。口径が大きいほど砲口の火と弾が大きい', () => {
    for (const n of [FIRE_A_W, FIRE_A_H, FIRE_B_W, FIRE_B_H]) expect(Math.log2(n) % 1).toBe(0);
    expect((FIRE_A_W * FIRE_A_H + FIRE_B_W * FIRE_B_H) * 4).toBeLessThanOrEqual(20 * 1024 * 1024);
    expect([gunCaliberMm('main_356mm'), gunCaliberMm('25mm_type96'), gunCaliberMm('skoda_21cm'), gunCaliberMm(undefined), gunCaliberMm('x')]).toEqual([356, 25, 210, 0, 0]);
    expect(muzzleWidthM(460)).toBeGreaterThan(muzzleWidthM(127) * 2);
    expect(shellScale(460)).toBeGreaterThan(shellScale(127) * 1.8);
  });
});

class FakeImg {
  visible = true; alpha = 1; x = 0; y = 0; scale = 1; tint = 0; frame = ''; rotation = 0;
  setPosition(x: number, y: number): this { this.x = x; this.y = y; return this; }
  setAlpha(a: number): this { this.alpha = a; return this; }
  setVisible(v: boolean): this { this.visible = v; return this; }
  setScale(s: number): this { this.scale = s; return this; }
  setTint(t: number): this { this.tint = t; return this; }
  setFrame(n: string): this { this.frame = n; return this; }
  setDepth(): this { return this; }
  setOrigin(): this { return this; }
  setRotation(r = 0): this { this.rotation = r; return this; }
  setFlip(): this { return this; }
  setFlipX(): this { return this; }
  destroy(): void { /* 使わない */ }
}
const fakeScene = (): { made: FakeImg[]; add: { image: () => FakeImg } } => {
  const made: FakeImg[] = [];
  return { made, add: { image: () => { const i = new FakeImg(); made.push(i); return i; } } };
};
const load = async (name: string): Promise<Record<string, new (...a: unknown[]) => Record<string, (...a: unknown[]) => unknown>>> => (await import(/* @vite-ignore */ ['..', 'src', 'systems', name].join('/'))) as never;

describe('光（systems/light-fx）: 枠の持ち主は 1 つ・海の絵と船体の光は枠を読むだけ', async () => {
  const { LightFx } = await load('light-fx');
  type Light = { [k in 'flash' | 'burn' | 'borrow' | 'update' | 'setDim' | 'drawHulls']: (...a: unknown[]) => unknown } & { now: Float32Array; r: Float32Array; x: Float32Array; kind: Uint8Array };
  const light = (s: ReturnType<typeof fakeScene>): Light => new LightFx!(s) as unknown as Light;
  /** 1 コマ（船体の絵が光を受けられない時＝重ねる玉が全部の船体の光を出す） */
  const step = (l: Light, dt: number): void => { l.update(dt); l.drawHulls(false); };
  const lit = (l: Light): number[] => [...l.now].filter((v) => v > 0);
  const shown = (s: { made: FakeImg[] }): FakeImg[] => s.made.filter((i) => i.visible); // 偽の画面は WebGL でない＝海の層は無い
  it('すぐ明るくなってゆっくり消え、頂を超えない。船体の側は海より弱い。一時停止（dt 0）では消えない', () => {
    const s = fakeScene();
    const l = light(s);
    l.flash(0, 0, 100, LIGHT_FIRE, 0.7, 1);
    step(l, 0);
    let max = 0;
    let atPeak = 0;
    for (let t = 0; t < 1.2; t += 1 / 60) {
      step(l, 1 / 60);
      const now = lit(l);
      if (now.length === 0) continue;
      expect(now).toHaveLength(1);
      if (now[0]! > max) { max = now[0]!; atPeak = t; expect(shown(s)[0]!.alpha).toBeLessThan(max * 0.5); }
    }
    expect(max).toBeGreaterThan(0.6);
    expect(max).toBeLessThanOrEqual(0.7 + 1e-6);
    expect(atPeak).toBeLessThan(LIGHT_ATTACK_S + 0.03);
    expect(lit(l)).toHaveLength(0);
    expect(shown(s)).toHaveLength(0);
  });
  it('近くで続けて光っても足さずに塗り直す（白く飛ばない・枠も増えない）。離れた光と、水の中の光（deep）は別の枠', () => {
    const l = light(fakeScene());
    for (let k = 0; k < 6; k++) {
      l.flash(k * 3, 0, 100, LIGHT_FIRE, 0.6, 0.8);
      step(l, 1 / 60);
    }
    expect(lit(l)).toHaveLength(1);
    expect(Math.max(...lit(l))).toBeLessThanOrEqual(0.6 + 1e-6);
    l.flash(500, 0, 100, LIGHT_FIRE, 0.6, 0.8);
    l.flash(3, 0, 100, LIGHT_DEEP, 0.5, 0.2, LIGHT_KIND.deep);
    step(l, 1 / 60);
    expect(lit(l)).toHaveLength(3);
  });
  it('燃え続ける火: ゆらぎは ±12% の内（またたかない）・同じ所に重なっても船体の光の合計は上限まで（赤い船は赤いまま）・借りられる枠が尽きれば −1', () => {
    const s = fakeScene();
    const l = light(s);
    const k = l.borrow(3) as number;
    expect(k).toBe(LIGHT_SLOTS);
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 4; t += 1 / 60) {
      for (let i = 0; i < 3; i++) l.burn(k + i, i * 6, 0, 300, 200, 0.4, 0.6, 60, 160, 0.5);
      step(l, 1 / 60);
      lo = Math.min(lo, l.now[k]!);
      hi = Math.max(hi, l.now[k]!);
      expect(shown(s).reduce((a, i) => a + i.alpha, 0)).toBeLessThanOrEqual(LIGHT_AIR_CAP * 1.05);
    }
    expect(lo).toBeGreaterThanOrEqual(0.6 * 0.88 - 1e-6);
    expect(hi).toBeLessThanOrEqual(0.6 * 1.12 + 1e-6);
    for (let i = 0; i < 3; i++) l.burn(k + i, 0, 0, 300, 200, 0, 0, 60, 160, 0.5);
    step(l, 1 / 60);
    expect(lit(l)).toHaveLength(0);
    expect(l.borrow(LIGHT_STEADY_SLOTS)).toBe(-1);
  });
});

describe('プール（systems/flipbook-pool・smoke-field）', async () => {
  const { FlipbookPool } = await load('flipbook-pool');
  const { SmokeField } = await load('smoke-field');
  it('コマ送り: 遅れの間は出さず、コマは進むだけ、寿命で消える。空いた枠から使い、尽きれば寿命の終わりに近い枠', () => {
    const s = fakeScene();
    const p = new FlipbookPool!(s, 3, 'k', [['a0', 'a1', 'a2', 'a3']], [0, 0.3, 0.7, 1.1, 1.7], 0.5, 0.5, 1);
    expect(p['spawn']!(0, 0, 0, 1, 0, false, false, 1, 0.5)).toBe(0);
    p['update']!(0.25);
    expect(s.made.filter((i) => i.visible)).toHaveLength(0);
    const seen: string[] = [];
    for (let t = 0; t < 1.4; t += 0.05) { p['update']!(0.05); if (s.made[0]!.visible && seen[seen.length - 1] !== s.made[0]!.frame) seen.push(s.made[0]!.frame); }
    expect(seen).toEqual(['a0', 'a1', 'a2', 'a3']);
    expect(s.made[0]!.visible).toBe(false);
    p['spawn']!(0, 0, 0, 1, 0, false, false, 4);
    p['spawn']!(0, 0, 0, 1, 0, false, false, 1);
    p['spawn']!(0, 0, 0, 1, 0, false, false, 4);
    p['update']!(0.8);
    expect(p['spawn']!(0, 0, 0, 1, 0, false, false, 1)).toBe(1); // 一番終わりに近い枠
  });
  it('コマ送り: いつも古い順に重ねる（新しい火が、冷えた煙の下に隠れない。枠を使い回しても絵の並びは始まった順）', () => {
    const s = fakeScene();
    const p = new FlipbookPool!(s, 3, 'k', [['a', 'b']], [0, 0.5, 1], 0.5, 0.5, 1);
    const at = (): number[] => s.made.filter((i) => i.visible).map((i) => i.x);
    p['spawn']!(0, 1, 0, 1, 0, false, false, 1);
    p['spawn']!(0, 2, 0, 1, 0, false, false, 9);
    p['spawn']!(0, 3, 0, 1, 0, false, false, 9, 0.5); // 遅れて始まる
    p['update']!(0.1);
    expect(at()).toEqual([1, 2]);
    p['update']!(1); // 1 つ目が終わる
    expect(p['spawn']!(0, 4, 0, 1, 0, false, false, 9)).toBe(0); // 空いた一番初めの枠
    p['update']!(0.01);
    expect(at()).toEqual([2, 3, 4]);
  });
  it('煙: みな同じ風へ流れる。満ちた時、大砲の煙は出さず、爆発の黒煙は大砲の煙の枠を使う', () => {
    const s = fakeScene();
    const f = new SmokeField!(s, 6);
    const rng = new SeededRng(1);
    for (let k = 0; k < 6; k++) f['puff']!(rng, k < 3 ? SMOKE_GUN : SMOKE_BLAST, 0, 0, 20);
    for (let t = 0; t < 2; t += 0.1) f['update']!(0.1);
    for (const i of s.made) { expect(i.x).toBeGreaterThan(5); expect(i.y).toBeLessThan(0); }
    const at = s.made.map((i) => i.x);
    f['puff']!(rng, SMOKE_GUN, 900, 900, 20);
    f['update']!(0);
    s.made.forEach((i, k) => expect(i.x).toBeCloseTo(at[k]!, 3));
    f['puff']!(rng, SMOKE_BLAST, 900, 900, 20);
    f['update']!(0);
    expect(s.made.findIndex((i) => i.x > 800)).toBeLessThan(3);
  });
});

describe('命中した弾の煙', () => {
  it('走る艇の後ろの海に、丸い塊で残らない: 3 秒ほどで消え・風下へ 2 倍に伸び・縁のほどけたコマから始まり・薄い。照らされた海の上では冷たい灰へ寄る（一番暗い所にならない）', () => {
    const k = SMOKE_KINDS[SMOKE_HIT]!;
    expect(k.lifeS * 1.15).toBeLessThanOrEqual(3.4);
    expect(k.long).toBeGreaterThanOrEqual(1.8);
    expect(k.from).toBeGreaterThanOrEqual(0.35);
    expect(k.alpha).toBeLessThanOrEqual(0.42);
    const lum = (c: number): number => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);
    for (const kind of [SMOKE_GUN, SMOKE_THIN, SMOKE_HIT, SMOKE_BLAST]) expect(SMOKE_KINDS[kind]!.cool, `${kind}`).toBeGreaterThanOrEqual(0.5);
    for (const c of k.tints) expect(lum(c) + (lum(SMOKE_LIT_TINT) - lum(c)) * k.cool!).toBeGreaterThan(150);
    for (const kind of [SMOKE_OIL, SMOKE_PYRE, SMOKE_PYRE_LIT]) expect(SMOKE_KINDS[kind]!.cool, `${kind}`).toBeUndefined(); // 燃える艦の黒い煙はそのまま
    expect(readFileSync('src/systems/explosion-fx.ts', 'utf8')).toContain('if (size < 0.6) this.pall(x, y, R, 2, 0.4, SMOKE_HIT);'); // 小艇への命中も同じ煙
  });
});

describe('作法', () => {
  it('絵の作り手は Phaser にも Math.random にも依らない・300 行以下', () => {
    for (const f of ['fire-noise', 'fire-billow', 'fire-blast-sim', 'fire-muzzle-sim', 'fire-smoke-sim', 'fire-flame-sim', 'fire-patch-sim', 'fire-billow-shade', 'fire-bits-shape']) {
      const s = readFileSync(`src/assets/${f}.ts`, 'utf8');
      expect(s, f).not.toMatch(/from 'phaser'|Math\.random/);
      expect(s.split('\n').length, f).toBeLessThanOrEqual(301);
    }
    expect(readFileSync('src/config/fire-art-config.ts', 'utf8')).not.toMatch(/^import /m);
  });
});
