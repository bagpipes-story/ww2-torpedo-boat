import { describe, expect, it } from 'vitest';
import { LitSource, dropLitTextures } from '../src/systems/lit-textures';

// 光の表の GPU の絵の出し入れ: 描く時に 1 回だけ上げ、世界の絵を捨てる時に全部下ろし、次に描く時にまた上がる。
function fake() {
  const made: object[] = [];
  const gone: object[] = [];
  const r = { gl: { LINEAR: 1, CLAMP_TO_EDGE: 2, RGBA: 3 }, createTexture2D: (...p: unknown[]) => { const t = { px: p[6], w: p[7], h: p[8] }; made.push(t); return t; }, deleteTexture: (t: object) => gone.push(t) };
  return { r: r as unknown as ConstructorParameters<typeof LitSource>[0], made, gone };
}

describe('lit-textures', () => {
  it('初めて描く時に 1 回だけ上げ、下ろした後に描けばまた同じ画素で上がる', () => {
    const f = fake();
    const a = { data: new Uint8Array(16), w: 2, h: 2 };
    const s = new LitSource(f.r, a);
    expect([s.tex, f.made.length]).toEqual([null, 0]); // 作っただけでは GPU を使わない
    const t = s.use();
    expect([s.use() === t, f.made.length, (f.made[0] as { px: unknown }).px === a.data]).toEqual([true, 1, true]);
    dropLitTextures();
    expect([s.tex, f.gone.length, f.gone[0] === t]).toEqual([null, 1, true]);
    s.use();
    expect([f.made.length, (f.made[1] as { px: unknown }).px === a.data]).toEqual([2, true]);
    dropLitTextures();
  });

  it('上がっている物だけを下ろす（描き直しで 1 枚だけ下ろした後も残りが下りる）', () => {
    const f = fake();
    const all = [0, 1, 2, 3].map(() => new LitSource(f.r, { data: new Uint8Array(4), w: 1, h: 1 }));
    for (const s of all.slice(0, 3)) s.use();
    all[1]!.drop();
    all[1]!.drop(); // 2 回目は何もしない
    expect(f.gone.length).toBe(1);
    dropLitTextures();
    dropLitTextures();
    expect([f.made.length, f.gone.length, new Set(f.gone).size]).toEqual([3, 3, 3]);
  });
});
