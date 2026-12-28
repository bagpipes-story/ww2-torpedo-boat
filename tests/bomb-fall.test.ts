import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOMB_FALL } from '../src/config/aircraft-art-config';
import { AIR_STRIKE_BOMB_SCALE_FROM, AIR_STRIKE_BOMB_SCALE_TO } from '../src/config/dawn-config';

type Box = readonly [number, number, number, number];
interface Path { t: number; cos: number; sin: number; ok: boolean; read(x: number, y: number, scale: number): void }
// 描く側（DOM の型）は文字列の import で（tests の型検査に入れない）
const load = async (f: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ new URL(f, import.meta.url).pathname)) as Record<string, unknown>;
const { BombPath, dressBombs } = (await load('../src/systems/bomb-fall.ts')) as unknown as { BombPath: new () => Path; dressBombs: (scene: unknown) => number };
const { BOMB_SCALE_FROM, BOMB_SCALE_TO, BOMB_TINT } = (await load('../src/config/ui-config.ts')) as unknown as Record<'BOMB_SCALE_FROM' | 'BOMB_SCALE_TO' | 'BOMB_TINT', number>;
const { BOMB_CELL, BOMB_RING_CELL, BOMB_TEX } = (await load('../src/assets/bomb-art.ts')) as unknown as { BOMB_CELL: Box; BOMB_RING_CELL: Box; BOMB_TEX: readonly [number, number] };

// 落ちていく爆弾の見せ方: 持ち主（空襲・水上機・ブラックキャット）の Image の位置と大きさだけから、落ち具合と向きを読む。
describe('bomb-fall', () => {
  it('落ち具合は輪の大きさから 0 → 1（夜の水上機も空襲も）・向きは動いた方・次の 1 発で始めから', () => {
    for (const [from, to] of [[BOMB_SCALE_FROM, BOMB_SCALE_TO], [AIR_STRIKE_BOMB_SCALE_FROM, AIR_STRIKE_BOMB_SCALE_TO]] as const) {
      const p = new BombPath();
      for (let drop = 0; drop < 2; drop++) {
        p.read(100, 200, from);
        expect([p.t, p.ok]).toEqual([0, false]);
        let last = 0;
        for (let i = 1; i <= 60; i++) {
          p.read(100 + i, 200, from + ((to - from) * i) / 60);
          expect(p.t).toBeGreaterThanOrEqual(last);
          last = p.t;
        }
        expect(p.t).toBeGreaterThan(0.9); // 着く時には海の高さ
        expect(p.ok && Math.abs(p.sin - 1) < 1e-6 && Math.abs(p.cos) < 1e-6).toBe(true); // 東へ動く＝絵の先（上）を 90° 右へ
        p.read(160, 200, to); // 一時停止（動かない）でも向きは残る
        expect(p.sin).toBeCloseTo(1, 6);
      }
    }
  });

  it('枠は絵の中・重ならない。Canvas の時（WebGL が無い）は何も差し替えない', () => {
    for (const [x0, y0, x1, y1] of [BOMB_CELL, BOMB_RING_CELL]) expect(x0 >= 0 && y0 >= 0 && x1 <= BOMB_TEX[0] && y1 <= BOMB_TEX[1]).toBe(true);
    expect(BOMB_CELL[2]).toBeLessThan(BOMB_RING_CELL[0]);
    expect(BOMB_FALL.lengthM[0]).toBeGreaterThan(BOMB_FALL.lengthM[1]);
    const bomb = { type: 'Image', texture: { key: 'tex-explosion-ring' }, tintTopLeft: BOMB_TINT };
    const ring = { type: 'Image', texture: { key: 'tex-explosion-ring' }, tintTopLeft: 0xffcc66 };
    const scene = { children: { list: [bomb, ring] }, textures: { exists: () => true }, sys: { game: { renderer: { type: 1 } } } };
    expect(dressBombs(scene)).toBe(0);
    expect(Object.keys(bomb)).not.toContain('renderWebGL');
  });

  it('差し替えは飛ぶ機と同じ所で 1 回だけ（世界の物を全部作った後）', () => {
    const s = readFileSync(new URL('../src/systems/aircraft-fx.ts', import.meta.url), 'utf8');
    expect(s.match(/dressBombs\(scene\)/g)).toHaveLength(1);
    expect(readFileSync(new URL('../src/systems/bomb-fall.ts', import.meta.url), 'utf8')).not.toMatch(/Math\.random|core\/(?!rng)/);
  });
});
