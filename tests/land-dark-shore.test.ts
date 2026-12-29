// v0.13.17: 「暗い岸を背に」の合図（us_06。前は波線の帯を上に重ねていた）を林に覆われた黒い尾根の影にした（陸の絵の上に 1 枚。夜明けに薄れる）。背に岸の規則のある任務の南の岸だけ・浜の際は元の明るさ・帯の中は暗く、尾根の背だけ細く明るい・奥で元へ戻る。
import { describe, expect, it } from 'vitest';
import { darkPixels, darkTile } from '../src/assets/land-dark-shore';
import { planLand } from '../src/assets/land-plan';
import { landQuads } from '../src/assets/land-quads';
import { landShores } from '../src/assets/land-source';
import { gameData } from '../src/config/game-data';
import { DARK_SHORE_M } from '../src/config/land-dark-shore-config';
import { buildWorldSetup } from '../src/systems/world-setup';

const run = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const IDS = ['us_03', 'us_04', 'us_05', 'us_06', 'us_07', 'jp_01', 'jp_02', 'jp_03', 'jp_04'];

describe('暗い岸の黒い尾根', () => {
  it('us_06 の南の岸だけ（?debug の backdropOff では無い・鍵も別）', () => {
    const dark = IDS.flatMap((id) => landShores(buildWorldSetup(gameData, id, {})).filter((s) => s.dark).map((s) => `${id}-${s.north}`));
    expect(dark).toEqual(['us_06-false']);
    const [on, off] = [{}, { backdropOff: true }].map((o) => landShores(buildWorldSetup(gameData, 'us_06', o))[0]!);
    expect(off!.dark).toBe(false);
    expect(off!.key).not.toBe(on!.key);
  });
  it('帯の中の平均は元の 0.35 倍より暗く、尾根の背は見え、浜の際と帯の奥は元の明るさ', () => {
    const plan = run(planLand(landShores(buildWorldSetup(gameData, 'us_06', {}))[0]!)), { dark, dist, shape } = plan;
    let sum = 0, n = 0, rim = 0;
    for (let x = 0; x < 6000; x += 16) {
      if (shape.river(x, 100) < 60) continue;
      const w = shape.wanderAt(x);
      let top = 0;
      for (let d = 70 + w; d < 170; d += 4) { const v = dark!.at(x, d); sum += v; n++; top = Math.max(top, v); }
      if (top > 0.4) rim++;
      if (dist.at(x, w + 2) < 5) expect(dark!.at(x, w + 2)).toBeGreaterThan(0.8);
      expect(dark!.at(x, DARK_SHORE_M[3] + w + 6)).toBeGreaterThan(0.95);
    }
    expect(sum / n).toBeLessThan(0.35);
    expect(rim).toBeGreaterThan(200);
  });
  it('影の絵は 1 枚で小さく、縁の外まで陸と同じに続く。暗さは明るさの残り・帯の奥で消える', () => {
    const sh = landShores(buildWorldSetup(gameData, 'us_06', {}))[0]!, { dark } = run(planLand(sh)), t = darkTile(sh), o = run(darkPixels(sh, dark!));
    expect([o.w * o.h * 4 < 500_000, t.key]).toEqual([true, `tex-land-${sh.key}-dark`]);
    for (let i = 0; i < o.w; i += 9) { expect(o.px[((o.h - 1) * o.w + i) * 4 + 3]).toBeLessThan(12); expect(o.px[(Math.round(80 / 4) * o.w + i) * 4 + 3]! / 255).toBeCloseTo(Math.max(0, 1 - dark!.at((i + 0.5) * 4, 82)), 1); }
    const q = landQuads(sh, t);
    expect(Math.min(...q.map((r) => r.x))).toBeLessThan(-1000);
    expect(q.every((r) => r.y >= sh.y && r.y + r.h <= sh.y + t.q.dM + 1e-6)).toBe(true);
  });
});
