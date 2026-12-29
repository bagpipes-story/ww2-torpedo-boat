// 陸に落ちた弾は土煙（v0.13.16。systems/land-near・splash-pool・spark-fx の earth）: 密林や砂浜に白い水柱を立てない。音の呼び方は外れの音のまま・火の玉は砲弾の一瞬だけ（爆弾は火なし＝ユーザーの決め「爆弾の外れは白い水柱」と同じ考え）。
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { SMOKE_EARTH, SMOKE_KINDS } from '../src/config/fire-art-config';
import { onLand, setLandLines } from '../src/systems/land-near';

const read = (f: string): string => readFileSync(f, 'utf8');
describe('陸への着弾', () => {
  afterEach(() => setLandLines(null));
  it('岸の線の陸の側だけ（北の岸は上・南の岸は下）。水道の切れ目と、岸の無い任務は海', () => {
    expect(onLand(100, -50)).toBe(false);
    setLandLines([{ y: 0, x0: -400, x1: 5000, north: true }, { y: 3000, x0: -400, x1: 2000, north: false }, { y: 3000, x0: 2600, x1: 5000, north: false }]);
    expect([onLand(100, -1), onLand(100, 1), onLand(100, 2999), onLand(100, 3001)]).toEqual([true, false, false, true]);
    expect(onLand(2300, 3100)).toBe(false); // 水道
    expect(onLand(6000, -10)).toBe(false);
  });
  it('水柱の 3 つの口（小口径・21 cm・爆弾）はどれも、先に陸かを見て土煙へ。岸の線は陸の絵の持ち主が置き、消える時に空へ戻す', () => {
    const s = read('src/systems/splash-pool.ts');
    expect(s.split('if (onLand(x, y)) return emitEarth(').length - 1).toBe(3);
    for (const m of ["this.spouts.play('spout'", "this.spouts.play('column', x, y, tallM", "this.spouts.play('column', x, y, BOMB_TALL_M"]) expect(s.lastIndexOf('if (onLand(x, y))', s.indexOf(m))).toBeGreaterThan(s.lastIndexOf('): void {', s.indexOf(m)));
    const bus = read('src/systems/fx-bus.ts');
    expect(bus).toContain('sparks?.earth(x, y, tallM, !large);\n  emitSpray(x, y, large);'); // 音は前と同じ
    const c = read('src/systems/land-fx.ts');
    expect(c).toContain('setLandLines(landLines(s, LAND_BEYOND.fadeM));'); // 縁の外へ続く陸の絵の上でも（水道の切れ目の端はそのまま＝tests/land-place）
    expect(c).toContain('setLandLines(null);');
    expect(read('src/systems/spark-fx.ts')).toContain('if (flash) this.kit.blast(');
  });
  it('土煙は短く、土の色（赤み ＞ 青み）', () => {
    const k = SMOKE_KINDS[SMOKE_EARTH]!;
    expect(k.lifeS).toBeLessThanOrEqual(3.5);
    for (const t of k.tints) expect((t >> 16) & 255).toBeGreaterThan((t & 255) + 20);
  });
});
