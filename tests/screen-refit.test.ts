// 画面の形の見直し（v0.13.20 IP1。core/screen の LandMemo・shapeMisfits、systems/screen-refit）: 実機の画面写し（2026-12-31）の四方の黒い枠＝論理幅 1448・はみ出し 0 を「外れている」と言い、
// 正しい形と、ノッチの余白が数 px 違うだけの形は読み直さない。覚えた寸法は別の画面・壊れた字なら使わない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bleedFor, landMemoOf, landscapeOfMemo, logicalWidthFor, parseLandMemo, shapeMisfits, type LandMemo } from '../src/core/screen';

const INS = { left: 68, right: 68, top: 0, bottom: 21 };
const M: LandMemo = { long: 852, short: 393, left: 68, right: 68, top: 0 };
const shape = (m: LandMemo): { w: number; bleed: number } => {
  const s = landscapeOfMemo(m);
  const w = logicalWidthFor(s.width, s.height, 720, 1280, 1584, 8);
  return { w, bleed: bleedFor(s.full, s.height, w, 720) };
};

describe('横持ちの寸法を覚える', () => {
  it('画面いっぱいの横持ちだけを測る（縦・短く開いた画面・回転の途中の片側だけの余白は測らない）', () => {
    expect(landMemoOf(852, 393, INS, 393, 852)).toEqual(M);
    expect(landMemoOf(393, 852, INS, 393, 852)).toBeNull();
    expect(landMemoOf(852, 334, INS, 393, 852)).toBeNull();
    expect(landMemoOf(793, 393, INS, 393, 852)).toBeNull();
    expect(landMemoOf(852, 393, { ...INS, right: 0 }, 393, 852)).toBeNull();
  });
  it('保存した字: 同じ画面の物だけ使う・壊れた字とあり得ない値は捨てる', () => {
    expect(parseLandMemo(JSON.stringify(M), 393, 852)).toEqual(M);
    expect(parseLandMemo(JSON.stringify(M), 402, 874)).toBeNull();
    for (const t of [null, '', '{', 'null', '{}', JSON.stringify({ ...M, left: 400 }), JSON.stringify({ ...M, right: '68' })]) expect(parseLandMemo(t, 393, 852), String(t)).toBeNull();
  });
  it('覚えた寸法の形は、横で正しく起動した時と同じ（論理幅 1304・はみ出し 129）', () => {
    expect(shape(M)).toEqual({ w: 1304, bleed: 129 });
  });
});

describe('形が外れているか', () => {
  const best = shape(M);
  it('ユーザーの画面写しの形（1448・はみ出し 0）は外れている。正しい形と、余白を 59 と見積もった形（1344・109）はそのまま', () => {
    expect(shapeMisfits(M, 1448, 720, 0, best)).toBe(true);
    expect(shapeMisfits(M, best.w, 720, best.bleed, best)).toBe(false);
    expect(shapeMisfits(M, 1344, 720, 109, best)).toBe(false);
  });
  it('正しくても黒い枠の残る画面（iPad の 4:3）では、何度も読み直さない', () => {
    const pad: LandMemo = { long: 1024, short: 768, left: 0, right: 0, top: 0 };
    const b = shape(pad);
    expect(b).toEqual({ w: 1280, bleed: 0 });
    expect(shapeMisfits(pad, b.w, 720, b.bleed, b)).toBe(false);
  });
  it('読み直しは選択画面で指が触れていない時だけ・同じ起動で 1 回だけ・ホーム画面のアプリだけ', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toContain('watchScreenShape(() => game.scene.isActive(SCENE_KEYS.title) && !game.input.pointers.some((p) => p.isDown)');
    const refit = readFileSync('src/systems/screen-refit.ts', 'utf8');
    expect(refit.indexOf('sessionStorage.setItem')).toBeLessThan(refit.lastIndexOf('reload();'));
    expect(readFileSync('src/config/screen-fit.ts', 'utf8')).toMatch(/measureLandscape = .*isApp\(\)/);
  });
});
