// 端の印の置き場（ui/marker-field。v0.13.20）: 縁に居る・避ける箱と先の印に掛からない・方向が大きくずれない
import { describe, expect, it } from 'vitest';
import { MarkerField } from '../src/ui/marker-field';

const W = 1344;
const box = (x: number, y: number): [number, number, number, number] => [x - 27, y - 26, x + 27, y + 44];
const hit = (a: readonly number[], b: readonly number[]): boolean => a[0]! < b[2]! && a[2]! > b[0]! && a[1]! < b[3]! && a[3]! > b[1]!;

describe('MarkerField', () => {
  it('空いていれば本当の縁に置く', () => {
    const f = new MarkerField(W);
    f.begin();
    const p = f.place(0, -1000, 27, 26, 44);
    expect(p.y).toBeCloseTo(32, 0);
    expect(p.x).toBeCloseTo(W / 2, 0);
  });
  it('どの向きの 6 つの印も、固定の箱と互いに掛からない', () => {
    const keeps = [[0, 0, 360, 94], [0, 191, 156, 403], [0, 400, 320, 720], [320, 508, 508, 720], [W - 122, 54, W, 460], [W - 172, 476, W, 720], [W - 294, 527, W, 720], [W / 2 - 56, 304, W / 2 + 56, 416]];
    for (let a = 0; a < 360; a += 5) {
      const f = new MarkerField(W);
      f.begin();
      for (const k of keeps) f.keep(k[0]!, k[1]!, k[2]!, k[3]!);
      const done: number[][] = [];
      for (let i = 0; i < 6; i++) {
        const d = ((a + i * 9) * Math.PI) / 180;
        const p = f.place(Math.cos(d) * 900, Math.sin(d) * 900, 27, 26, 44);
        const b = box(p.x, p.y);
        for (const k of keeps) expect(hit(b, k), `${a} ${i}`).toBe(false);
        for (const o of done) expect(hit(b, o), `${a} ${i}`).toBe(false);
        done.push(b);
      }
    }
  });
});
