// 画面の形の見直し（v0.13.20 IP1。core/screen の LandMemo・shapeMisfits、systems/screen-refit）: 実機の画面写し（2026-12-31）の四方の黒い枠＝論理幅 1448・はみ出し 0 を「外れている」と言い、
// 正しい形と、ノッチの余白が数 px 違うだけの形は読み直さない。覚えた寸法は別の画面・壊れた字なら使わない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bleedFor, gameBoxFor, landMemoOf, landscapeOfMemo, logicalWidthFor, parseLandMemo, phoneLandscape, settledInsets, shapeMisfits, shortViewPx, type Insets, type LandMemo } from '../src/core/screen';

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
  it('読み直しは選択画面で指が触れていない時だけ・同じ形へは 1 回だけ・ホーム画面のアプリだけ', () => {
    const main = readFileSync('src/main.ts', 'utf8');
    expect(main).toContain('watchScreenShape(() => game.scene.isActive(SCENE_KEYS.title) && !game.input.pointers.some((p) => p.isDown)');
    const refit = readFileSync('src/systems/screen-refit.ts', 'utf8');
    expect(refit.indexOf('sessionStorage.setItem')).toBeLessThan(refit.lastIndexOf('reload();'));
    expect(refit).toContain('if (!isApp()) return;');
    expect(readFileSync('src/config/screen-fit.ts', 'utf8')).toMatch(/measureLandscape = .*isApp\(\)/);
  });
});

// 2 枚目の画面写し（2027-01-01・ビルド 32f6491。「四方の黒い枠は出たり出なかったりしますね」）: 論理幅 1584・はみ出し 152 の形
describe('起動の瞬間の値に依らない形（v0.13.20 IP2）', () => {
  const PORT: Insets = { top: 68, right: 0, bottom: 34, left: 0 };
  const ZERO: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const LEFT: Insets = { top: 0, right: 0, bottom: 21, left: 68 };
  const box = (w: number, bleed: number): { top: number; bottom: number } => {
    const b = gameBoxFor(852, 393, INS, w, 720, bleed);
    return { top: b.top, bottom: 393 - b.top - b.height };
  };
  it('画面写しの形は上下に 約 34 pt ずつ黒い枠が残り、外れていると言う', () => {
    expect(box(1584, 152).top).toBeGreaterThan(33);
    expect(box(1584, 152).bottom).toBeGreaterThan(33);
    expect(shapeMisfits(M, 1584, 720, 152, shape(M))).toBe(true);
  });
  it('余白が縦のまま・片側だけ・まだ 0 でも、形は黒い枠の残らない物になる（iPhone の画面の大きさ 8 つ）', () => {
    for (const [sw, sh, n] of [[393, 852, 68], [393, 852, 59], [390, 844, 47], [402, 874, 62], [430, 932, 59], [440, 956, 62], [375, 812, 44], [414, 896, 48]] as const) {
      const real: Insets = { left: n, right: n, top: 0, bottom: 21 };
      for (const ins of [real, { ...PORT, top: n }, { ...LEFT, left: n }, ZERO]) {
        const m = phoneLandscape(ins, sw, sh);
        expect(m).not.toBeNull();
        const f = shape(m!);
        const b = gameBoxFor(sh, sw, real, f.w, 720, f.bleed);
        const best = shape({ long: sh, short: sw, left: n, right: n, top: 0 });
        expect(sw - b.height, `${sh}×${sw} ${JSON.stringify(ins)}`).toBeLessThan(0.5);
        expect(sh - b.width, `${sh}×${sw} ${JSON.stringify(ins)}`).toBeLessThan(0.5);
        expect(b.left + f.bleed * (b.height / 720), '操作の枠がノッチの余白へ入るのは 10 まで').toBeGreaterThanOrEqual(n - 10);
        expect(shapeMisfits({ long: sh, short: sw, left: n, right: n, top: 0 }, f.w, 720, f.bleed, best)).toBe(false);
      }
    }
  });
  it('ノッチの無い画面（SE・iPad）では見積もらない＝今までの測り方のまま', () => {
    expect(phoneLandscape(ZERO, 375, 667)).toBeNull();
    expect(phoneLandscape(ZERO, 768, 1024)).toBeNull();
  });
  it('縦の余白のまま・まだ 0 の値は、落ち着いた横持ちとして覚えない。前の版が覚えた物も捨てる', () => {
    expect(landMemoOf(852, 393, PORT, 393, 852)).toBeNull();
    expect(landMemoOf(852, 393, ZERO, 393, 852)).toBeNull();
    expect(landMemoOf(852, 393, INS, 393, 852)).toEqual(M);
    expect(parseLandMemo(JSON.stringify({ long: 852, short: 393, left: 0, right: 0, top: 59 }), 393, 852)).toBeNull();
    expect(parseLandMemo(JSON.stringify({ long: 667, short: 375, left: 0, right: 0, top: 0 }), 375, 667)).not.toBeNull();
  });
  it('回転の直後に縦の余白が残っていても、枠は画面の高さいっぱいに置く', () => {
    for (const ins of [PORT, LEFT, INS]) {
      const b = gameBoxFor(852, 393, settledInsets(852, 393, ins, 393, 852), 1304, 720, 129);
      expect(b.top).toBeCloseTo(0, 0);
      expect(b.height).toBeGreaterThan(391);
    }
    expect(settledInsets(393, 852, PORT, 393, 852)).toBe(PORT);
    expect(settledInsets(1024, 768, ZERO, 768, 1024)).toBe(ZERO);
  });
  it('幅の側が足りない横も「短い」と数える（1 枚目の画面写しの形＝幅 793・余白 0）', () => {
    expect(shortViewPx(793, 393, 393, 852)).toBe(59);
    expect(shortViewPx(852, 393, 393, 852)).toBe(0);
    expect(shortViewPx(852, 325, 393, 852)).toBe(68);
    expect(shortViewPx(960, 768, 768, 1024)).toBe(0);
  });
});
