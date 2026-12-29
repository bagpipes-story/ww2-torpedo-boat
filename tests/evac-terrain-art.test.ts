// v0.6.11 IP2 の U11（ユーザー「屋我地の陰の方も視覚的に何がなんだかよくわからないので岩などを描画したりしてビジュアルのクオリティを上げてください」）: 陰と壕の岩の絵の置き方の不変条件。
// 絵だけ（模擬・世界の記録には効かない）なので、隠れ場所の輪・札・入る道・% の札を岩と木が塞がないことと、§7（起動後 1 回だけ描く・毎フレーム描かない）を source で確かめる。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paintCave, paintSlip } from '../src/assets/evac-cave-paint';
import { lipDepth, paintCover } from '../src/assets/evac-cover-paint';
import type { LandPixels } from '../src/assets/land-sprite';
import {
  CAVE_ART_HALF_W_M, CAVE_ART_UP_M, CAVE_TREES, COVER_ARM_M, COVER_ART_HALF_W_M, COVER_ART_LAND_M, COVER_BOULDERS, COVER_CLIFF_HALF_W_M, COVER_LIP_M, COVER_TREES, EVAC_ART_PX_PER_M, EVAC_CAVE_PX_PER_M,
} from '../src/config/evac-art-config';
import { EVAC_CAVE_MOUTH_H_M, EVAC_CAVE_MOUTH_W_M, EVAC_RAIL_GAUGE_M, EVAC_RAMP_W_M } from '../src/config/evac-config';
import { gameData } from '../src/config/game-data';
import { getEvacParams } from '../src/config/evac-mission-data';
import { SHELTER_COVER } from '../src/core/evac-data';

const p = getEvacParams(gameData, 'jp_03', false)!;
const covers = p.params.shelters.filter((s) => s.kind === SHELTER_COVER);

describe('陰の岩の絵（U11）', () => {
  it('jp_03 に陰が 1 つ以上ある', () => {
    expect(covers.length).toBeGreaterThan(0);
  });
  it('口の外の岩は隠れ場所の輪の外（輪の半径 ＋ 岩の半径 ＋ 30 m）で、輪の下の札の帯（dy 70〜100・幅 ±130 m）にかからない', () => {
    for (const [dx, dy, r] of COVER_BOULDERS) {
      expect(Math.hypot(dx, dy)).toBeGreaterThan(p.params.shelterRingM + r + 30);
      const inLabelBand = dy + r > p.params.shelterRingM && dy - r < p.params.shelterRingM + 30 && Math.abs(dx) - r < 130;
      expect(inLabelBand).toBe(false);
    }
  });
  it('口の外の岩は入る道（陰の点の真南 ±100 m）にかからない', () => {
    for (const [dx, dy, r] of COVER_BOULDERS) if (dy > 0) expect(Math.abs(dx) - r).toBeGreaterThan(100);
  });
  it('崖の上の木々は陸（岸の線の北）で、絵の幅の内', () => {
    for (const [dx, dy, r] of COVER_TREES) {
      expect(dy - r).toBeGreaterThan(0);
      expect(Math.abs(dx) + r).toBeLessThan(COVER_ART_HALF_W_M);
    }
    expect(COVER_CLIFF_HALF_W_M).toBeLessThan(COVER_ART_HALF_W_M);
  });
  it('壕の木々は口の真下の % の札（±45 m）を空ける', () => {
    for (const [dx, , r] of CAVE_TREES) expect(Math.abs(dx) - r).toBeGreaterThan(45);
  });
});

describe('描き直した絵（v0.13.17）は前と同じ形と場所と大きさ', () => {
  const run = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
  /** (x, y) の覆い 0〜255 と明るさ */
  const at = (o: LandPixels, x0: number, y0: number, s: number, x: number, y: number): { a: number; l: number } => {
    const i = (Math.floor((y - y0) * s) * o.w + Math.floor((x - x0) * s)) * 4;
    return { a: o.px[i + 3]!, l: 0.2126 * o.px[i]! + 0.7152 * o.px[i + 1]! + 0.0722 * o.px[i + 2]! };
  };
  const sy = covers[0]!.y, cover = run(paintCover(sy)), cave = run(paintCave());
  const C = (x: number, y: number): { a: number; l: number } => at(cover, -COVER_ART_HALF_W_M, -COVER_ART_LAND_M, EVAC_ART_PX_PER_M, x, y);
  const K = (x: number, y: number): { a: number; l: number } => at(cave, -CAVE_ART_HALF_W_M, -CAVE_ART_UP_M, EVAC_CAVE_PX_PER_M, x, y);
  it('崖の縁: 真ん中は張り出し COVER_LIP_M・腕は COVER_ARM_M まで・端は岸の線の近く', () => {
    expect(lipDepth(0)).toBeCloseTo(COVER_LIP_M, 5);
    expect(Math.abs(Math.max(...Array.from({ length: 236 }, (_, x) => lipDepth(x))) - COVER_ARM_M)).toBeLessThan(6);
    expect(lipDepth(COVER_CLIFF_HALF_W_M)).toBeLessThan(10);
    for (const x of [-165, 165]) expect(C(x, COVER_ARM_M - 25).a).toBe(255);
  });
  it('隠れ場所の輪の中と入る道は岩でふさがれず、暗い海のまま（真ん中ほど暗い）', () => {
    const r = p.params.shelterRingM;
    for (let a = 0; a < 6.28; a += 0.3) expect(C(Math.cos(a) * r * 0.9, sy + Math.sin(a) * r * 0.9).l).toBeLessThan(30);
    const [mid, edge] = [C(0, sy).a, C(0, sy + 120).a];
    expect(mid).toBeGreaterThan(110); // 前の絵の陰の真ん中（5 重の 0.1〜0.12）と同じか濃い
    expect(edge).toBeLessThan(mid);
  });
  it('壕の口は前と同じ楕円の暗がり・口のまわりは明るい岩・斜路は口まで届く', () => {
    const cy = EVAC_CAVE_MOUTH_H_M / 4;
    for (const [x, y] of [[0, cy + 6], [22, cy], [-22, cy], [0, cy + 24]] as const) expect(K(x, y).l, `${x},${y}`).toBeLessThan(16);
    let rock = 0;
    for (let a = 0; a < 6.28; a += 0.1) { const q = K(Math.cos(a) * (EVAC_CAVE_MOUTH_W_M / 2 + 12), cy + Math.sin(a) * (EVAC_CAVE_MOUTH_H_M / 2 + 8)); if (q.a > 250) rock += q.l / 63; }
    expect(rock).toBeGreaterThan(70);
    expect(K(0, -30).a).toBe(255);
  });
  it('斜路: 2 本のレールが前と同じ間隔に見え、枕木が並ぶ', () => {
    const slip = run(paintSlip(130)), W = EVAC_RAMP_W_M / 2 + 6;
    const row = (x: number): number => { let l = 0; for (let y = -40; y < -10; y++) l += at(slip, -W, -130, EVAC_CAVE_PX_PER_M, x, y).l / 30; return l; };
    for (const g of [-EVAC_RAIL_GAUGE_M, EVAC_RAIL_GAUGE_M]) expect(row(g + 0.9)).toBeLessThan(row(g + 4) - 20);
  });
  it('どう区切って進めても同じ画素（2 回作って同じ）', () => {
    expect(Buffer.from(run(paintCave()).px).equals(Buffer.from(cave.px))).toBe(true);
  });
});

describe('§7: 岩の絵は 1 回だけテクスチャに描き、毎フレーム描かない', () => {
  const art = readFileSync('src/assets/evac-terrain-art.ts', 'utf8');
  const terrain = readFileSync('src/systems/evac-terrain.ts', 'utf8');
  it('テクスチャがあれば描かない（やり直しの任務で描き直さない）', () => {
    expect(art).toContain('if (scene.textures.exists(key)) return true;');
    expect(art).not.toMatch(/Math\.random/);
  });
  it('地形は update を持たず、絵がまだの時だけ grow し、済めば呼ばれなくなる', () => {
    expect(terrain).not.toMatch(/\bupdate\(/);
    expect(terrain).toMatch(/if \(still \|\| this\.todo\.length > 0\) return;\n.*\n.*\n {4}this\.scene\.events\.off\('update', this\.grow, this\);/);
    expect(terrain).toContain('for (const a of this.art) a.destroy();');
  });
});
