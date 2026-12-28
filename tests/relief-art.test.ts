// 艦と艇の立体の絵（assets/relief-*）の決まり: 同じ入力で同じ表・余白は海・主砲塔は砲口の表（gun-mount-art-config）の位置で甲板より高い・影の地図は光の反対側へ落ちる・縮小の段は重ならず中身は平均・
// 縁までの距離は輪郭で 0・GLSL は WebGL 1 の範囲（拡張と微分なし）で、CPU の側と同じ定数を読む・焼く仕事の列（relief-queue）は積んだ順に 1 つずつ。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hullHalfWidthAt } from '../src/assets/boat-shape';
import { capitalPlan } from '../src/assets/capital-plan';
import { destroyerPlan } from '../src/assets/destroyer-plan';
import { RELIEF_ALIGN, RELIEF_LEVELS, levelOrigins, type ReliefAtlas } from '../src/assets/relief-atlas';
import { bakeRelief } from '../src/assets/relief-bake';
import { newDistance } from '../src/assets/relief-edge';
import { MAT, ReliefField } from '../src/assets/relief-field';
import { deckHeightAt } from '../src/assets/relief-hull';
import { placePart } from '../src/assets/relief-parts';
import { finishRelief, lateRelief, reliefLater, reliefReady, runRelief, stepRelief, stepReliefOf } from '../src/assets/relief-queue';
import { reliefShip, shipHullSpec } from '../src/assets/relief-ship';
import { albedoOf, toneOf } from '../src/assets/relief-shade';
import { GUN_MOUNT_GROUPS } from '../src/config/gun-mount-art-config';
import { RELIEF_PALETTES, TONE_CURVE, TONE_GAIN } from '../src/config/relief-art-config';
import { SHIP_LIGHT_FS, SHIP_LIGHT_VS } from '../src/systems/ship-light-shader';

const D = 2;
const PAD = 16;
const [L, B] = [236, 21.6];
const up = (n: number): number => Math.ceil(n / RELIEF_ALIGN) * RELIEF_ALIGN;
const kagero = (): ReliefAtlas => bakeRelief(reliefShip(destroyerPlan('kagero', L, B), RELIEF_PALETTES.enemy, D, up(B * D + PAD * 2), up(L * D + PAD * 2), PAD));
/** 縁までの距離（単位。内が正）を段 lv の画素 (x, y) で */
const distAt = (a: ReliefAtlas, lv: number, x: number, y: number): number => { const [ox, oy] = levelOrigins(a.rw, a.rh, lv); return ((a.data[((oy + y) * a.w + ox + x) * 4 + 3]! - 128) / 127) * a.reach; };

describe('艦の絵の材料の表', () => {
  const a = kagero();
  it('同じ入力で同じ表・大きさは頁 4 枚ぶん・余白の端は海・真ん中は船体', () => {
    expect(Buffer.from(a.data).equals(Buffer.from(kagero().data))).toBe(true);
    expect([a.w, a.h]).toEqual([a.rw * RELIEF_LEVELS, a.rh]);
    for (let x = 0; x < a.rw; x++) expect(distAt(a, 0, x, 1)).toBeLessThanOrEqual(-a.reach * 0.9);
    expect(distAt(a, 0, PAD + Math.round((B * D) / 2), PAD + L)).toBeGreaterThan(5);
  });
  it('縁までの距離は船体の輪郭で 0（当たりと同じ幅。1.2 単位の内）', () => {
    const plan = destroyerPlan('kagero', L, B);
    for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const y = Math.round(f * L * D) + PAD;
      let half = 0;
      for (let x = 0; x < a.rw; x++) if (distAt(a, 0, x, y) >= 0) half += 0.5 / D;
      expect(Math.abs(half - hullHalfWidthAt(plan.hull, f, B)), `${f}`).toBeLessThan(1.2);
    }
  });
  it('縮小の段は重ならず表の内に収まり、距離は前の段の 2 × 2 の平均', () => {
    const boxes: number[][] = [];
    for (let lv = 0; lv < RELIEF_LEVELS; lv++) {
      const o = levelOrigins(a.rw, a.rh, lv);
      const [w, h] = [a.rw >> lv, a.rh >> lv];
      expect([a.rw % 2 ** (lv + 1), a.rh % 2 ** (lv + 1)]).toEqual([0, 0]); // 影の頁（半分の細かさ）まで画素の境が揃う
      for (const [x, y] of [[o[0], o[1]], [o[2], o[3]], [o[4], o[5]]] as const) boxes.push([x, y, x + w, y + h]);
    }
    for (const [i, p] of boxes.entries()) {
      expect(p[0]! >= 0 && p[1]! >= 0 && p[2]! <= a.w && p[3]! <= a.h, `${p}`).toBe(true);
      for (const q of boxes.slice(i + 1)) expect(p[0]! < q[2]! && q[0]! < p[2]! && p[1]! < q[3]! && q[1]! < p[3]!, `${p} と ${q}`).toBe(false);
    }
    for (const [x, y] of [[10, 40], [17, 122], [12, 60]] as const) {
      const m = (distAt(a, 0, x * 2, y * 2) + distAt(a, 0, x * 2 + 1, y * 2) + distAt(a, 0, x * 2, y * 2 + 1) + distAt(a, 0, x * 2 + 1, y * 2 + 1)) / 4;
      expect(distAt(a, 1, x, y)).toBeCloseTo(m, 1);
    }
  });
  it('主砲塔は砲口の表の位置で甲板より高い（大和型・陽炎型）', () => {
    for (const [plan, kind] of [[capitalPlan('yamato', 526, 77.8), 'yamato'], [destroyerPlan('kagero', L, B), 'kagero']] as const) {
      const F = new ReliefField(Math.ceil(plan.B * D), Math.ceil(plan.L * D), D, 0, RELIEF_PALETTES.enemy);
      const spec = shipHullSpec(plan);
      for (let j = 0; j < F.h; j++) F.z.fill(deckHeightAt(spec, j / D), j * F.w, (j + 1) * F.w);
      const k = { u: 1, deckAt: (y: number) => deckHeightAt(spec, y), ijn: true };
      for (const p of plan.parts) if (p.t === 'gun') placePart(F, p, k);
      for (const [f, x] of GUN_MOUNT_GROUPS[kind][0]!.mounts) expect(F.at(plan.B / 2 + x * plan.B, f * plan.L)).toBeGreaterThan(deckHeightAt(spec, f * plan.L) + 2);
    }
  });
  it('影は光の反対側へ落ちる', () => {
    const F = new ReliefField(80, 80, 2, 0, RELIEF_PALETTES.enemy);
    F.m.fill(MAT.steelDeck);
    F.block(20, 20, 6, 6, { z0: 0, h: 8, mat: MAT.house });
    const s = bakeRelief({ F, dist: newDistance(F).fill(5) });
    const lit = (k: number, x: number, y: number): number => s.data[(((k >> 2) & 1) * (s.rh >> 1) + y) * s.w * 4 + (s.rw * 2 + (k >> 3) * (s.rw >> 1) + x) * 4 + (k & 3)]!;
    // 方位 0 = 光は艦首（上）から: 箱の下が影・上は日なた。方位 4 = 右舷から: 箱の左が影
    expect(lit(0, 20, 26)).toBeLessThan(40);
    expect(lit(0, 20, 12)).toBeGreaterThan(215);
    expect(lit(4, 13, 20)).toBeLessThan(40);
    expect(lit(4, 28, 20)).toBeGreaterThan(215);
  });
  it('素材の色は「月の当たる平らな面で見える色」: 逆算した地の色を同じ式で戻すと元の色', () => {
    for (const c of [30, 82, 154, 228]) expect(toneOf(albedoOf(c / 255) ** 2) * 255).toBeCloseTo(c, 0); // 表には平方根で入る
  });
});

describe('光の描画の GLSL', () => {
  it('WebGL 1 の範囲（iOS）: highp の口・拡張なし・微分なし・段の指定つきの読みなし・予約語 cast を使わない', () => {
    for (const s of [SHIP_LIGHT_VS, SHIP_LIGHT_FS]) expect(s).not.toMatch(/#extension|dFdx|dFdy|fwidth|texture2DLod|textureLod|\bcast\b|\bsample\b/);
    for (const s of [SHIP_LIGHT_VS, SHIP_LIGHT_FS]) expect([...s].every((c) => c.charCodeAt(0) < 127)).toBe(true); // 注も ASCII だけ
    expect(SHIP_LIGHT_FS).toContain('GL_FRAGMENT_PRECISION_HIGH');
    expect(SHIP_LIGHT_FS).not.toMatch(/Math\.|undefined|NaN/);
  });
  it('明るさ → 画面の式は CPU の側（焼いた 1 枚の絵）と同じ定数', () => {
    expect(SHIP_LIGHT_FS).toContain(`exp(-${TONE_GAIN.toFixed(5)} * x)`);
    expect(SHIP_LIGHT_FS).toContain(`${TONE_CURVE.toFixed(5)})`);
  });
  it('描く側: 濃さ 0 の艦と切った時は光の四角を出さない・onBind で送った値を忘れない（同じ絵の艇は 1 回の描画にまとまる）', () => {
    const p = readFileSync('src/systems/ship-light-pipeline.ts', 'utf8');
    expect(p).toContain('if (alpha <= 0) return;');
    expect(p).toContain('gfxLevel.flat');
    expect(p).not.toContain('override onBind');
    expect(p.slice(p.indexOf('batchSprite(obj'), p.indexOf('export function installShipLight'))).not.toMatch(/new |\.map\(|\.filter\(|=> /); // 毎フレームの確保なし
  });
});

describe('絵を焼く仕事の列', () => {
  it('積む間は 1 つも動かず、1 回に 1 つ・積んだ順。列の外の仕事は途中の 1 隻を済ませてから（作業の配列は 1 隻ずつ使い回す）・まだの艦は列に残る', () => {
    const log: string[] = [];
    const job = (n: string): (() => void)[] => ['1', '2'].map((k) => () => void log.push(n + k));
    reliefLater.on = true;
    runRelief('a', job('a'));
    runRelief('b', job('b'));
    reliefLater.on = false;
    expect(log).toEqual([]);
    expect(stepRelief()).toBe(true);
    expect(log).toEqual(['a1']);
    runRelief('c', job('c'));
    expect(log).toEqual(['a1', 'a2', 'c1', 'c2']);
    expect([reliefReady('a'), reliefReady('b'), reliefReady('c')]).toEqual([true, false, true]);
    finishRelief();
    expect(log).toEqual(['a1', 'a2', 'c1', 'c2', 'b1', 'b2']);
    expect([stepRelief(), reliefReady('b')]).toEqual([false, true]);
  });
  it('急ぐ艦（編成の画面とストアの出す艦）は途中の 1 隻のすぐ後ろへ。同じ絵の描き直しは、列に残った前の仕事を捨てる', () => {
    const log: string[] = [];
    const job = (n: string): (() => void)[] => ['1', '2'].map((k) => () => void log.push(n + k));
    lateRelief(() => { for (const n of ['a', 'b', 'c', 'd']) runRelief(n, job(n)); });
    expect(reliefLater.on).toBe(false);
    stepRelief();
    expect(stepReliefOf('c')).toBe(false); // a を済ませる
    expect(stepReliefOf('c')).toBe(false);
    expect(stepReliefOf('c')).toBe(true);
    expect(stepReliefOf('c')).toBe(true);
    expect(log).toEqual(['a1', 'a2', 'c1', 'c2']);
    runRelief('b', job('B'));
    finishRelief();
    expect(log).toEqual(['a1', 'a2', 'c1', 'c2', 'B1', 'B2', 'd1', 'd2']);
  });
  it('戦う画面（任務・殴り込み）は始めに残りを済ませ、編成とストアは待たずに開く（出す艦だけを絵の列の wait で待つ）。Boot は積むだけ', () => {
    for (const s of ['mission', 'raid']) expect(readFileSync(`src/scenes/${s}-scene.ts`, 'utf8'), s).toMatch(/ {2}create\(\): void \{\n {4}ensureScreenArt\(this\.game\);/);
    for (const s of ['raid-menu', 'store']) expect(readFileSync(`src/scenes/${s}-scene.ts`, 'utf8'), s).not.toMatch(/ensureScreenArt|finishRelief/);
    const boot = readFileSync('src/scenes/boot-scene.ts', 'utf8');
    expect(boot.indexOf('reliefLater.on = true;')).toBeLessThan(boot.indexOf('generatePlayerBoatTexture(this,'));
    expect(boot.indexOf('reliefLater.on = false;')).toBeGreaterThan(boot.indexOf('generateAllyDestroyerTextures(this,'));
  });
  it('作法: 300 行以下・phaser を実行時に読まない・Math.random なし', () => {
    for (const f of ['atlas', 'bake', 'barge', 'boat', 'edge', 'field', 'guns', 'hull', 'noise', 'parts', 'plane', 'queue', 'shade', 'shadow', 'ship', 'texture', 'transport'].map((x) => `src/assets/relief-${x}.ts`).concat(['src/systems/ship-lights.ts', 'src/systems/gfx-level.ts', 'src/systems/ship-light-shader.ts', 'src/systems/ship-light-pipeline.ts', 'src/config/relief-art-config.ts', 'src/config/ship-light-config.ts'])) {
      const s = readFileSync(f, 'utf8');
      expect(s.split('\n').length - 1, f).toBeLessThanOrEqual(300);
      expect(s, f).not.toMatch(/Math\.random/);
      if (!f.includes('pipeline')) expect(s, f).not.toMatch(/^import (?!type).*from 'phaser'/m);
    }
  });
});
