// v0.6.11 IP2 の U11（ユーザー「屋我地の陰の方も視覚的に何がなんだかよくわからないので岩などを描画したりしてビジュアルのクオリティを上げてください」）: 陰と壕の岩の絵の置き方の不変条件。
// 絵だけ（模擬・世界の記録には効かない）なので、隠れ場所の輪・札・入る道・% の札を岩と木が塞がないことと、§7（起動後 1 回だけ描く・毎フレーム描かない）を source で確かめる。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lipDepth, paintCover } from '../src/assets/evac-cover-paint';
import { paintCradle } from '../src/assets/evac-dock-cradle';
import { paintDock, paintDockRoof } from '../src/assets/evac-dock-paint';
import { paintDockSlip } from '../src/assets/evac-dock-track';
import type { LandPixels } from '../src/assets/land-sprite';
import {
  COVER_ARM_M, COVER_ART_HALF_W_M, COVER_ART_LAND_M, COVER_BOULDERS, COVER_CLIFF_HALF_W_M, COVER_LIP_M, COVER_TREES, EVAC_ART_PX_PER_M,
} from '../src/config/evac-art-config';
import { EVAC_RAMP_SEA_M, EVAC_RAMP_W_M } from '../src/config/evac-config';
import { DOCK_ART_HALF_W_M, DOCK_ART_LAND_M, DOCK_ART_SEA_M, DOCK_PX_PER_M, DOCK_ROOF_DEPTH, DOCK_SLIP_HALF_W_M, DOCK_SLIP_LEN_M, DOCKS, CRADLE, PORTAL, QUAY_FRONT_M, TRACK } from '../src/config/evac-dock-art-config';
import { MOON_DIR } from '../src/config/relief-art-config';
import { gameData } from '../src/config/game-data';
import { getEvacParams } from '../src/config/evac-mission-data';
import { SHELTER_CAVE, SHELTER_COVER } from '../src/core/evac-data';
import { srcModule } from './relief-kit';

interface Placed { readonly place: { readonly key: string; readonly x: number; readonly y: number } }
type Shelter = { readonly id: string; readonly x: number; readonly y: number; readonly kind: number };
const { DEPTH } = await srcModule<{ DEPTH: { readonly playerBoat: number; readonly smoke: number } }>('config', 'game-config');
const { evacArts } = await srcModule<{ evacArts: (s: readonly Shelter[], h: number) => Record<'covers' | 'docks' | 'roofs' | 'slips', Placed[]> }>('assets', 'evac-terrain-art');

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
});

const run = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
/** (x, y) の覆い 0〜255 と明るさ */
const at = (o: LandPixels, x0: number, y0: number, s: number, x: number, y: number): { a: number; l: number } => {
  const i = (Math.floor((y - y0) * s) * o.w + Math.floor((x - x0) * s)) * 4;
  return { a: o.px[i + 3]!, l: 0.2126 * o.px[i]! + 0.7152 * o.px[i + 1]! + 0.0722 * o.px[i + 2]! };
};

describe('崖の陰の絵（v0.13.17）は前と同じ形と場所と大きさ', () => {
  const sy = covers[0]!.y, cover = run(paintCover(sy));
  const C = (x: number, y: number): { a: number; l: number } => at(cover, -COVER_ART_HALF_W_M, -COVER_ART_LAND_M, EVAC_ART_PX_PER_M, x, y);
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
});

/** 艇の絵の長さの半分（約 36 m） */
const EVAC_BOAT_HALF_M = 18;
describe('運天港の 3 つの魚雷艇ドック（v0.13.17 IP1。ユーザー「運天港のドックもグラフィック改善してください。」）', () => {
  const H = 1250, SEA = 130, caves = p.params.shelters.filter((s) => s.kind === SHELTER_CAVE);
  const docks = DOCKS.map((_, i) => run(paintDock(i, SEA))), roofs = DOCKS.map((_, i) => run(paintDockRoof(i, SEA))), slip = run(paintDockSlip(SEA));
  const D = (i: number, x: number, y: number): { a: number; l: number } => at(docks[i]!, -DOCK_ART_HALF_W_M, -DOCK_ART_SEA_M, DOCK_PX_PER_M, x, y);
  const R = (i: number, x: number, y: number): { a: number; l: number } => at(roofs[i]!, -PORTAL.roofHalfW, PORTAL.roofY0, DOCK_PX_PER_M, x, y);
  const S = (x: number, y: number): { a: number; l: number } => at(slip, -DOCK_SLIP_HALF_W_M, -DOCK_ART_SEA_M - DOCK_SLIP_LEN_M, DOCK_PX_PER_M, x, y);
  /** 縦に続けて見た明るさの平均 */
  const col = (f: (x: number, y: number) => { l: number }, x: number, y0: number, y1: number): number => { let l = 0, n = 0; for (let y = y0; y < y1; y += 0.5, n++) l += f(x, y).l; return l / n; };

  it('壕の数だけあり、3 つとも違う絵・置く所は壕の x と岸の線から（隠れ場所の点・斜路の軸・口の中心は前と同じ）', () => {
    expect(caves).toHaveLength(DOCKS.length);
    expect(new Set(DOCKS.map((d) => d.portal)).size).toBe(3);
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]] as const) {
      let n = 0;
      for (let o = 0; o < docks[i]!.px32.length; o++) if (docks[i]!.px32[o] !== docks[j]!.px32[o]) n++;
      expect(n / docks[i]!.px32.length).toBeGreaterThan(0.3);
    }
    const arts = evacArts(p.params.shelters, H);
    caves.forEach((s, i) => {
      expect(arts.docks[i]!.place).toMatchObject({ x: s.x - DOCK_ART_HALF_W_M, y: H - DOCK_ART_SEA_M });
      expect(H - s.y + EVAC_RAMP_SEA_M).toBe(SEA);
      expect(arts.slips[i]!.place.y + DOCK_SLIP_LEN_M).toBe(H - DOCK_ART_SEA_M);
    });
    expect(PORTAL.stopY - EVAC_BOAT_HALF_M).toBeGreaterThanOrEqual(PORTAL.lip[1] + PORTAL.fade); // 艇は後ろの端まで真っ暗の中で消える
    expect(PORTAL.stopY + EVAC_BOAT_HALF_M).toBeLessThan(PORTAL.roofY1 - 4);
  });
  it('GPU の絵はどれも 2 の累乗の大きさ（引いた画面でちらつかない）で、縮んだ絵を足して 3 MB まで', () => {
    let bytes = 0;
    for (const o of [...docks, ...roofs, slip, run(paintCradle())]) {
      expect(Number.isInteger(Math.log2(o.w)) && Number.isInteger(Math.log2(o.h)), `${o.w}x${o.h}`).toBe(true);
      bytes += o.w * o.h * 4 * (4 / 3);
    }
    expect(bytes).toBeLessThan(3e6);
  });
  it('レールは 2 本ともまっすぐで明るく（海の中も）、間の床より目立つ', () => {
    for (const g of [-TRACK.gaugeM, TRACK.gaugeM]) {
      for (const [y0, y1] of [[-110, -80], [-80, -50], [-50, -26]] as const) expect(col(S, g, y0, y1), `${g} ${y0}`).toBeGreaterThan(col(S, g + 4.5, y0, y1) + 25);
      for (let i = 0; i < 3; i++) expect(col((x, y) => D(i, x, y), g, 1, 11)).toBeGreaterThan(col((x, y) => D(i, x, y), g + 4.5, 1, 11) + 60);
    }
  });
  it('斜路は岸壁の間に開き、岸壁は岸の線から海へ 8 m の内・坑口のまわりのアーチは明るい', () => {
    expect(QUAY_FRONT_M).toBeGreaterThanOrEqual(-8);
    for (let i = 0; i < 3; i++) {
      const d = DOCKS[i]!;
      for (const x of [d.x0 + 12, d.x1 - 12]) { expect(D(i, x, 2).a).toBe(255); expect(D(i, x, -11).a).toBeLessThan(150); }
      let ring = 0;
      for (let a = 0.3; a < 2.85; a += 0.15) ring += D(i, Math.cos(a) * (PORTAL.inX + 3), PORTAL.y + Math.sin(a) * (PORTAL.inY + 3)).l / 17;
      expect(ring).toBeGreaterThan(120);
    }
  });
  it('屋根の 1 枚: 口の梁が斜路の上をまっすぐ渡り（東は木・ほかはコンクリート）、奥はあばらが遠のいて真っ暗・アーチの奥は塞ぐ（艇と火の光の上・煙幕の下）', () => {
    const mid = (PORTAL.lip[0] + PORTAL.lip[1]) / 2;
    for (let i = 0; i < 3; i++) {
      expect(R(i, 0, 7).a).toBeLessThan(10); // 梁の手前は艇が見える
      for (const x of [-16, -8, 0, 8, 16]) { expect(R(i, x, mid).a, `${i} ${x}`).toBe(255); expect(R(i, x, mid).l).toBeGreaterThan(80); }
      expect(R(i, 0, PORTAL.lip[1] + 1.5).a).toBeLessThan(170); // 梁のすぐ奥はレールと艇が見える
      const [r0, r1, r2] = PORTAL.ribs.map(([y]) => R(i, 0, y).l) as [number, number, number];
      expect(r0).toBeGreaterThan(r1 + 8);
      expect(r1).toBeGreaterThan(r2 + 4);
      for (let y = PORTAL.lip[1] + PORTAL.fade; y < PORTAL.stopY + EVAC_BOAT_HALF_M; y += 2) expect(R(i, 0, y).a, `${i} ${y}`).toBe(255);
      expect(R(i, 28, 19).a).toBe(0);
      expect(D(i, 0, 50).l).toBeCloseTo(R(i, 0, 50).l, 0);
    }
    expect(DOCK_ROOF_DEPTH).toBeGreaterThan(DEPTH.playerBoat);
    expect(DOCK_ROOF_DEPTH).toBeLessThan(DEPTH.smoke);
  });
  it('起重機の腕と影は、上げる艇と台車の道から 2 m より離れる', () => {
    for (const d of DOCKS) for (const [kind, x, , deg = 0] of d.props) if (kind === 'crane') {
      const tip = x + Math.cos((deg * Math.PI) / 180) * 31, shadow = tip + (-MOON_DIR[0] / MOON_DIR[2]) * 9;
      for (const q of [tip, shadow]) expect(Math.abs(q) - 1).toBeGreaterThan(CRADLE.halfW + 2);
    }
  });
  it('斜路の絵は端で溶け、幅は前と同じ', () => {
    expect(S(0, -SEA + 2).a).toBeLessThan(60);
    expect(S(EVAC_RAMP_W_M / 2 - 2, -40).a).toBeGreaterThan(S(EVAC_RAMP_W_M / 2 + 8, -40).a + 60);
    expect(DOCK_ART_LAND_M).toBeGreaterThan(PORTAL.roofY1);
  });
  it('どう区切って進めても同じ画素（2 回作って同じ）', () => {
    expect(Buffer.from(run(paintDock(1, SEA)).px).equals(Buffer.from(docks[1]!.px))).toBe(true);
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
  it('燃えている艇の炎（屋根より上の深さ）は、坑口の梁に入る前に消す', () => {
    expect(readFileSync('src/systems/evac-boats-view.ts', 'utf8')).toContain('this.seatUnder = y > this.mouthY - PORTAL.stopY + PORTAL.lip[0] - 2;');
    expect(readFileSync('src/systems/fire-fx.ts', 'utf8')).toContain('!ev?.view?.boats.seatUnder, b.sprite, b.sprite)');
  });
});
